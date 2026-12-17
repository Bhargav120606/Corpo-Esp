// Small things that move in the replay, and furniture shared by both rooms.
import { createGrid } from './grid.js';
import { P } from './palette.js';

export const paper = () => createGrid(10, 12).box(0, 0, 10, 12, P.cream, P.ink)
  .rect(2, 3, 6, 1, P.slate).rect(2, 5, 6, 1, P.slate).rect(2, 7, 4, 1, P.slate);

export const envelope = () => createGrid(14, 10).box(0, 0, 14, 10, P.cream, P.ink)
  .rect(2, 2, 2, 1, P.red).rect(4, 3, 2, 1, P.red).rect(6, 4, 2, 1, P.red).rect(8, 3, 2, 1, P.red).rect(10, 2, 2, 1, P.red);

export const badEnvelope = () => createGrid(14, 10).box(0, 0, 14, 10, P.red, P.ink)
  .rect(6, 2, 2, 4, P.cream).rect(6, 7, 2, 1, P.cream);

export const usbStick = (risky) => createGrid(16, 8).box(0, 0, 11, 8, risky ? P.red : P.green, P.ink)
  .box(10, 1, 6, 6, P.slate, P.ink).rect(2, 3, 4, 1, P.cream);

export const packet = () => createGrid(4, 4).rect(0, 0, 4, 4, P.ink).rect(1, 1, 2, 2, P.yellow);

export const cloud = () => createGrid(34, 16)
  .rect(8, 0, 12, 4, P.cream).rect(4, 4, 26, 5, P.cream).rect(0, 8, 34, 7, P.cream).rect(2, 15, 30, 1, P.slate);

export const cabinet = (w = 28, h = 48) => {
  const g = createGrid(w, h).box(0, 0, w, h, P.slate, P.ink);
  const drawer = Math.floor((h - 4) / 3);
  for (let i = 0; i < 3; i += 1) {
    g.box(3, 3 + i * drawer, w - 6, drawer - 2, P.sky, P.ink).rect(w / 2 - 4, 6 + i * drawer, 8, 2, P.ink);
  }
  return g;
};

export const monitor = (w = 30, h = 26) => createGrid(w, h)
  .box(0, 0, w, h - 5, P.navy, P.ink).rect(3, 3, w - 6, h - 11, P.blue)
  .rect(5, 5, 12, 1, P.cream).rect(5, 8, 16, 1, P.sky).rect(5, 11, 9, 1, P.sky)
  .rect(w / 2 - 3, h - 5, 6, 3, P.ink).rect(w / 2 - 7, h - 2, 14, 2, P.ink);

export const desk = (w = 72, h = 28) => createGrid(w, h)
  .box(0, 0, w, 9, P.wood, P.ink).box(2, 8, 18, h - 8, P.umber, P.ink).box(w - 20, 8, 18, h - 8, P.umber, P.ink)
  .rect(7, 14, 8, 2, P.yellow).rect(w - 15, 14, 8, 2, P.yellow);

export const printer = () => createGrid(32, 36)
  .box(6, 0, 20, 7, P.cream, P.ink).box(0, 6, 32, 14, P.slate, P.ink).rect(5, 12, 22, 3, P.ink).rect(25, 8, 3, 2, P.green)
  .box(3, 19, 26, 17, P.umber, P.ink).rect(13, 25, 6, 2, P.yellow);

export const door = () => createGrid(32, 48).box(0, 0, 32, 48, P.umber, P.ink)
  .box(4, 4, 24, 16, P.sky, P.ink).box(4, 24, 24, 20, P.wood, P.ink).rect(25, 26, 3, 3, P.yellow);

export const plant = () => createGrid(20, 32).box(4, 20, 12, 12, P.wood, P.ink)
  .rect(8, 8, 4, 12, P.green).rect(2, 4, 5, 10, P.green).rect(13, 2, 5, 12, P.green).rect(6, 0, 8, 8, P.green).rect(8, 3, 1, 14, P.ink);

const SKIES = { day: P.sky, dusk: P.wood, night: P.ink };
export const timeOfDay = (hour) => (hour >= 7 && hour < 18 ? 'day' : hour >= 6 && hour < 20 ? 'dusk' : 'night');

export const windowView = (w, h, time) => {
  const g = createGrid(w, h).box(0, 0, w, h, P.umber, P.ink).rect(3, 3, w - 6, h - 6, SKIES[time]);
  if (time === 'night') for (let i = 0; i < 9; i += 1) g.rect(6 + ((i * 37) % (w - 12)), 5 + ((i * 11) % (h - 24)), 1, 1, P.cream);
  for (let x = 3, i = 0; x < w - 3; i += 1) { // skyline
    const bw = Math.min(9 + ((i * 5) % 7), w - 3 - x);
    const bh = 6 + ((i * 7) % 10);
    g.rect(x, h - 3 - bh, bw, bh, P.navy);
    for (let wy = h - bh; wy < h - 5; wy += 3) if (bw > 7) g.rect(x + 2 + ((wy * 3) % 4), wy, 1, 1, time === 'day' ? P.slate : P.yellow);
    x += bw;
  }
  return g;
};

/** Wall, skirting board and a floor of planks. */
export const room = (w, h, wallH) => {
  const g = createGrid(w, h).rect(0, 0, w, wallH, P.cream).rect(0, wallH - 4, w, 3, P.umber).rect(0, wallH - 1, w, 1, P.ink);
  g.rect(0, wallH, w, h - wallH, P.tan);
  for (let y = wallH + 11, row = 0; y < h; y += 12, row += 1) {
    g.rect(0, y, w, 1, P.wood);
    for (let x = (row % 2) * 32 + 14; x < w; x += 64) g.rect(x, y - 11, 1, 11, P.wood);
  }
  return g;
};

export const waterCooler = () => createGrid(14, 34).box(2, 0, 10, 12, P.sky, P.ink).rect(4, 3, 2, 6, P.cream)
  .box(0, 11, 14, 23, P.cream, P.ink).rect(3, 15, 3, 3, P.blue).rect(8, 15, 3, 3, P.red).rect(3, 21, 8, 2, P.slate);

export const copier = () => createGrid(24, 34).box(0, 0, 24, 6, P.slate, P.ink).box(0, 5, 24, 29, P.cream, P.ink)
  .rect(3, 9, 11, 3, P.ink).rect(17, 9, 3, 2, P.green).box(3, 17, 18, 6, P.slate, P.ink).box(3, 24, 18, 6, P.slate, P.ink);

/** The break room table, with two mugs and a box of something sweet. */
export const breakTable = () => createGrid(60, 26).box(0, 6, 60, 10, P.wood, P.ink).rect(5, 16, 4, 10, P.umber).rect(51, 16, 4, 10, P.umber)
  .box(8, 1, 6, 7, P.red, P.ink).box(45, 1, 6, 7, P.blue, P.ink).box(21, 3, 17, 6, P.yellow, P.ink).rect(24, 5, 3, 2, P.umber).rect(31, 5, 3, 2, P.red);
