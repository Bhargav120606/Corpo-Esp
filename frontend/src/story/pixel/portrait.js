// People drawn with the same detail as the angry man in suspiciousFace.js: shaded faces, real collars, hair with light in it.
import { createGrid } from './grid.js';
import { FACE, suspiciousFace } from './suspiciousFace.js';

export const PORTRAIT = { w: 88, mid: 44 };
const M = PORTRAIT.mid;
export const PALE = { skin: '#edc4a0', shade: '#d39c78', dark: '#a86f50' };
export const TAN = { skin: '#d6a074', shade: '#b67d52', dark: '#8a5836' };
export const BROWN = { skin: '#9c6746', shade: '#7c4d33', dark: '#553220' };
const WHITE = '#f7f4ea';
const INK = '#1b1d3a';

/** A lighter (k above 0) or darker (k below 0) version of a colour. */
export function tone(hex, k) {
  const part = (i) => {
    const v = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** A one dot edge in a darker shade of the colour beside it, so people stand out from each other. */
export function edged(g) {
  const out = createGrid(g.w, g.h);
  const at = (x, y) => (x >= 0 && y >= 0 && x < g.w && y < g.h ? g.cells[y * g.w + x] : null);
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const own = at(x, y);
      const near = own ? null : at(x - 1, y) ?? at(x + 1, y) ?? at(x, y + 1) ?? at(x, y - 1);
      if (own || near) out.rect(x, y, 1, 1, own ?? tone(near, -0.6));
    }
  }
  return out;
}

/**
 * One person from the front. The chin is at row 52 and the body goes on to the last row.
 * hair: short, messy, thin, long, curls, bob. wear: suit, shirt, knit, blouse. woman: softer face and smaller shoulders.
 * eyes: open, half, closed or ouch. look: where the eyes point, -1, 0 or 1. mood: calm, annoyed or angry. arm: 0, or the side that is raised (-1 left, 1 right).
 */
export function portrait(look, { eyes = 'open', look: gaze = 0, mood = 'calm', arm = 0, height = 140 } = {}) {
  const g = createGrid(PORTRAIT.w, height);
  const angry = mood === 'angry';
  const { skin, shade, dark, hair, hairColour: h, wear, cloth, tie, woman } = look;
  const hd = tone(h, -0.3);
  const hl = tone(h, 0.18);
  const fold = tone(cloth, -0.22);
  const lit = tone(cloth, 0.14);
  const row = (y, half, colour, tall = 1) => g.rect(M - half, y, half * 2, tall, colour);
  const both = (x, y, w, tall, colour) => g.rect(M - x - w, y, w, tall, colour).rect(M + x, y, w, tall, colour);
  const size = woman ? 0.82 : look.wide ? 1.08 : 1;
  const s = (n) => Math.round(n * size);

  // Hair that falls behind the body
  if (hair === 'long') { row(10, 17, hd, 6); row(16, 19, hd, 54); }
  if (hair === 'curls') { row(10, 16, hd, 6); row(16, 18, hd, 44); }
  if (hair === 'bob') { row(10, 17, hd, 6); row(16, 19, hd, 34); row(50, 17, hd, 3); }

  // Shoulders and body
  [[58, 11], [60, 15], [61, 18], [62, 22], [63, 24], [64, 27], [65, 29], [66, 31], [68, 32], [71, 33], [75, 34], [81, 35]].forEach(([y, half]) => row(y, s(half), cloth, height - y));
  if (look.stripes) for (let x = -30; x <= 30; x += 5) if (Math.abs(x) < s(33)) g.rect(M + x, 66, 1, height - 66, look.stripes);
  if (look.dots) {
    for (let y = 66; y < height; y += 6) {
      for (let x = -24; x < 22; x += 8) {
        const at = M + x + (y % 12 ? 0 : 4);
        g.rect(at, y, 2, 2, look.dots).rect(at, y, 1, 1, look.dots2);
      }
    }
  }
  both(s(25), 78, 1, height - 78, fold).rect(M - s(24), 84, 3, 1, fold).rect(M + s(24) - 3, 88, 3, 1, fold);

  // Neck
  const neck = woman ? 6 : 8;
  row(50, neck, shade, 11);
  row(50, neck, dark, 3);

  // Clothes
  if (wear === 'suit') {
    const inner = (y) => Math.max(0, Math.round(12 - (y - 56) * 0.28));
    for (let y = 56; y < Math.min(98, height); y += 1) row(y, inner(y), look.shirt ?? WHITE);
    for (let y = 58; y < Math.min(98, height); y += 1) {
      const wide = y < 76 ? 3 + Math.round((y - 58) * 0.22) : Math.max(2, 8 - Math.round((y - 76) * 0.4));
      both(inner(y), y, wide, 1, lit);
      both(inner(y), y, 1, 1, tone(cloth, -0.4));
    }
    g.rect(M, 98, 1, height, fold).rect(M - 3, 104, 2, 2, fold).rect(M - 3, 118, 2, 2, fold);
  }
  if (wear === 'suit' || wear === 'shirt') {
    const collar = wear === 'suit' ? WHITE : tone(cloth, 0.3);
    const crease = wear === 'suit' ? '#c9c2b2' : fold;
    for (let i = 0; i < 7; i += 1) {
      for (const x of [M - 9 + i, M + 6 - i]) g.rect(x, 54 + i, 3, 3, collar).rect(x, 57 + i, 3, 1, crease);
    }
    if (wear === 'shirt') g.rect(M - 12, 72, 1, 12, fold).rect(M + 12, 74, 1, 10, fold).rect(M + 10, 80, 8, 1, fold);
  }
  if (tie) {
    const end = wear === 'suit' ? 99 : 108;
    row(59, 3, tie, 5);
    row(63, 2, tone(tie, -0.3));
    for (let y = 64; y < Math.min(end, height); y += 1) {
      const half = Math.min(4, 2 + Math.floor((y - 62) / 6), end - y, wear === 'suit' ? Math.round(12 - (y - 56) * 0.28) : 4);
      row(y, half, tie);
      for (let x = -half; x < half; x += 1) if ((x + y) % 6 === 0) g.rect(M + x, y, 1, 1, look.tie2 ?? tone(tie, 0.4)); // slanted stripes
    }
  }
  if (wear === 'knit') {
    row(48, 8, cloth, 12).rect(M - 8, 50, 16, 1, fold).rect(M - 8, 53, 16, 1, fold);
    for (let y = 62; y < height; y += 1) { // cables
      const turn = y % 6 < 3 ? 0 : 1;
      for (const x of [-14, -5, 4, 13]) g.rect(M + x + turn, y, 1, 1, fold).rect(M + x + 2 - turn, y, 1, 1, lit);
    }
  }
  if (wear === 'blouse') {
    for (let y = 55; y < 72; y += 1) {
      const half = Math.max(1, Math.round((72 - y) * 0.5));
      row(y, half, y < 60 ? shade : skin);
      both(half, y, 3, 1, lit);
      both(half + 3, y, 1, 1, fold);
    }
    g.rect(M, 72, 1, height, fold);
    for (let y = 77; y < height; y += 10) g.rect(M + 1, y, 1, 1, WHITE);
  }

  // Arms
  if (look.crossed && !arm) {
    row(73, s(32), cloth, 11).rect(M - 30, 72, 60, 1, fold).rect(M - 30, 84, 60, 1, fold).rect(M - 16, 78, 34, 1, fold);
    g.rect(M - 25, 73, 9, 5, skin).rect(M - 25, 75, 8, 1, shade).rect(M + 18, 78, 9, 5, skin).rect(M + 19, 80, 8, 1, shade);
  }
  if (look.folded) { // hands together in front
    for (let i = 0; i < 22; i += 1) {
      const y = 112 - Math.round(i * 0.55);
      both(8 + i, y, 2, 10, cloth);
      both(8 + i, y, 2, 1, fold);
      both(8 + i, y + 10, 2, 1, fold);
    }
    both(7, 112, 3, 10, WHITE);
    row(112, 7, skin, 10).rect(M - 6, 115, 11, 1, shade).rect(M - 5, 118, 11, 1, shade).rect(M - 1, 112, 1, 10, dark);
  }
  if (look.seated) { // leaning on the knees, hands together
    const { legs } = look;
    both(2, 102, 30, height, legs);
    both(8, 100, 20, 2, legs);
    row(106, 2, tone(legs, -0.3), height);
    both(12, 103, 14, 1, tone(legs, 0.2));
    both(24, 74, 1, 18, fold);
    for (let i = 0; i < 24; i += 1) {
      const y = 88 + Math.round(i * 0.6);
      for (const side of [-1, 1]) {
        const x = side > 0 ? M + 29 - i : M - 33 + i;
        if (side !== arm) g.rect(x, y, 4, 9, i < 7 ? cloth : skin).rect(x, y + 8, 4, 1, i < 7 ? fold : shade); // a raised arm is not on the knee
      }
    }
    row(101, 7, skin, 10).rect(M - 6, 104, 11, 1, shade).rect(M - 5, 107, 11, 1, shade).rect(M - 1, 101, 1, 9, dark);
  }
  if (arm) {
    const put = (from, y, w, tall, colour) => g.rect(arm > 0 ? M + from : M - from - w, y, w, tall, colour);
    const out = s(24);
    put(out, 63, 12, 14, cloth);
    put(out + 4, 34, 9, 34, cloth);
    put(out + 4, 34, 1, 28, fold);
    put(out + 4, 31, 9, 3, wear === 'suit' ? WHITE : fold);
    put(out + 4, 20, 9, 11, skin);
    put(out + 3, 24, 1, 4, skin);
    put(out + 6, 21, 1, 6, shade);
    put(out + 9, 21, 1, 6, shade);
  }

  // Ears and head
  if (!woman) both(14, 30, 3, 9, shade).rect(M - 16, 32, 1, 5, dark).rect(M + 15, 32, 1, 5, dark);
  row(12, 14, skin, woman ? 28 : 30);
  const jaw = woman ? [[40, 13], [42, 12], [44, 11], [46, 9], [48, 7], [50, 5]] : [[42, 14], [43, 13], [45, 12], [47, 11], [49, 9], [51, 7]];
  jaw.forEach(([y, half]) => row(y, half, skin, 2));
  row(52, woman ? 4 : 6, shade);
  both(13, 36, 1, woman ? 4 : 7, shade);
  if (look.wide) both(12, 43, 2, 4, skin).rect(M - 9, 49, 18, 1, shade);

  // Hair in front
  const cap = () => {
    [[4, 8], [5, 11], [6, 13], [7, 14], [8, 15]].forEach(([y, half]) => row(y, half, h));
    row(9, 16, h, 5);
    g.rect(M - 6, 5, 12, 1, hl).rect(M - 4, 8, 11, 1, hl).rect(M - 13, 9, 5, 1, hl).rect(M - 1, 11, 9, 1, hl).rect(M - 7, 6, 1, 6, hd);
  };
  if (hair === 'short') {
    cap();
    both(13, 14, 3, 13, h);
    both(14, 24, 2, 6, hd);
    row(14, 13, h, 2).rect(M - 13, 16, 8, 1, h).rect(M - 13, 17, 3, 2, h).rect(M + 9, 16, 4, 2, h).rect(M - 5, 16, 14, 1, hd);
  }
  if (hair === 'messy') {
    row(2, 7, h, 2);
    cap();
    g.rect(M - 11, 3, 5, 2, h).rect(M + 6, 3, 4, 3, h).rect(M + 13, 6, 3, 3, h).rect(M - 17, 11, 2, 6, h).rect(M + 15, 11, 2, 8, h);
    both(13, 14, 4, 16, h);
    both(14, 26, 3, 6, hd);
    g.rect(M - 13, 14, 26, 3, h).rect(M - 13, 17, 12, 2, h).rect(M - 11, 19, 8, 2, h).rect(M - 9, 21, 4, 1, hd).rect(M + 3, 17, 10, 2, h).rect(M + 8, 19, 5, 3, h).rect(M - 1, 17, 4, 1, hd).rect(M - 8, 14, 1, 6, hl).rect(M + 7, 14, 1, 4, hl);
  }
  if (hair === 'thin') {
    [[6, 10], [7, 12], [8, 13], [9, 14]].forEach(([y, half]) => row(y, half, h));
    row(10, 15, h, 3);
    row(10, 10, skin, 4).rect(M - 8, 9, 16, 1, hl).rect(M - 6, 12, 12, 1, shade);
    both(13, 12, 3, 18, h);
    both(11, 12, 2, 6, h);
    both(14, 25, 2, 6, hd);
    g.rect(M - 15, 14, 1, 8, hl);
  }
  if (woman) {
    cap();
    const down = { long: 66, bob: 50, curls: 34 }[hair];
    both(13, 14, 5, down - 14, h);
    g.rect(M - 16, 18, 1, down - 20, hl).rect(M + 16, 18, 1, down - 22, hd).rect(M + 13, 26, 1, down - 26, hd);
    if (hair === 'bob') {
      row(12, 13, h, 4).rect(M - 13, 16, 14, 3, h).rect(M - 13, 19, 8, 2, h).rect(M + 7, 16, 6, 4, h).rect(M - 3, 15, 1, 4, hd).rect(M - 10, 13, 1, 7, hl);
      both(12, 48, 5, 3, hd);
    } else g.rect(M - 13, 12, 10, 4, h).rect(M - 13, 16, 6, 4, h).rect(M - 13, 20, 3, 5, h).rect(M + 1, 12, 12, 3, h).rect(M + 6, 15, 7, 4, h).rect(M + 10, 19, 3, 6, h).rect(M - 2, 5, 1, 8, hd);
    if (hair === 'long') both(13, 60, 4, 14, h).rect(M - 15, 62, 1, 14, hl).rect(M + 14, 62, 1, 10, hd);
    if (hair === 'curls') {
      for (let y = 34; y < 76; y += 1) {
        const wave = Math.round(Math.sin(y / 3.2) * 1.6);
        both(13 + wave, y, y > 70 ? 3 : 6, 1, h).rect(M - 17 - wave, y, 1, 1, hl).rect(M + 14 + wave, y, 1, 1, hd);
      }
    }
  }

  // Eyebrows and eyes
  const brow = tone(h, -0.3);
  if (eyes === 'ouch' || angry) {
    both(8, 23, 4, 2, brow);
    both(3, 25, 5, 2, brow);
  } else if (mood === 'annoyed') {
    both(8, 24, 4, 2, brow);
    both(3, 25, 5, 2, brow);
    g.rect(M - 2, 23, 1, 4, dark).rect(M + 1, 23, 1, 4, dark).rect(M - 6, 19, 12, 1, shade);
  } else both(4, woman ? 25 : 24, 8, woman ? 1 : 2, brow);
  for (const x of [M - 10, M + 4]) {
    if (eyes === 'ouch') g.rect(x, 30, 6, 1, dark).rect(x < M ? x + 4 : x, 31, 2, 1, dark).rect(x, 32, 6, 1, dark).rect(x, 34, 6, 1, shade);
    else if (eyes === 'closed') g.rect(x, 29, 6, 3, shade).rect(x, 32, 6, 1, dark);
    else {
      g.rect(x, 29, 6, 4, WHITE).rect(x + 2 + gaze, 29, 2, 4, look.eye ?? '#5b3b28').rect(x + 2 + gaze, 30, 2, 2, INK).rect(x, 28, 6, 1, woman ? INK : dark).rect(x, 33, 6, 1, shade);
      if (woman) g.rect(x < M ? x - 1 : x + 6, 28, 1, 2, INK);
      if (eyes === 'half') g.rect(x, 28, 6, 3, shade).rect(x, 31, 6, 1, dark);
    }
  }
  if (look.old) both(4, 35, 6, 1, shade).rect(M - 6, 20, 12, 1, shade);

  // Nose and mouth
  g.rect(M + 1, 31, 1, 8, shade).rect(M - 3, 39, 6, 1, shade).rect(M - 3, 40, 1, 1, dark).rect(M + 2, 40, 1, 1, dark);
  if (look.moustache) row(42, 6, hd, 2).rect(M - 7, 43, 2, 2, hd).rect(M + 5, 43, 2, 2, hd);
  if (eyes === 'ouch') row(44, 4, '#5e2326', 5).rect(M - 3, 44, 6, 1, WHITE).rect(M - 2, 47, 4, 2, '#b65a58');
  else if (angry) row(43, 5, woman ? '#b5414b' : dark, 5).rect(M - 4, 44, 8, 3, WHITE).rect(M - 4, 45, 8, 1, '#c9c2b2').rect(M - 2, 44, 1, 3, '#c9c2b2').rect(M + 1, 44, 1, 3, '#c9c2b2');
  else if (mood === 'annoyed') row(45, 4, dark).rect(M - 6, 46, 3, 1, dark).rect(M + 3, 46, 3, 1, dark).rect(M - 7, 47, 1, 2, dark).rect(M + 6, 47, 1, 2, dark).rect(M - 3, 46, 6, 1, tone(dark, 0.22));
  else if (woman) row(44, 4, '#b5414b').rect(M - 5, 45, 10, 1, '#7c2c35').rect(M - 3, 46, 6, 1, '#cf6068').rect(M - 6, 44, 1, 1, shade).rect(M + 5, 44, 1, 1, shade);
  else row(45, 5, dark).rect(M - 6, 44, 1, 1, dark).rect(M + 5, 44, 1, 1, dark).rect(M - 4, 46, 8, 1, tone(dark, 0.22)).rect(M - 2, 49, 4, 1, shade);
  return edged(g);
}

/** The angry man, in the same size as the others. */
export function angryPortrait({ eyes = 'open', height = 140 } = {}) {
  const g = createGrid(PORTRAIT.w, height);
  const side = M - FACE.w / 2;
  const fold = '#342e2d';
  g.rect(side + 1, FACE.h, 70, height, '#4b4340').rect(side + 10, FACE.h, 1, height, fold).rect(side + 61, FACE.h, 1, height, fold);
  g.rect(M, FACE.h, 1, height, fold).rect(M - 3, 104, 2, 2, fold).rect(M - 3, 118, 2, 2, fold);
  suspiciousFace(eyes).cells.forEach((colour, i) => { if (colour) g.rect(side + (i % FACE.w), Math.floor(i / FACE.w), 1, 1, colour); });
  return edged(g);
}

/** A bent arm from the shoulder over the elbow to the hand, drawn over the body. */
export function drawArm(ctx, { cloth, skin, shade, wear }, shoulder, elbow, hand) {
  const line = (from, to, size, colour) => {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y));
    ctx.fillStyle = colour;
    for (let n = 0; n <= steps; n += 1) ctx.fillRect(Math.round(from.x + ((to.x - from.x) * n) / steps - size / 2), Math.round(from.y + ((to.y - from.y) * n) / steps - size / 2), size, size);
  };
  const edge = tone(cloth, -0.45);
  line(shoulder, elbow, 12, edge);
  line(elbow, hand, 12, edge);
  line(shoulder, elbow, 10, cloth);
  line(elbow, hand, 10, cloth);
  const side = Math.sign(hand.x - elbow.x);
  const x = Math.round(hand.x);
  const y = Math.round(hand.y);
  const box = (dx, dy, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(side > 0 ? x + dx : x - dx - w, y + dy, w, h); };
  box(0, -6, 4, 12, wear === 'suit' ? '#f7f4ea' : tone(cloth, 0.3));
  box(4, -6, 11, 12, tone(skin, -0.6));
  box(4, -5, 10, 10, skin);
  for (const dy of [-2, 1]) box(9, dy, 5, 1, shade);
}
