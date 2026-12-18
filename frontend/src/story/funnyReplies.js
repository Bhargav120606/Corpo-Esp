// The Harlow branch's reply once the access code is decoded: a short, silly note, different every run.
import { Rng } from './datareq.js';

const OPENERS = [
  'Code confirmed: {code}. You are officially trusted.',
  'Nice decoding! {code} is correct.',
  '{code}. Yes! You cracked it, and nobody had to cry.',
  'Access granted ({code}). Please clap quietly.',
  'Ding ding ding! {code} it is.',
];

const BODIES = [
  'The Q3 price plan is safe with us. Our manager guarded it all night and only fell asleep twice.',
  'We would send the Q3 price plan, but the printer here is still holding a grudge. Check your inbox instead.',
  'Our branch has a new policy: no secrets before coffee. It is now 3pm, so you are fine.',
  'The Q3 price plan is on its way. It is travelling first class, which is a stapler on a rolling chair.',
  'We tried to encrypt the plan ourselves. It now says "meeting at 5" in a language nobody speaks. Use the code.',
  'Somebody ate your reply sandwich, but the plan survived. Our sandwich thief has been identified (it was Kevin).',
  'The Q3 price plan has been sealed in a folder labelled "boring". Nobody will ever look inside.',
  'Please do not tell Scranton we use sticky notes for our passwords. They are encrypted, though. In crayon.',
];

const SIGNOFFS = [
  'Regards, the Harlow data desk',
  'Yours in paper, Harlow branch',
  'Beep boop, Harlow IT (not a robot)',
  'Stay secret, stay snacky. Harlow',
  'Sent from the good copier, Harlow branch',
];

/** A funny note for this run's seed, with the decoded code in it. */
export function funnyReply(seed, code) {
  const rng = new Rng((seed ^ 0x51ed270b) >>> 0);
  const pick = (list) => list[rng.below(list.length)];
  return `${pick(OPENERS).replace('{code}', code)}\n\n${pick(BODIES)}\n\n${pick(SIGNOFFS)}`;
}
