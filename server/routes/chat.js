import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import { verifyToken } from '../utils/generateToken.js';
import { recordMetric } from '../utils/vercel.js';

const router = Router();

const UNAVAILABLE_MESSAGE = 'The assistant is temporarily unavailable. Please try again in a moment.';
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ message: 'Too many chat requests. Please wait a minute and try again.' });
  },
});

async function optionalCustomerContext(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return { isSignedIn: false, customerName: '' };

  const token = header.slice(7).trim();
  if (!token) return { isSignedIn: false, customerName: '' };

  try {
    const payload = verifyToken(token);
    if (!payload?.id) return { isSignedIn: false, customerName: '' };

    const user = await User.findById(payload.id)
      .select('name role approvalStatus isActive')
      .lean();

    if (!user || user.approvalStatus !== 'approved' || user.isActive === false) {
      return { isSignedIn: false, customerName: '' };
    }

    return { isSignedIn: true, customerName: String(user.name || '').trim() };
  } catch {
    // Missing, expired or invalid tokens must never block storefront chat.
    return { isSignedIn: false, customerName: '' };
  }
}

function extractReply(parsed) {
  const seen = new Set();
  const objects = [];

  const addObject = (value) => {
    if (value && typeof value === 'object' && !seen.has(value)) {
      seen.add(value);
      objects.push(value);
    }
  };

  const visit = (value) => {
    if (Array.isArray(value)) {
      if (value.length) visit(value[0]);
      return;
    }
    if (value && typeof value === 'object') {
      addObject(value);
      visit(value.data);
      visit(value.json);
      if (value.output && typeof value.output === 'object') visit(value.output);
      if (value.reply && typeof value.reply === 'object') visit(value.reply);
    }
  };

  visit(parsed);

  for (const object of objects) {
    for (const key of ['reply', 'output', 'text', 'message']) {
      const value = object[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }

  if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();
  if (Array.isArray(parsed) && typeof parsed[0] === 'string' && parsed[0].trim()) {
    return parsed[0].trim();
  }

  return '';
}

router.post('/', chatLimiter, async (req, res) => {
  const rawMessage = req.body?.message;
  const rawSessionId = req.body?.sessionId;

  const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (message.length < 1 || message.length > 1000) {
    return res.status(400).json({ message: 'Message must be between 1 and 1000 characters.' });
  }

  const sessionId = typeof rawSessionId === 'string' ? rawSessionId.trim() : '';
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return res.status(400).json({ message: 'A valid sessionId is required.' });
  }

  const webhookUrl = String(process.env.N8N_CHAT_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return res.status(503).json({ message: 'Chat assistant is not configured yet.' });
  }

  const webhookSecret = String(process.env.N8N_CHAT_WEBHOOK_SECRET || '').trim();
  const { isSignedIn, customerName } = await optionalCustomerContext(req);

  const headers = { 'Content-Type': 'application/json' };
  if (webhookSecret) headers['X-Webhook-Secret'] = webhookSecret;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  const startedAt = performance.now();
  let outcome = 'error';

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message,
        sessionId,
        context: { source: 'sonicbay-web', isSignedIn, customerName },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error(`[chat] n8n webhook returned HTTP ${response.status}`);
      return res.status(502).json({ message: UNAVAILABLE_MESSAGE });
    }

    const rawText = await response.text();
    const trimmedText = rawText.trim();

    let reply = '';
    if (trimmedText) {
      let parsed = null;
      let parsedJson = false;
      try {
        parsed = JSON.parse(trimmedText);
        parsedJson = true;
      } catch {
        parsedJson = false;
      }
      reply = parsedJson ? extractReply(parsed) : trimmedText;
    }

    if (!reply) {
      console.error('[chat] n8n webhook returned an empty reply');
      return res.status(502).json({ message: UNAVAILABLE_MESSAGE });
    }

    outcome = 'success';
    return res.status(200).json({ reply });
  } catch (error) {
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      outcome = 'timeout';
      console.error('[chat] n8n webhook request timed out');
      return res.status(504).json({ message: UNAVAILABLE_MESSAGE });
    }
    console.error('[chat] n8n webhook request failed:', error?.message || 'unknown error');
    return res.status(502).json({ message: UNAVAILABLE_MESSAGE });
  } finally {
    clearTimeout(timeout);
    recordMetric('chat.requests', 1, { outcome });
    recordMetric('chat.duration_ms', performance.now() - startedAt, { outcome });
  }
});

export default router;
