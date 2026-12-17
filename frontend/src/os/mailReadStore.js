import db from '../localDb.js';

// The mails opened and marked as spam, kept in the local database (table "mail").
const EVENT = 'shield-mail-read';
const SPAM_EVENT = 'shield-mail-spam';

const adopted = () => {
  db.adopt('mail', 'read', 'branch_shield_mail_read');
  db.adopt('mail', 'spam', 'branch_shield_mail_spam');
};

export function loadReadMail() {
  adopted();
  const raw = db.get('mail', 'read', []);
  return new Set(Array.isArray(raw) ? raw : []);
}

export function markMailRead(eventId) {
  if (!eventId) return;
  const read = loadReadMail();
  if (read.has(eventId)) return;
  read.add(eventId);
  db.set('mail', 'read', [...read]);
  window.dispatchEvent(new Event(EVENT));
}

export function onMailReadChange(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function loadUserSpam() {
  adopted();
  const raw = db.get('mail', 'spam', {});
  return raw && typeof raw === 'object' ? raw : {};
}

export function saveUserSpam(nextMap) {
  db.set('mail', 'spam', nextMap);
  window.dispatchEvent(new Event(SPAM_EVENT));
}

export function onUserSpamChange(cb) {
  window.addEventListener(SPAM_EVENT, cb);
  return () => window.removeEventListener(SPAM_EVENT, cb);
}
