const KEY = 'branch_shield_mail_read';
const EVENT = 'shield-mail-read';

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
