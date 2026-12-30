import { metric, waitUntil } from '@vercel/functions';

/**
 * Registers background work with Vercel's waitUntil on serverless deployments
 * so post-response emails and webhooks finish instead of freezing early.
 */
export function runInBackground(promise, label = 'background') {
  const safe = Promise.resolve(promise).catch((error) => {
    console.error(`[${label}] failed:`, error?.message || error);
  });
  if (process.env.VERCEL) {
    try {
      waitUntil(safe);
    } catch {
      // Outside a Vercel request context, keep the promise safely handled.
    }
  }
  return safe;
}

/**
 * Emits a Vercel Custom Metric safely (synchronous no-op outside Vercel).
 */
export function recordMetric(name, value, tags) {
  try {
    if (typeof metric === 'function') {
      metric(name, value, tags);
    }
  } catch {
    // Metrics must never interrupt application requests.
  }
}

/**
 * Returns the primary storefront origin for emails and reset links.
 * Prefers explicit CLIENT_URL, falling back to Vercel deployment URLs.
 */
export function primaryClientUrl() {
  const configured = String(process.env.CLIENT_URL || '')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  if (configured) return configured;

  const vercelHost = String(
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '',
  )
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return vercelHost ? `https://${vercelHost}` : '';
}

export default { runInBackground, recordMetric, primaryClientUrl };
