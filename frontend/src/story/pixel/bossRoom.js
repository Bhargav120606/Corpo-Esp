// The cutscene of problem statement 1: the boss sits down at his desk, talks to us and bangs the table. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { edged, PORTRAIT, tone } from './portrait.js';
import { face } from './filmChars.js';

const SAME_FACE = true; // false brings back the older, rounder face drawn below

export const SHOT = { w: 130, h: 196 }; // the part that must always be on the page, in dots
const TOP = 12; // wall above the picture
const DESK = 148; // the table starts here
const C = {
  wall: '#e6e2d3', wallLow: '#d8d2bf', frame: '#2c2a30', slat: '#d9d6c6', slatDark: '#8f8c7c', leaf: '#5d7f4d', leafDark: '#3f5f38',
  skin: '#edc4a0', shade: '#d39c78', dark: '#a86f50', hair: '#2d2320', hairHi: '#4d3b33', suit: '#3b3d45', stripe: '#4b4e58', suitHi: '#555965', suitDark: '#24252b',
  shirt: '#a9c4f2', shirtDark: '#7f9ccc', tie: '#3a3d4a', tieHi: '#54586a', white: '#f7f4ea', ink: '#1b1d3a', wood: '#5a3826', woodHi: '#8a5c3c', woodDark: '#3c2418',
};
const RAINBOW = ['#e23b3b', '#f08a24', '#f5d02c', '#3fae4f', '#2f7fe0', '#e0489c', '#34c0c9'];

/** The office behind him. mid is the column of his nose. */
function room(w, h, mid, top) {
  const g = createGrid(w, h);
  const r = (x, y, rw, rh, c) => g.rect(mid + x, top + y, rw, rh, c);
  g.rect(0, 0, w, h, C.wall).rect(0, 0, w, 3, C.frame);
  for (let y = 3; y < top - 8; y += 14) g.rect(0, y, w, 1, '#dad5c3');

  // Windows with blinds on the left, plants behind them
  for (let x = -24; mid + x > 0; x -= 64) {
    r(x - 56, -8, 56, 112, C.frame);
    r(x - 54, -6, 52, 108, '#a9bfae');
    for (let i = 0; i < 26; i += 1) r(x - 53 + ((i * 17) % 46), 60 + ((i * 11) % 36), 7, 5, i % 2 ? C.leaf : C.leafDark);
    for (let y = -6; y < 102; y += 5) r(x - 54, y, 52, 3, C.slat), r(x - 54, y + 3, 52, 1, C.slatDark);
    r(x - 40, -6, 1, 108, C.slatDark);
    r(x - 17, -6, 1, 108, C.slatDark);
    r(x - 58, 104, 60, 4, '#b9b4a2');
  }
  g.rect(0, top + 112, mid - 22, 40, C.wallLow);

  // The clock
  g.oval(mid + 34, top + 12, 12, 12, C.frame).oval(mid + 34, top + 12, 10, 10, C.white);
  for (const [x, y] of [[34, 3], [34, 20], [25, 12], [42, 12]]) r(x, y, 1, 2, C.ink);
  r(34, 6, 1, 7, C.ink);
  r(34, 12, 6, 1, C.ink);
  r(33, 12, 3, 1, '#c4323b');

  // Door frame, then the next room: cabinets, boxes, plants and a shelf
  r(56, -top, 5, h, C.frame);
  r(61, -top, w, h, '#cfd4c8');
  for (let x = 66; mid + x < w; x += 78) {
    r(x, -6, 66, 50, C.frame);
    r(x + 2, -4, 62, 46, '#b9d4c0');
    for (let i = 0; i < 18; i += 1) r(x + 4 + ((i * 19) % 52), 18 + ((i * 7) % 20), 8, 4, i % 2 ? C.leaf : C.leafDark);
    for (let y = -4; y < 24; y += 5) r(x + 2, y, 62, 3, C.slat), r(x + 2, y + 3, 62, 1, C.slatDark);
    for (const cx of [x, x + 33]) {
      r(cx, 78, 32, 80, '#6d7380');
      r(cx + 1, 79, 30, 78, '#a3a9b4');
      for (const y of [84, 106, 128]) { r(cx + 4, y, 24, 17, '#8e95a2'); r(cx + 5, y + 1, 22, 15, '#b5bbc5'); r(cx + 12, y + 7, 8, 2, C.frame); }
    }
    r(x + 3, 62, 20, 16, '#8b5f36'); r(x + 4, 63, 18, 14, '#c8935a'); r(x + 11, 63, 4, 14, '#e0b27a');
    r(x + 30, 66, 8, 12, '#2f6fae'); r(x + 39, 64, 6, 14, '#c4323b'); r(x + 46, 67, 7, 11, '#3f8f5a');
    r(x + 56, 69, 7, 9, C.white);
  }
  return g;
}

/** Everything on the near side of him. */
function table(w, h, mid, top) {
  const g = createGrid(w, h);
  const y = top + DESK;
  g.rect(0, y, w, h, C.wood).rect(0, y, w, 1, C.ink).rect(0, y + 1, w, 2, C.woodHi);
  for (let i = 0; i < w / 3; i += 1) g.rect((i * 47) % w, y + 5 + ((i * 13) % Math.max(1, h - y - 5)), 9 + (i % 9), 1, i % 3 ? C.woodDark : '#68432d');
  // The lamp on the left
  const x = mid - 92;
  g.rect(x - 14, top + 138, 34, 12, C.ink).rect(x - 12, top + 139, 30, 2, '#4a4b57').rect(x, top + 62, 4, 78, C.ink).rect(x + 1, top + 62, 1, 78, '#4a4b57');
  g.poly([[x - 4, top + 46], [x + 12, top + 42], [x + 30, top + 60], [x + 30, top + 68], [x - 10, top + 68]], C.ink).poly([[x - 1, top + 48], [x + 10, top + 45], [x + 16, top + 52], [x - 5, top + 60]], '#3d3f4d').rect(x - 6, top + 68, 32, 2, '#f3dd8e');
  return g;
}

const B = { w: 160, h: 170, mid: 80 };
const at = (dx) => B.mid + dx;

/** Him, without his hands. mood: calm, worried or angry. mouth: 0 shut, 1 open, 2 shouting. */
export function boss({ mood = 'calm', mouth = 0, blink = false } = {}) {
  const g = createGrid(B.w, B.h);
  const row = (y, half, c, tall = 1) => g.rect(B.mid - half, y, half * 2, tall, c);
  const both = (x, y, w, tall, c) => g.rect(at(-x - w), y, w, tall, c).rect(at(x), y, w, tall, c);

  // Suit
  g.poly([[at(-12), 78], [at(12), 78], [at(34), 88], [at(54), 95], [at(63), 106], [at(70), 132], [at(73), 170], [at(-73), 170], [at(-70), 132], [at(-63), 106], [at(-54), 95], [at(-34), 88]],
    (x) => ((x - B.mid + 200) % 7 === 0 ? C.stripe : C.suit));
  g.poly([[at(-52), 118], [at(-50), 118], [at(-46), 170], [at(-49), 170]], C.suitDark).poly([[at(50), 118], [at(52), 118], [at(49), 170], [at(46), 170]], C.suitDark);
  // Neck, shirt, lapels, tie
  row(70, 11, C.shade, 16);
  row(70, 11, C.dark, 7);
  g.poly([[at(-13), 79], [at(13), 79], [at(2), 146], [at(-2), 146]], C.shirt);
  g.poly([[at(-14), 80], [at(-26), 87], [at(-24), 104], [at(-30), 108], [at(-3), 150], [at(-1), 144]], C.suitHi).poly([[at(14), 80], [at(26), 87], [at(24), 104], [at(30), 108], [at(3), 150], [at(1), 144]], C.suitHi);
  g.poly([[at(-12), 76], [at(-3), 88], [at(-10), 97], [at(-16), 81]], C.white).poly([[at(12), 76], [at(3), 88], [at(10), 97], [at(16), 81]], C.white);
  g.poly([[at(-12), 76], [at(-11), 76], [at(-2), 88], [at(-3), 89]], C.shirtDark).poly([[at(12), 76], [at(11), 76], [at(2), 88], [at(3), 89]], C.shirtDark);
  const check = (x, y) => ((x + y) % 6 < 2 && (x - y + 600) % 6 < 2 ? C.tieHi : C.tie);
  g.poly([[at(-4), 86], [at(4), 86], [at(3), 94], [at(-3), 94]], tone(C.tie, -0.2)).poly([[at(-3), 94], [at(3), 94], [at(7), 138], [at(0), 148], [at(-7), 138]], check);

  // Head: the same Michael as the opening cutscenes (filmChars.js), scaled up to this size
  if (SAME_FACE) {
    const src = face('michael', { mood: mood === 'worried' ? 'annoyed' : mood, eyes: blink ? 'closed' : 'open', mouth: [null, 'talk', 'shout'][mouth] });
    const k = 4 / 3;
    const ox = B.mid - PORTRAIT.mid * k;
    const oy = 76 - 53 * k;
    for (let y = 0; y < 77; y += 1) {
      const sy = Math.floor((y - oy) / k);
      if (sy < 0 || sy > 53) continue;
      for (let x = 0; x < B.w; x += 1) {
        const sx = Math.floor((x - ox) / k);
        const c = sx >= 0 && sx < src.w ? src.cells[sy * src.w + sx] : null;
        if (c) g.rect(x, y, 1, 1, c);
      }
    }
    return edged(g);
  }
  both(20, 43, 3, 13, C.shade);
  both(20, 46, 1, 7, C.dark);
  row(22, 20, C.skin, 36);
  [[58, 19], [61, 18], [64, 17], [67, 15], [70, 13], [72, 11], [74, 9], [75, 7]].forEach(([y, half]) => row(y, half, C.skin, 3));
  row(76, 8, C.shade);
  g.rect(at(17), 40, 3, 19, C.shade).rect(at(15), 60, 3, 5, C.shade).rect(at(-20), 52, 1, 6, C.shade);

  // Hair, combed to one side
  [[13, 9], [14, 13], [15, 16], [16, 18], [17, 19], [18, 20]].forEach(([y, half]) => row(y, half, C.hair));
  row(19, 21, C.hair, 8);
  both(18, 27, 3, 15, C.hair);
  g.rect(at(-18), 27, 13, 2, C.hair).rect(at(-18), 29, 8, 2, C.hair).rect(at(-18), 31, 4, 3, C.hair).rect(at(4), 27, 14, 1, C.hair).rect(at(12), 28, 6, 3, C.hair);
  g.rect(at(-12), 16, 16, 1, C.hairHi).rect(at(-15), 19, 24, 1, C.hairHi).rect(at(-10), 22, 22, 1, C.hairHi).rect(at(-6), 25, 12, 1, C.hairHi).rect(at(8), 17, 6, 1, C.hairHi);

  // Brows
  const angry = mood === 'angry';
  for (const s of [-1, 1]) {
    const brow = (i) => (angry ? [40, 41, 42, 43, 44][i] : mood === 'worried' ? [43, 42, 41, 40, 40][i] : [42, 41, 41, 41, 42][i]); // outside to inside
    for (let i = 0; i < 5; i += 1) {
      const x = 15 - i * 2.5;
      g.rect(at(s < 0 ? -Math.round(x) : Math.round(x) - 3), brow(i), 3, 3, C.hair);
    }
  }
  if (angry) g.rect(at(-2), 39, 1, 5, C.dark).rect(at(1), 39, 1, 5, C.dark);
  if (mood !== 'calm') row(33, 8, C.shade).rect(at(-6), 36, 12, 1, C.shade);

  // Eyes
  for (const x of [-14, 5]) {
    if (blink) g.rect(at(x), 49, 9, 1, C.dark).rect(at(x), 47, 9, 2, C.shade);
    else {
      g.rect(at(x), 47, 9, 4, C.white).rect(at(x + 3), 47, 4, 4, '#5d7a5a').rect(at(x + 4), 48, 2, 2, C.ink).rect(at(x + 4), 47, 1, 1, '#ffffff').rect(at(x), 46, 9, 1, C.ink);
      if (angry) g.rect(at(x), 47, 9, 1, C.dark);
    }
    g.rect(at(x + 1), 53, 7, 1, C.shade);
  }

  // Nose
  g.rect(at(2), 48, 1, 10, C.shade).rect(at(-4), 58, 8, 1, C.shade).rect(at(-4), 59, 2, 1, C.dark).rect(at(2), 59, 2, 1, C.dark).rect(at(-1), 55, 1, 3, '#f8dcc2');
  // Cheek lines and mouth
  both(10, 60, 1, 4, C.shade);
  if (mouth === 0) g.rect(at(-7), 66, 14, 1, C.dark).rect(at(-5), 67, 10, 1, '#bd7a68').rect(at(-4), 70, 8, 1, C.shade);
  if (mouth === 1) g.rect(at(-6), 64, 12, 5, '#5c2420').rect(at(-5), 64, 10, 1, C.white).rect(at(-5), 69, 10, 1, '#bd7a68');
  if (mouth === 2) g.rect(at(-8), 62, 16, 10, '#5c2420').rect(at(-7), 62, 14, 2, C.white).rect(at(-5), 68, 10, 3, '#b5504c').rect(at(-7), 72, 14, 1, '#bd7a68');
  return edged(g);
}

/** His arms. pose: folded (behind the mug), up (two fists in the air) or slam (fists on the table). */
export function arms(pose) {
  const g = createGrid(B.w, B.h);
  for (const s of [-1, 1]) {
    const p = (points) => points.map(([x, y]) => [at(x * s), y]);
    const sleeve = (x, y) => ((x + y) % 9 === 0 ? C.stripe : tone(C.suit, 0.06));
    const box = (x, y, w, h, c) => g.rect(s < 0 ? at(-x - w) : at(x), y, w, h, c);
    if (pose === 'folded') {
      g.poly(p([[70, 124], [56, 122], [20, 124], [18, 139], [58, 154], [72, 148]]), sleeve).poly(p([[22, 123], [17, 124], [15, 139], [20, 140]]), C.shirt);
      g.poly(p([[17, 124], [4, 119], [-3, 121], [-3, 138], [4, 140], [16, 139]]), C.skin);
      for (const y of [123, 127, 131]) box(s < 0 ? 0 : 1, y, 10, 1, C.shade);
    } else if (pose === 'up') {
      g.poly(p([[73, 150], [54, 152], [38, 112], [56, 106]]), sleeve).poly(p([[57, 106], [38, 112], [36, 107], [55, 101]]), C.shirt);
      box(35, 86, 20, 19, C.skin);
      for (const y of [90, 94, 98]) box(35, y, 12, 1, C.shade);
      box(47, 89, 1, 14, C.shade); box(49, 92, 6, 8, tone(C.skin, 0.15));
    } else {
      g.poly(p([[73, 122], [56, 118], [38, 136], [42, 152], [66, 154]]), sleeve).poly(p([[41, 133], [36, 137], [41, 153], [46, 152]]), C.shirt);
      box(20, 136, 20, 18, C.skin);
      for (const x of [24, 28, 32]) box(x, 144, 1, 10, C.shade);
      box(22, 138, 14, 2, tone(C.skin, 0.2)); box(20, 153, 20, 1, C.dark);
    }
  }
  return edged(g);
}

const LETTERS = { W: ['10001', '10001', '10101', '11011', '10001'], O: ['111', '101', '101', '101', '111'], R: ['110', '101', '110', '101', '101'], L: ['100', '100', '100', '100', '111'], D: ['110', '101', '101', '101', '110'], "'": ['1', '1', '0', '0', '0'], S: ['111', '100', '111', '001', '111'], B: ['110', '101', '110', '101', '110'], E: ['111', '100', '110', '100', '111'], T: ['111', '010', '010', '010', '010'] };

export function mug() {
  const g = createGrid(44, 40).oval(34, 20, 8, 10, C.white).oval(34, 20, 4, 6, null).rect(2, 2, 32, 36, C.white).rect(2, 2, 32, 2, '#d8d3c4').rect(4, 3, 28, 1, '#4b2f20').rect(30, 4, 4, 34, '#ddd8ca').rect(3, 38, 30, 1, '#c9c3b2');
  ["WORLD'S", 'BEST', 'BOSS'].forEach((word, line) => {
    const glyphs = [...word].map((c) => LETTERS[c]);
    let x = 18 - Math.floor((glyphs.reduce((n, l) => n + l[0].length + 1, -1)) / 2);
    for (const l of glyphs) {
      l.forEach((bits, y) => [...bits].forEach((b, i) => b === '1' && g.rect(x + i, 10 + line * 8 + y, 1, 1, C.ink)));
      x += l[0].length + 1;
    }
  });
  return edged(g);
}

/** The ball of coloured sticks. */
export function toy() {
  const g = createGrid(48, 40);
  for (let i = 0; i < 64; i += 1) {
    const a = i * 2.4;
    const far = 5 + ((i * 7) % 15);
    const x = Math.round(24 + Math.cos(a) * far);
    const y = Math.round(20 + Math.sin(a) * far * 0.72);
    const tilt = i % 4;
    for (let n = 0; n < 7; n += 1) g.rect(x + (tilt === 1 ? 0 : n - 3), y + (tilt === 0 ? 0 : tilt === 1 ? n - 3 : tilt === 2 ? n - 3 : 3 - n), 2, 2, n === 0 || n === 6 ? tone(RAINBOW[i % 7], 0.35) : RAINBOW[i % 7]);
  }
  return edged(g);
}

/** Lines that fly off the table at the bang. */
function burst() {
  const g = createGrid(150, 60);
  for (let i = 0; i < 13; i += 1) {
    const a = Math.PI + (i * Math.PI) / 12;
    const from = 46 + (i % 2) * 8;
    for (let n = 0; n < 14; n += 1) g.rect(Math.round(75 + Math.cos(a) * (from + n)), Math.round(56 + Math.sin(a) * (from + n) * 0.6), 2, 2, i % 2 ? '#ffffff' : '#f5c832');
  }
  return edged(g);
}

const made = new Map();
const sprite = (key, draw) => {
  if (!made.has(key)) made.set(key, toCanvas(draw()));
  return made.get(key);
};

const WALK = 18; // ticks to come in and sit down
const SHAKE = [[0, 4], [-3, -3], [3, 2], [-2, -2], [2, 1], [-1, 0], [0, 1]];

/**
 * One moment of the cutscene on w by h dots.
 * act: { pose: 'enter'|'folded'|'up'|'slam', mood, talk } where talk is how many ticks he speaks.
 */
export function createBossRoom(w, h, { pose, mood = 'calm', talk = 0 }) {
  const mid = Math.floor(w / 2);
  const top = Math.max(TOP, Math.min(Math.floor((h - SHOT.h) / 2) + 3, 60));
  const back = sprite(`room-${w}-${h}`, () => room(w, h, mid, top));
  const front = sprite(`table-${w}-${h}`, () => table(w, h, mid, top));
  return {
    draw(ctx, tick) {
      const slam = pose === 'slam';
      const [sx, sy] = slam ? SHAKE[tick] ?? [0, 0] : [0, 0];
      const hop = slam ? [8, 6, 3, 0, 2, 0][tick] ?? 0 : 0;
      const left = pose === 'enter' ? Math.max(0, 1 - tick / WALK) : 0;
      const x = mid - B.mid + sx + Math.round(left * (w - mid + B.mid));
      const y = top + sy + (pose === 'enter' && left > 0 ? -10 + (tick % 4 < 2 ? 0 : 2) : 0) + (slam ? 3 : 0);
      const speaking = tick < talk;
      const mouth = slam ? (tick < 12 ? 2 : 0) : speaking && tick % 4 < 2 ? (mood === 'angry' ? 2 : 1) : 0;
      const blink = !slam && tick % 38 > 35;
      ctx.drawImage(back, 0, 0);
      ctx.drawImage(back, sx, sy);
      ctx.drawImage(sprite(`boss-${mood}-${mouth}-${blink}`, () => boss({ mood, mouth, blink })), x, y);
      ctx.drawImage(front, 0, 0);
      ctx.drawImage(front, sx, sy);
      if (pose !== 'enter') ctx.drawImage(sprite(`arms-${pose}`, () => arms(pose)), x, y - (pose === 'up' && tick % 6 < 3 ? 1 : 0) - (slam ? 3 : 0));
      ctx.drawImage(sprite('toy', toy), mid - 66 + sx, top + 126 + sy - hop);
      ctx.drawImage(sprite('mug', mug), mid - 17 + sx, top + 130 + sy - Math.round(hop / 2));
      if (slam && tick < 7) ctx.drawImage(sprite('burst', burst), mid - 75, top + 92);
    },
  };
}

/** Where the pointing arm joins him: add this to where the boss is drawn. */
export const POINT_AT = { x: B.mid + 46, y: 72 };

/** His arm thrown out to the right, one finger pointing, for the moment he names the culprit. */
export function pointArm() {
  const g = createGrid(156, 64);
  const sleeve = (x, y) => ((x + y) % 9 === 0 ? C.stripe : tone(C.suit, 0.06));
  // Sleeve from the shoulder up to the wrist, a little upward
  g.poly([[0, 30], [14, 22], [100, 10], [102, 32], [18, 58], [2, 56]], sleeve);
  g.poly([[18, 58], [102, 32], [102, 35], [20, 61]], C.suitDark);
  g.poly([[14, 22], [100, 10], [100, 13], [16, 25]], C.suitHi);
  // Shirt cuff
  g.poly([[100, 10], [108, 9], [109, 32], [102, 33]], C.shirt).rect(106, 10, 2, 22, C.shirtDark);
  // Fist, the thumb on top, and the pointing finger
  g.rect(108, 10, 20, 22, C.skin).rect(108, 29, 20, 3, C.shade);
  for (const y of [18, 22, 26]) g.rect(118, y, 10, 1, C.shade);
  g.rect(110, 7, 16, 5, C.skin).rect(110, 11, 14, 1, C.shade);
  g.rect(128, 11, 24, 6, C.skin).rect(128, 16, 24, 1, C.shade).rect(149, 12, 3, 3, '#f8dcc2').rect(136, 11, 1, 5, C.shade);
  return edged(g);
}
