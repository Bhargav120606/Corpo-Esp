// Story mode: the checkpoints play one after another, with a fade to black between them.
import { startMission } from './pamMission.js';

/** The chapters, in play order. The last entry is the ending cutscene. */
export const CHAPTERS = [
  { name: 'Operation Paper Cut', href: '#/cutscene' },
  { name: 'The Fake Helpdesk', href: '#/helpdesk' },
  { name: 'Mystery Spy', href: '#/pam', onOpen: () => startMission() },
  // Hidden for now, so Case Closed plays right after Checkpoint 3 (the Vault page still works at #/vault):
  // { name: 'The Insider Threat & Corporate Vault', href: '#/vault' },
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
