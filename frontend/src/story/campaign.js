// Story mode: the checkpoints play one after another, with a fade to black between them.
import db from '../localDb.js';
import { shuffleMailbox } from '../os/mailSeed.js';
import { startMission } from './pamMission.js';

// A new campaign gets a new Mystery Spy: the line-up reshuffles the spy the next time it opens.
const NEW_SPY_KEY = 'branch_shield_new_spy';
function markNewSpy() {
  try { window.sessionStorage.setItem(NEW_SPY_KEY, '1'); } catch { /* storage blocked: keep the current spy */ }
}
/** True once after a campaign starts. */
export function takeNewSpy() {
  try {
    if (window.sessionStorage.getItem(NEW_SPY_KEY) !== '1') return false;
    window.sessionStorage.removeItem(NEW_SPY_KEY);
    return true;
  } catch { return false; }
}

/** The chapters, in play order. The last entry is the ending cutscene. */
export const CHAPTERS = [
  { name: 'Operation Paper Cut', href: '#/cutscene', onOpen: () => markNewSpy() },
  { name: 'The Fake Helpdesk', href: '#/helpdesk', onOpen: () => shuffleMailbox() },
  { name: 'Mystery Spy', href: '#/pam', onOpen: () => startMission() },
  // Pam got the Q3 price plan's access code in Checkpoint 3; now the last leaks are found and the plan is locked away.
  { name: 'The Insider Threat & Corporate Vault', href: '#/vault' },
  { name: 'Case Closed', href: '#/finale', ending: true }, // the ending cutscene: views/story/Finale.jsx
];

export const FADE_MS = 800; // how long the screen takes to go black, and again to light up
export const HOLD_MS = 1100; // how long the black card stays

// A tiny store for the fade, so one overlay in App can show it on any screen.
const listeners = new Set();
let fade = null; // { phase: 'out' | 'hold' | 'in', chapter }
const set = (next) => { fade = next; listeners.forEach((fn) => fn()); };
export const getFade = () => fade;
export const subscribeFade = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// What the browser keeps for one sitting: the opening cutscenes and screens that play only once.
const SEEN_KEYS = [
  'branch_shield_cutscene_seen',
  'branch_shield_briefed',
  'branch_shield_helpdesk_film_seen',
  'branch_shield_os_intro_seen',
  'branch_shield_mail_read',
  'branch_shield_mail_spam',
  'branch_shield_mystery_active',
];

/** Forgets the saved game: cases, chats, mails read, links checked, and the once-only cutscenes. */
export function forgetGame() {
  db.reset();
  try { SEEN_KEYS.forEach((k) => window.sessionStorage.removeItem(k)); } catch { /* storage is blocked: nothing was kept */ }
}

/**
 * The campaign is lost: wipe the progress and play it again from checkpoint 1.
 * resetStory clears the story progress React still holds in memory.
 */
export function restartCampaign(resetStory) {
  forgetGame();
  resetStory?.();
  playChapter(0);
}

/** Fades to black, opens chapter `index` (0 based) behind the black, then lights the screen up again. */
export function playChapter(index) {
  const chapter = CHAPTERS[index];
  if (!chapter || fade) return;
  set({ phase: 'out', index, chapter });
  setTimeout(() => {
    chapter.onOpen?.();
    window.location.hash = chapter.href;
    set({ phase: 'hold', index, chapter });
    setTimeout(() => {
      set({ phase: 'in', index, chapter });
      setTimeout(() => set(null), FADE_MS);
    }, HOLD_MS);
  }, FADE_MS);
}
