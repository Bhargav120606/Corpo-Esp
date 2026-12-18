// Pam Beesly for checkpoint 3. She is the same Pam as in checkpoint 1: the face() in filmChars.js (dark auburn curls, green eyes,
// burgundy blouse), scaled up to the boss's frame (160 by 170) the same way bossRoom.js scales Michael. To change how Pam looks,
// edit her line in CHARS (filmChars.js) and she changes everywhere at once.
import { createGrid } from './grid.js';
import { face } from './filmChars.js';
import { edged, PORTRAIT } from './portrait.js';

const B = { w: 160, h: 170, mid: 80 };
const K = 4 / 3; // the same scale as the boss's head
const TOP = 76 - 53 * K; // puts her head where his is, so they stand side by side at one height

/** Pam from the front. mood: calm, worried or annoyed. mouth: 0 shut, 1 open (talking). blink: eyes shut. */
export function pam({ mood = 'calm', mouth = 0, blink = false } = {}) {
  const src = face('pam', { mood: mood === 'calm' ? 'calm' : 'annoyed', eyes: blink ? 'closed' : 'open', mouth: mouth ? 'talk' : null });
  const g = createGrid(B.w, B.h);
  const left = B.mid - PORTRAIT.mid * K;
  for (let y = 0; y < B.h; y += 1) {
    const sy = Math.floor((y - TOP) / K);
    if (sy < 0 || sy >= src.h) continue;
    for (let x = 0; x < B.w; x += 1) {
      const sx = Math.floor((x - left) / K);
      const c = sx >= 0 && sx < src.w ? src.cells[sy * src.w + sx] : null;
      if (c) g.rect(x, y, 1, 1, c);
    }
  }
  return edged(g);
}
