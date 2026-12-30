import { ApiError } from './ApiError.js';

export const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
export const INDIAN_MOBILE_MESSAGE =
  'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';

/** Strip non-digits, a leading 91, or a leading 0 on 11 digits. */
export function normalizeIndianMobile(raw) {
  if (raw === undefined || raw === null) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function isValidIndianMobile(digits) {
  return INDIAN_MOBILE_RE.test(String(digits || ''));
}

export function storedIndianPhone(digits) {
  return digits ? `+91${digits}` : '';
}

/**
 * Blank -> ''. Non-empty -> '+91XXXXXXXXXX'.
 * Throws a 400 ApiError when the value does not match /^[6-9]\d{9}$/.
 */
export function normalizeIndianPhone(raw, { required = false } = {}) {
  const digits = normalizeIndianMobile(raw);
  if (!digits) {
    if (required) throw new ApiError(400, INDIAN_MOBILE_MESSAGE);
    return '';
  }
  if (!isValidIndianMobile(digits)) throw new ApiError(400, INDIAN_MOBILE_MESSAGE);
  return storedIndianPhone(digits);
}

/** Normalizes an already stored value when valid, otherwise leaves it unchanged. */
export function normalizeStoredIndianPhone(raw) {
  const digits = normalizeIndianMobile(raw);
  return isValidIndianMobile(digits) ? storedIndianPhone(digits) : String(raw || '');
}
