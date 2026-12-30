/** Formatting helpers for SonicBay. All displayed money uses INR (₹). */

export const CURRENCY = '₹';
export const CURRENCY_CODE = 'INR';
export const LOCALE = 'en-IN';

export function formatPrice(amount) {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY_CODE,
    maximumFractionDigits: 0,
  }).format(value);
}

/** Compact Indian notation for charts and KPI axis labels: ₹45K, ₹2.4L, ₹1.2Cr. */
export function formatCompactPrice(amount) {
  const value = Number(amount) || 0;
  const abs = Math.abs(value);
  if (abs >= 10000000) return `${CURRENCY}${(value / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${CURRENCY}${(value / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${CURRENCY}${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}K`;
  return `${CURRENCY}${Math.round(value)}`;
}

export function formatPriceShort(amount) {
  return formatPrice(amount);
}

export function formatNumber(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '0';
  return amount.toLocaleString(LOCALE);
}

export function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || !p || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(LOCALE, { month: 'short', day: '2-digit', year: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(iso) {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never';
  const diff = Date.now() - date.getTime();
  if (diff < 0) return formatDateTime(iso);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

export function stockLabel(stock) {
  const n = Number(stock) || 0;
  if (n <= 0) return 'Out of stock';
  if (n <= 5) return `Only ${n} left in stock`;
  return `In Stock (${n} available)`;
}

export function stockTone(stock) {
  const n = Number(stock) || 0;
  if (n <= 0) return 'out';
  if (n <= 5) return 'low';
  return 'ok';
}

export function orderStage(status) {
  const map = {
    Pending: 0,
    Processing: 1,
    Shipped: 2,
    'Out for Delivery': 3,
    Delivered: 4,
  };
  if (status === 'Cancelled') return -1;
  return map[status] ?? 0;
}

export const ORDER_STAGES = ['Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];

export const ORDER_STATUSES = [
  'Pending',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

export function statusTone(status) {
  if (status === 'Cancelled') return 'badge--discount-soft';
  if (status === 'Delivered') return 'badge--neutral';
  if (status === 'Pending') return 'badge--warning';
  return 'badge--success';
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function slugTitle(value = '') {
  return value.replace(/\s+/g, '-').toLowerCase();
}
