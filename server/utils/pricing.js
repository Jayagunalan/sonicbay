/**
 * Pricing rules shared by the cart, coupons and order placement.
 * These mirror `client/src/data/mockData.js` and `CartContext` so the
 * storefront and the API always agree on INR amounts.
 */

export const TAX_RATE = 0.18;
export const FREE_SHIPPING_THRESHOLD = 1499;
export const STANDARD_SHIPPING = 149;

/** `standard` is the default cart shipping fee; checkout adds express / same-day. */
export const DELIVERY_OPTIONS = {
  standard: { label: 'Standard Delivery', fee: STANDARD_SHIPPING, freeOver: FREE_SHIPPING_THRESHOLD },
  express: { label: 'Express 1-Day Air', fee: STANDARD_SHIPPING, freeOver: FREE_SHIPPING_THRESHOLD },
  'same-day': { label: 'Same-Day Courier', fee: 199, freeOver: null },
};

const DELIVERY_LABEL_TO_KEY = {
  'standard delivery': 'standard',
  standard: 'standard',
  'express 1-day air': 'express',
  express: 'express',
  'same-day courier': 'same-day',
  'same day courier': 'same-day',
  'same-day': 'same-day',
};

const PAYMENT_LABEL_TO_KEY = {
  'credit / debit card': 'card',
  card: 'card',
  'upi / instant pay': 'upi',
  upi: 'upi',
  'cash on delivery': 'cod',
  cod: 'cod',
};

export const PAYMENT_LABELS = {
  card: 'Credit / Debit Card',
  upi: 'UPI / Instant Pay',
  cod: 'Cash on Delivery',
};

export function normalizeDeliverySpeed(value) {
  const raw = String(value || 'standard').trim().toLowerCase();
  return DELIVERY_LABEL_TO_KEY[raw] || 'standard';
}

export function normalizePaymentMethod(value) {
  const raw = String(value || 'card').trim().toLowerCase();
  return PAYMENT_LABEL_TO_KEY[raw] || 'card';
}

export function deliveryFeeFor(speed, netAmount) {
  const option = DELIVERY_OPTIONS[normalizeDeliverySpeed(speed)] || DELIVERY_OPTIONS.standard;
  if (option.freeOver && netAmount >= option.freeOver) return 0;
  return option.fee;
}

/**
 * Coupon discount in INR. `percent` coupons are capped by `maxDiscount` when set.
 */
export function couponDiscount(coupon, subtotal) {
  if (!coupon || !coupon.isActive) return 0;
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return 0;
  if (coupon.minOrderAmount && subtotal < coupon.minOrderAmount) return 0;
  let discount =
    coupon.type === 'flat'
      ? Number(coupon.value) || 0
      : Math.round((subtotal * (Number(coupon.value) || 0)) / 100);
  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
    discount = Math.min(discount, Math.max(0, Number(coupon.maxDiscount) || 0));
  }
  return Math.max(0, Math.min(discount, subtotal));
}

/**
 * The one place server totals are computed.
 * Returns rounded INR integers that match the checkout summary exactly.
 */
export function computeTotals({ subtotal, discount = 0, deliverySpeed = 'standard' }) {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const safeDiscount = Math.max(0, Math.min(Math.round(Number(discount) || 0), safeSubtotal));
  const net = safeSubtotal - safeDiscount;
  const shippingFee = deliveryFeeFor(deliverySpeed, net);
  const tax = Math.round(net * TAX_RATE);
  return {
    subtotal: safeSubtotal,
    discount: safeDiscount,
    net,
    shippingFee,
    tax,
    total: net + tax + shippingFee,
  };
}

/** `SB-YYYYMMDD-XXXX`, unique per day in practice. */
export function generateOrderNumber() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `SB-${stamp}-${suffix}`;
}

export function generateTrackingNumber() {
  const part = () => Math.floor(1000 + Math.random() * 9000);
  return `SBTX-${part()}-${part()}`;
}
