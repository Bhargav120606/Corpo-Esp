// Pam Beesly, drawn the way the boss is in bossRoom.js: the same size (160 by 170), the same shaded face rows and the same outline pass,
// so she fits wherever he does. Long wavy auburn hair over the shoulders, grey-blue eyes, small hoop earrings, a pink collared blouse.
import { createGrid } from './grid.js';
import { edged } from './portrait.js';

const P = {
  skin: '#f1d3b8', shade: '#dcab8b', dark: '#b98062', blush: '#eeb3a3',
  hair: '#ab683f', hairHi: '#d49a66', hairDark: '#7c452c', brow: '#7f4c2d',
  blouse: '#dfa1b2', blouseHi: '#efc6d1', blouseDark: '#bd7b90', fold: '#a8657b',
  eye: '#7d9bb6', white: '#f7f4ea', ink: '#1b1d3a', lip: '#c9677b', lipDark: '#9e4559', gold: '#dcb455',
};
const B = { w: 160, h: 170, mid: 80 };
const at = (dx) => B.mid + dx;

/** Pam from the front. mood: calm, worried or annoyed. mouth: 0 shut, 1 open (talking). blink: eyes shut. */
export function pam({ mood = 'calm', mouth = 0, blink = false } = {}) {
  const g = createGrid(B.w, B.h);
  const row = (y, half, c, tall = 1) => g.rect(B.mid - half, y, half * 2, tall, c);
  const both = (x, y, w, tall, c) => g.rect(at(-x - w), y, w, tall, c).rect(at(x), y, w, tall, c);

  // Hair behind her head, neck and shoulders
  g.poly([[at(-24), 16], [at(24), 16], [at(33), 48], [at(37), 112], [at(31), 136], [at(-31), 136], [at(-37), 112], [at(-33), 48]], P.hairDark);

  // Blouse, a little narrower in the shoulders than the boss's suit
  g.poly([[at(-10), 78], [at(10), 78], [at(28), 86], [at(46), 94], [at(55), 106], [at(60), 132], [at(62), 170], [at(-62), 170], [at(-60), 132], [at(-55), 106], [at(-46), 94], [at(-28), 86]], P.blouse);
  g.poly([[at(-46), 96], [at(-42), 96], [at(-44), 170], [at(-50), 170]], P.blouseDark).poly([[at(46), 96], [at(42), 96], [at(44), 170], [at(50), 170]], P.blouseDark);
  g.rect(at(-30), 120, 1, 50, P.blouseDark).rect(at(30), 124, 1, 46, P.blouseDark).rect(at(-20), 132, 1, 38, P.blouseHi).rect(at(21), 136, 1, 34, P.blouseHi);
  // Neck and the open collar
  row(70, 10, P.shade, 16);
  row(70, 10, P.dark, 7);
  g.poly([[at(-12), 78], [at(12), 78], [at(1), 106], [at(-1), 106]], P.skin).rect(at(-1), 84, 2, 1, P.shade);
  g.poly([[at(-13), 75], [at(-1), 106], [at(-14), 112], [at(-28), 91], [at(-23), 82]], P.blouseHi).poly([[at(13), 75], [at(1), 106], [at(14), 112], [at(28), 91], [at(23), 82]], P.blouseHi);
  g.poly([[at(-13), 75], [at(-11), 75], [at(1), 105], [at(-1), 106]], P.fold).poly([[at(13), 75], [at(11), 75], [at(-1), 105], [at(1), 106]], P.fold);
  g.rect(at(0), 108, 1, 62, P.fold);
  for (let y = 116; y < 170; y += 16) g.rect(at(2), y, 3, 3, P.white).rect(at(3), y + 1, 1, 1, P.blouseDark);

  // Head: a softer, slightly narrower face than his
  both(17, 43, 3, 13, P.shade);
  both(17, 46, 1, 7, P.dark);
  row(22, 18, P.skin, 36);
  [[58, 17], [61, 16], [64, 15], [67, 13], [70, 11], [72, 9], [74, 7], [75, 5]].forEach(([y, half]) => row(y, half, P.skin, 3));
  row(76, 6, P.shade);
  g.rect(at(15), 40, 3, 19, P.shade).rect(at(13), 60, 3, 5, P.shade);

  // Hair in front: the top, a swept fringe, and the waves that fall over her shoulders
  [[13, 9], [14, 13], [15, 16], [16, 18], [17, 19], [18, 20]].forEach(([y, half]) => row(y, half, P.hair));
  row(19, 21, P.hair, 7);
  g.poly([[at(-20), 25], [at(-4), 24], [at(9), 27], [at(15), 35], [at(8), 31], [at(-6), 29], [at(-17), 37], [at(-20), 40]], P.hair);
  g.rect(at(-14), 16, 18, 1, P.hairHi).rect(at(-17), 19, 26, 1, P.hairHi).rect(at(-12), 22, 22, 1, P.hairHi).rect(at(-4), 25, 14, 1, P.hairHi).rect(at(-12), 28, 6, 1, P.hairHi);
  for (const s of [-1, 1]) {
    for (let y = 26; y < 134; y += 1) {
      const wave = Math.round(Math.sin((y + (s > 0 ? 7 : 0)) / 5) * 2.2);
      const inner = y < 58 ? 18 : y < 84 ? 20 : 25;
      let outer = inner + (y < 40 ? 5 : 11) + wave;
      if (y > 120) outer -= (y - 120) >> 1; // the ends thin out
      if (outer <= inner) continue;
      const x = s < 0 ? at(-outer) : at(inner);
      g.rect(x, y, outer - inner, 1, P.hair);
      if ((y * 3 + (s > 0 ? 2 : 0)) % 9 === 0) g.rect(s < 0 ? at(-outer + 2) : at(inner + 2), y, 3, 1, P.hairHi);
      if ((y + 4) % 7 === 0) g.rect(s < 0 ? at(-inner - 3) : at(inner), y, 3, 1, P.hairDark);
    }
  }
  // Small hoop earrings, just below the hair
  for (const s of [-1, 1]) {
    const x = s < 0 ? at(-21) : at(18);
    g.rect(x, 67, 4, 1, P.gold).rect(x, 67, 1, 5, P.gold).rect(x + 3, 67, 1, 5, P.gold).rect(x, 71, 4, 1, P.gold);
  }

  // Brows
  for (const s of [-1, 1]) {
    const brow = (i) => (mood === 'worried' ? [43, 42, 41, 40, 40][i] : mood === 'annoyed' ? [42, 42, 42, 41, 41][i] : [42, 41, 40, 40, 41][i]); // outside to inside
    for (let i = 0; i < 5; i += 1) {
      const x = 14 - i * 2.5;
      g.rect(at(s < 0 ? -Math.round(x) : Math.round(x) - 3), brow(i), 3, 2, P.brow);
    }
  }
  // Eyes
  for (const x of [-13, 5]) {
    if (blink) g.rect(at(x), 49, 8, 1, P.dark).rect(at(x), 47, 8, 2, P.shade);
    else {
      g.rect(at(x), 47, 8, 4, P.white).rect(at(x + 2), 47, 4, 4, P.eye).rect(at(x + 3), 48, 2, 2, P.ink).rect(at(x + 3), 47, 1, 1, '#ffffff').rect(at(x), 46, 8, 1, P.ink);
      g.rect(x < 0 ? at(x - 1) : at(x + 8), 46, 1, 2, P.ink); // outer lashes
    }
    g.rect(at(x + 1), 52, 6, 1, P.shade);
  }
  // Nose, cheeks, mouth
  g.rect(at(1), 48, 1, 9, P.shade).rect(at(-3), 57, 6, 1, P.shade).rect(at(-3), 58, 2, 1, P.dark).rect(at(1), 58, 2, 1, P.dark).rect(at(-1), 54, 1, 3, '#fbe3cf');
  g.rect(at(-15), 58, 6, 3, P.blush).rect(at(9), 58, 6, 3, P.blush);
  if (mouth === 0) {
    g.rect(at(-6), 65, 12, 1, P.lipDark).rect(at(-4), 64, 3, 1, P.lip).rect(at(1), 64, 3, 1, P.lip).rect(at(-5), 66, 10, 2, P.lip).rect(at(-3), 68, 6, 1, P.shade);
  } else {
    g.rect(at(-5), 64, 10, 5, '#5c2420').rect(at(-4), 64, 8, 1, P.white).rect(at(-5), 63, 10, 1, P.lip).rect(at(-4), 69, 8, 2, P.lip);
  }
  return edged(g);
}
