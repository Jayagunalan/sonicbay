export const PASSWORD_RULES = [
  {
    id: 'number',
    label: 'At least 1 number (0...9)',
    test: (password) => /[0-9]/.test(String(password ?? '')),
  },
  {
    id: 'length',
    label: 'At least 8 characters length',
    test: (password) => String(password ?? '').length >= 8,
  },
  {
    id: 'lowercase',
    label: 'At least 1 lowercase letter (a...z)',
    test: (password) => /[a-z]/.test(String(password ?? '')),
  },
  {
    id: 'uppercase',
    label: 'At least 1 uppercase letter (A...Z)',
    test: (password) => /[A-Z]/.test(String(password ?? '')),
  },
  {
    id: 'special',
    label: 'At least 1 special symbol (!...$)',
    test: (password) => /[^A-Za-z0-9\s]/.test(String(password ?? '')),
  },
];

export const PASSWORD_ERROR_MESSAGE = 'Please meet all password requirements below.';
export const PASSWORD_MISMATCH_MESSAGE = 'Passwords do not match.';

export function evaluatePassword(password) {
  return PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    met: rule.test(password),
  }));
}

export function isPasswordStrong(password) {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}
