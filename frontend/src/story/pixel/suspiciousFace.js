// The angry pixel man in the group behind Operation Paper Cut: glasses, brown suit, mustard shirt and a zigzag tie. Drawn in code.
import { createGrid } from './grid.js';
import { P } from './palette.js';

export const FACE = { w: 72, h: 92 };
const C = {
  skin: '#e8bd98', shade: '#cf9873', dark: '#a86f50', hair: '#5d4030', hairDark: '#432d22', hairLight: '#7a5740',
  suit: '#4b4340', suitDark: '#342e2d', suitLight: '#625753', shirt: '#b98f35', shirtDark: '#92702a',
  tie: '#5a3426', tieLight: '#d9b98a', frame: '#8d8674', white: '#f7f4ea', eye: '#3f6f9c', lip: '#b56a58',
};

/** @param {'open'|'half'|'closed'} eyes @param {-1|0|1} look where the eyes point */
export function suspiciousFace(eyes = 'open', look = 0) {
  const g = createGrid(FACE.w, FACE.h);
  /** The same shape on both sides of the middle line. */
  const row = (y, half, colour, h = 1) => g.rect(36 - half, y, half * 2, h, colour);

  // Suit
  [[60, 13], [61, 17], [62, 21], [63, 24], [64, 27], [65, 29], [66, 31], [68, 32], [71, 33], [75, 34], [81, 35]].forEach(([y, half]) => row(y, half, C.suit, FACE.h - y));
  g.rect(10, 78, 1, 14, C.suitDark).rect(61, 78, 1, 14, C.suitDark);
  // Shirt, a V between the lapels
  for (let y = 56; y < FACE.h; y += 1) row(y, Math.max(0, Math.round(12 - (y - 56) * 0.28)), C.shirt);
  for (let y = 58; y < FACE.h; y += 1) { // lapels
    const inner = Math.round(12 - (y - 56) * 0.28);
    const wide = y < 76 ? 3 + Math.round((y - 58) * 0.22) : Math.max(2, 8 - Math.round((y - 76) * 0.4));
    g.rect(36 - inner - wide, y, wide, 1, C.suitLight).rect(36 + inner, y, wide, 1, C.suitLight);
    g.rect(36 - inner - 1, y, 1, 1, C.suitDark).rect(36 + inner, y, 1, 1, C.suitDark);
  }
  // Neck and collar
  row(50, 8, C.shade, 8);
  row(50, 8, C.dark, 2);
  for (let i = 0; i < 7; i += 1) g.rect(27 + i, 54 + i, 3, 3, C.shirt).rect(42 - i, 54 + i, 3, 3, C.shirt).rect(27 + i, 57 + i, 3, 1, C.shirtDark).rect(42 - i, 57 + i, 3, 1, C.shirtDark);
  // Tie with zigzags
  row(59, 3, C.tie, 5);
  for (let y = 64; y < FACE.h; y += 1) {
    const half = Math.min(5, 2 + Math.floor((y - 62) / 5));
    row(y, half, C.tie);
    for (let x = 36 - half; x < 36 + half; x += 1) if ((y + Math.abs(((x + 40) % 6) - 3)) % 6 === 0) g.rect(x, y, 1, 1, C.tieLight);
  }

  // Ears, then the head
  g.rect(19, 30, 3, 9, C.shade).rect(50, 30, 3, 9, C.shade).rect(20, 32, 1, 5, C.dark).rect(51, 32, 1, 5, C.dark);
  row(12, 14, C.skin, 30);
  [[42, 14], [43, 13], [45, 12], [47, 11], [49, 9], [51, 7]].forEach(([y, half]) => row(y, half, C.skin, 2));
  g.rect(22, 38, 1, 5, C.shade).rect(49, 38, 1, 5, C.shade);
  row(52, 6, C.shade);

  // Hair: high forehead, parted on one side
  [[4, 8], [5, 11], [6, 13], [7, 14], [8, 15]].forEach(([y, half]) => row(y, half, C.hair));
  row(9, 16, C.hair, 5);
  g.rect(20, 14, 4, 14, C.hair).rect(48, 14, 4, 14, C.hair).rect(20, 25, 2, 5, C.hairDark).rect(50, 25, 2, 5, C.hairDark);
  g.rect(24, 14, 7, 2, C.hair).rect(24, 16, 4, 2, C.hair).rect(40, 14, 8, 1, C.hair).rect(44, 15, 4, 3, C.hair).rect(46, 18, 2, 2, C.hair);
  g.rect(31, 13, 9, 1, C.hairDark).rect(29, 6, 1, 6, C.hairDark).rect(30, 5, 12, 1, C.hairLight).rect(32, 8, 11, 1, C.hairLight).rect(35, 11, 9, 1, C.hairLight).rect(23, 9, 4, 1, C.hairLight);

  // Angry eyebrows: thick, high outside and low inside, with deep lines between them
  g.rect(31, 18, 10, 1, C.shade).rect(32, 20, 8, 1, C.shade);
  [[24, 21], [26, 22], [28, 23], [30, 24], [32, 25]].forEach(([x, y]) => g.rect(x, y, 2, 3, C.hairDark).rect(70 - x, y, 2, 3, C.hairDark));
  g.rect(34, 23, 1, 4, C.dark).rect(37, 23, 1, 4, C.dark);

  // Eyes
  for (const x of [26, 40]) {
    if (eyes === 'closed') g.rect(x, 29, 6, 3, C.shade).rect(x, 32, 6, 1, C.dark);
    else {
      g.rect(x, 29, 6, 4, C.white).rect(x + 2 + look, 29, 2, 4, C.eye).rect(x + 2 + look, 30, 2, 2, P.ink).rect(x, 28, 6, 1, C.dark);
      // The upper lid comes down towards the nose
      const inner = x < 36 ? x + 3 : x;
      g.rect(x, 28, 6, 1, C.shade).rect(x, 29, 6, 1, C.dark).rect(inner, 30, 3, 1, C.dark).rect(inner, 29, 3, 1, C.shade);
      if (eyes === 'half') g.rect(x, 28, 6, 3, C.shade).rect(x, 31, 6, 1, C.dark);
    }
  }
  // Glasses: thin metal frames
  for (const x of [23, 38]) g.rect(x, 27, 11, 1, C.frame).rect(x, 35, 11, 1, C.frame).rect(x, 28, 1, 7, C.frame).rect(x + 10, 28, 1, 7, C.frame);
  g.rect(34, 29, 4, 1, C.frame).rect(21, 29, 2, 1, C.frame).rect(49, 29, 2, 1, C.frame);

  // Nose and a deep frown
  g.rect(37, 31, 1, 8, C.shade).rect(33, 39, 6, 1, C.shade).rect(33, 40, 1, 1, C.dark).rect(38, 40, 1, 1, C.dark);
  g.rect(32, 44, 8, 1, C.dark).rect(30, 45, 3, 1, C.dark).rect(39, 45, 3, 1, C.dark).rect(29, 46, 2, 2, C.dark).rect(41, 46, 2, 2, C.dark);
  g.rect(33, 45, 6, 1, C.lip).rect(33, 48, 6, 1, C.shade);
  g.rect(29, 40, 1, 3, C.shade).rect(42, 40, 1, 3, C.shade); // tight cheeks
  return g;
}
