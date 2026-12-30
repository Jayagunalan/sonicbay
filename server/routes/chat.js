import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { answerWithRag } from '../rag/chatChain.js';
import { hasGeminiKey } from '../rag/config.js';
import { recordMetric } from '../utils/vercel.js';

const router = Router();

const UNAVAILABLE_MESSAGE = 'The assistant is temporarily unavailable. Please try again in a moment.';
const NOT_READY_MESSAGE = 'The assistant is not ready yet. Please try again in a moment.';
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;
const MAX_MESSAGE_CHARS = 500;

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ message: 'Too many chat requests. Please wait a minute and try again.' });
  },
});

function sanitizeMessage(raw) {
  // Strip control characters, collapse whitespace, and cap the length sent to the RAG chain.
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MESSAGE_CHARS);
}

router.post('/', chatLimiter, async (req, res) => {
  const rawMessage = req.body?.message;
  const rawSessionId = req.body?.sessionId;

  const message = typeof rawMessage === 'string' ? sanitizeMessage(rawMessage) : '';
  if (message.length < 1) {
    return res.status(400).json({ message: 'Message must be between 1 and 1000 characters.' });
  }

  const sessionId = typeof rawSessionId === 'string' ? rawSessionId.trim() : '';
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return res.status(400).json({ message: 'A valid sessionId is required.' });
  }

  if (!hasGeminiKey()) {
    return res.status(503).json({ message: 'Chat assistant is not configured yet.' });
  }

  const startedAt = performance.now();
  let outcome = 'error';

  try {
    const reply = await answerWithRag({ message, sessionId });
    if (!reply || !String(reply).trim()) {
      outcome = 'empty';
      return res.status(500).json({ message: UNAVAILABLE_MESSAGE });
    }

    outcome = 'success';
    return res.status(200).json({ reply: String(reply).trim() });
  } catch (error) {
    if (error?.code === 'GEMINI_NOT_CONFIGURED') {
      outcome = 'not_configured';
      return res.status(503).json({ message: 'Chat assistant is not configured yet.' });
    }
    if (error?.code === 'RAG_INDEX_NOT_READY') {
      outcome = 'index_not_ready';
      console.error('[chat] RAG vector index is not ready.');
      return res.status(503).json({ message: NOT_READY_MESSAGE });
    }
    if (error?.name === 'AbortError' || /aborted|timeout|timed out/i.test(String(error?.message || ''))) {
      outcome = 'timeout';
      console.error('[chat] RAG request timed out.');
      return res.status(504).json({ message: UNAVAILABLE_MESSAGE });
    }
    outcome = 'error';
    console.error('[chat] RAG request failed:', error?.message || 'unknown error');
    return res.status(500).json({ message: UNAVAILABLE_MESSAGE });
  } finally {
    recordMetric('chat.requests', 1, { outcome });
    recordMetric('chat.duration_ms', performance.now() - startedAt, { outcome });
  }
});

export default router;
