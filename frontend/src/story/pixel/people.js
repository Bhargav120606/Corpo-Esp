// People are drawn from a seed, so each employee always looks the same on every screen.
import { createGrid } from './grid.js';
import { P } from './palette.js';

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Style choices only. They carry no information about the person. */
export function looksOf(id) {
  const h = hash(id);
  return {
    skin: [P.tan, P.wood][h % 2],
    hair: [P.ink, P.umber, P.navy][(h >>> 3) % 3],
    style: (h >>> 6) % 4, // 0 short, 1 side parting, 2 long, 3 bun
    shirt: [P.blue, P.green, P.slate, P.yellow, P.red][(h >>> 9) % 5],
    glasses: (h >>> 13) % 3 === 0,
  };
}

/**
 * A 16 by 24 standing figure.
 * @param {'down'|'up'|'side'} facing side means facing right
 * @param {0|1|2} step 0 stands, 1 and 2 are the two walking frames
 */
export function figure({ skin, hair, style, shirt, glasses, hat }, facing = 'down', step = 0) {
  const g = createGrid(16, 24);
  const [left, right] = [[0, 0], [2, 0], [0, 2]][step];
  g.rect(5, 18, 3, 5 - left, P.navy).rect(8, 18, 3, 5 - right, P.navy);
  g.rect(5, 22 - left, 3, 1, P.ink).rect(8, 22 - right, 3, 1, P.ink);
  g.rect(4, 11, 8, 8, shirt);
  if (facing === 'side') g.rect(7, 12, 2, 5, P.ink).rect(7, 16, 2, 1, skin);
  else g.rect(3, 12, 1, 5, shirt).rect(12, 12, 1, 5, shirt).rect(3, 17, 1, 1, skin).rect(12, 17, 1, 1, skin);
  g.rect(4, 3, 8, 8, skin);
  if (facing === 'up') g.rect(4, 2, 8, 8, hair);
  else if (facing === 'side') g.rect(4, 2, 8, 3, hair).rect(4, 4, 3, 5, hair).rect(10, 6, 1, 2, P.ink);
  else {
    g.rect(4, 2, 8, 3, hair).rect(6, 6, 1, 2, P.ink).rect(9, 6, 1, 2, P.ink);
    if (style === 1) g.rect(4, 5, 3, 1, hair);
    if (glasses) g.rect(5, 6, 6, 1, P.ink);
  }
  if (style === 2) g.rect(3, 4, 1, 8, hair).rect(facing === 'side' ? 3 : 12, 4, 1, 8, hair);
  if (style === 3) g.rect(6, 0, 4, 2, hair);
  if (hat) {
    g.rect(2, 4, 12, 1, P.ink).rect(5, 0, 6, 4, P.umber).rect(5, 3, 6, 1, P.yellow);
    if (facing !== 'up') g.rect(7, 11, 2, 4, P.cream); // collar
  }
  return g;
}

export const DETECTIVE = { skin: P.tan, hair: P.umber, style: 0, shirt: P.wood, glasses: false, hat: true };

/** A 24 by 24 portrait with a face that follows the mood. */
export function portrait(id, mood = 'calm', looks = looksOf(id)) {
  const { skin, hair, style, shirt, glasses } = looks;
  const g = createGrid(24, 24).rect(0, 0, 24, 24, P.sky);
  if (style === 2) g.rect(5, 6, 14, 13, hair);
  if (style === 3) g.rect(9, 1, 6, 3, hair);
  g.rect(4, 20, 16, 4, shirt).rect(10, 17, 4, 4, skin).rect(7, 5, 10, 13, skin);
  g.rect(7, 3, 10, 4, hair).rect(6, 5, 1, 5, hair).rect(17, 5, 1, 5, hair);
  if (style === 1) g.rect(7, 7, 5, 1, hair);
  g.rect(9, 10, 2, 2, P.ink).rect(13, 10, 2, 2, P.ink);
  if (glasses) g.rect(8, 9, 8, 1, P.ink).rect(8, 9, 1, 4, P.ink).rect(15, 9, 1, 4, P.ink);
  if (mood === 'angry') g.rect(9, 8, 1, 1, P.ink).rect(10, 9, 1, 1, P.ink).rect(14, 8, 1, 1, P.ink).rect(13, 9, 1, 1, P.ink).rect(10, 15, 4, 1, P.red);
  else if (mood === 'nervous') g.rect(10, 15, 1, 1, P.red).rect(11, 14, 1, 1, P.red).rect(12, 15, 1, 1, P.red).rect(13, 14, 1, 1, P.red).rect(18, 8, 1, 3, P.cream);
  else if (mood === 'cooperative') g.rect(9, 14, 1, 1, P.red).rect(10, 15, 4, 1, P.red).rect(14, 14, 1, 1, P.red);
  else g.rect(10, 15, 4, 1, P.red);
  return g;
}
