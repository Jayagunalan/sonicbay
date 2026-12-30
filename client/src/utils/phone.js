export const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
export const INDIAN_MOBILE_ERROR =
  'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';

/** Strips non-digits, a pasted leading 91 / leading 0, and caps at 10 digits. */
export function sanitizeMobileInput(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** Turns a saved value such as "+91 98450 50194" into its 10 national digits. */
export function toNationalDigits(value) {
  return sanitizeMobileInput(value);
}

export function isValidIndianMobile(value) {
  return INDIAN_MOBILE_RE.test(String(value || ''));
}
