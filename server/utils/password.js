const PASSWORD_RULES = [
  { id: 'length', label: 'at least 8 characters', test: (password) => password.length >= 8 },
  { id: 'uppercase', label: '1 uppercase letter', test: (password) => /[A-Z]/.test(password) },
  { id: 'lowercase', label: '1 lowercase letter', test: (password) => /[a-z]/.test(password) },
  { id: 'number', label: '1 number', test: (password) => /[0-9]/.test(password) },
  { id: 'special', label: '1 special symbol', test: (password) => /[^A-Za-z0-9\s]/.test(password) },
];

function joinRequirements(labels) {
  if (labels.length <= 1) return labels.join('');
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

/** Returns the labels of every rule the password does not meet. */
export function getMissingPasswordRequirements(password) {
  const value = typeof password === 'string' ? password : '';
  return PASSWORD_RULES.filter((rule) => !rule.test(value)).map((rule) => rule.label);
}

export function isPasswordStrong(password) {
  return getMissingPasswordRequirements(password).length === 0;
}

/** Returns a clear 400-ready message listing the missing rules, or null when strong. */
export function passwordStrengthMessage(password) {
  const missing = getMissingPasswordRequirements(password);
  if (missing.length === 0) return null;
  return `Password must contain ${joinRequirements(missing)}.`;
}
