/** Turns a raw user-agent string into a short readable label such as "Chrome on Windows". */
export function parseUserAgent(raw = '') {
  const ua = String(raw || '');
  if (!ua.trim()) return 'Unknown device';

  let browser = '';
  if (/Edg\/|EdgA\/|EdgiOS\//i.test(ua)) browser = 'Edge';
  else if (/FxiOS\/|Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/CriOS\/|Chrome\/|Chromium\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = '';
  if (/iPhone|iPod/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  if (browser && os) return `${browser} on ${os}`;
  return browser || os || 'Unknown device';
}

export default parseUserAgent;
