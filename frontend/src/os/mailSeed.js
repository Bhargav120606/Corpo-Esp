// Which mails this run's mailbox holds. Every mail screen (Mail, Submit Spam, the unread badge) reads the same seed.
import db from '../localDb.js';

const KEY = 'mailSeed';
const fresh = () => Math.floor(Math.random() * 2 ** 31);

export function mailSeed() {
  let seed = db.get('game', KEY);
  if (seed == null) {
    seed = fresh();
    db.set('game', KEY, seed);
  }
  return seed;
}

/** Deals a new mailbox: called when the Helpdesk chapter starts. */
export const shuffleMailbox = () => db.set('game', KEY, fresh());
