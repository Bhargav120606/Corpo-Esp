const KEY = 'branch_shield_mail_read';
const EVENT = 'shield-mail-read';
const SPAM_KEY = 'branch_shield_mail_spam';
const SPAM_EVENT = 'shield-mail-spam';

export function loadReadMail() {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

export function markMailRead(eventId) {
  if (!eventId) return;
  const read = loadReadMail();
  if (read.has(eventId)) return;
  read.add(eventId);
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify([...read]));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(EVENT));
}

export function onMailReadChange(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function loadUserSpam() {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(SPAM_KEY) ?? '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function saveUserSpam(nextMap) {
  try {
    window.sessionStorage.setItem(SPAM_KEY, JSON.stringify(nextMap));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(SPAM_EVENT));
}

export function onUserSpamChange(cb) {
  window.addEventListener(SPAM_EVENT, cb);
  return () => window.removeEventListener(SPAM_EVENT, cb);
}
