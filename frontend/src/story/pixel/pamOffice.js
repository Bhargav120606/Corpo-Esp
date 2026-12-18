// The reception area of the Scranton branch, for Pam's cutscene. Drawn in code, like the other pixel scenes.
// Built from how the set looks in the series: beige walls, a drop ceiling with light panels, blue-grey carpet, Michael's glass office
// with blinds, open desks with no partitions (angled toward each other), windows, a big Dunder Mifflin sign, filing cabinets,
// a water cooler, and Pam's round reception desk at the front (the foreground piece, counter()).
import { createGrid } from './grid.js';

export const SCENE = { w: 384, h: 216 };
const FLOOR = 128;

const C = {
  wall: '#ddd5bf', wallShade: '#cdc4aa', trim: '#a39a82', ceil: '#e9e6dc', ceilGrid: '#c4c0af', light: '#fffbe0', lightDim: '#e8e2bd',
  carpet: '#5d6d86', carpetDark: '#55647d', carpetLight: '#6c7d97', frame: '#2c2a30',
  glass: '#c3dadb', glassDark: '#9dbcc0', blind: '#d8d3c0', blindDark: '#8f8a78', sky: '#a9c8e0', skyLow: '#d6e4ea',
  wood: '#7a5638', woodHi: '#9b7351', woodDark: '#4f3624', top: '#c9ae86', topHi: '#dcc49c',
  screen: '#6fb3d6', screenDark: '#2f5f80', black: '#262a36', grey: '#8d909b', greyDark: '#5d606c', cream: '#f7f4ea',
  blue: '#1e4f9c', blueDark: '#163a73', white: '#ffffff', red: '#c4323b', green: '#3f8f5a', greenDark: '#2f6f44', yellow: '#f2c230', pink: '#e58aa4', pot: '#b5643a',
};

// A 3 by 5 letter set for signs.
const GLYPH = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', W: '101101111111101', Y: '101101010010010',
};
/** Draws text with the 3 by 5 letters. scale 1 is 4 dots per letter. */
function sign(g, text, x, y, colour, scale = 1) {
  x = Math.round(x);
  [...text].forEach((ch, i) => {
    const bits = GLYPH[ch];
    if (!bits) return;
    for (let j = 0; j < 15; j += 1) if (bits[j] === '1') g.rect(x + (i * 4 + (j % 3)) * scale, y + Math.floor(j / 3) * scale, scale, scale, colour);
  });
}
const textWidth = (text, scale = 1) => (text.length * 4 - 1) * scale;

function monitor(g, x, y, on = true) {
  g.rect(x + 8, y + 15, 4, 3, C.greyDark).rect(x + 4, y + 18, 12, 2, C.grey);
  g.box(x, y, 20, 15, on ? C.screen : C.black, C.black);
  if (on) g.rect(x + 2, y + 2, 9, 1, C.cream).rect(x + 2, y + 4, 14, 1, C.screenDark).rect(x + 2, y + 6, 11, 1, C.screenDark).rect(x + 2, y + 8, 14, 1, C.screenDark);
}

function window(g, x, y, w, h) {
  g.rect(x - 2, y - 2, w + 4, h + 4, C.frame).rect(x, y, w, h, C.sky).rect(x, y + h - 14, w, 14, C.skyLow);
  g.rect(x + 3, y + h - 24, 8, 10, '#7f9a86').rect(x + 14, y + h - 20, 10, 6, '#8aa890'); // trees and a roof outside
  for (let j = y; j < y + h - 6; j += 4) { g.rect(x, j, w, 2, C.blind); g.rect(x, j + 2, w, 1, C.blindDark); } // blinds, tilted down like on the set
  g.rect(x + w / 2 - 1, y, 2, h, C.frame);
  g.rect(x - 3, y + h + 2, w + 6, 3, C.trim);
}

function deskFront(g, x, y, w, face) {
  g.rect(x, y + 4, w, 3, C.top).rect(x, y + 4, w, 1, C.topHi).rect(x, y + 7, w, 17, C.wood).rect(x, y + 7, w, 1, C.woodDark);
  g.rect(x + 3, y + 10, w / 2 - 6, 12, C.woodDark).rect(x + w / 2 + 3, y + 10, w / 2 - 6, 12, C.woodDark);
  g.rect(x + w / 2 - 3, y + 15, 6, 2, C.yellow);
  g.rect(x - 1, y + 24, w + 2, 4, '#44546c'); // shadow on the carpet
  if (face === 'left') g.rect(x + 3, y + 1, 12, 3, C.cream); // papers
}

const CABINET = (g, x, y) => {
  g.box(x, y, 17, 40, C.grey, C.black);
  for (const j of [3, 15, 27]) g.rect(x + 2, y + j, 13, 10, '#a9acb7').rect(x + 6, y + j + 4, 5, 2, C.black);
};

/** Everything behind the people: ceiling, walls, Michael's office, bullpen and the reception wall. */
export function createReception() {
  const g = createGrid(SCENE.w, SCENE.h);
  // Ceiling with tiles and light panels
  g.rect(0, 0, SCENE.w, 14, C.ceil);
  for (let x = 0; x < SCENE.w; x += 32) g.rect(x, 0, 1, 14, C.ceilGrid);
  g.rect(0, 13, SCENE.w, 1, C.ceilGrid);
  for (const x of [34, 128, 224, 318]) g.rect(x, 3, 28, 7, C.light).rect(x, 3, 28, 1, C.white).rect(x, 9, 28, 1, C.lightDim);
  // Walls and floor
  g.rect(0, 14, SCENE.w, FLOOR - 14, C.wall).rect(0, 14, SCENE.w, 2, C.wallShade).rect(0, FLOOR - 6, SCENE.w, 6, C.trim).rect(0, FLOOR - 6, SCENE.w, 1, C.wallShade);
  g.rect(0, FLOOR, SCENE.w, SCENE.h - FLOOR, C.carpet);
  for (let y = FLOOR; y < SCENE.h; y += 12) for (let x = ((y - FLOOR) / 12) % 2 ? 0 : 12; x < SCENE.w; x += 24) g.rect(x, y, 12, 12, C.carpetDark);
  for (let y = FLOOR + 3; y < SCENE.h; y += 12) for (let x = 0; x < SCENE.w; x += 24) g.rect(x + 3, y, 3, 1, C.carpetLight);
  g.rect(0, FLOOR, SCENE.w, 2, '#47566c');

  // ---- Left: Michael's glass office ----
  g.rect(32, 18, 78, 9, C.frame).rect(33, 19, 76, 7, C.cream);
  sign(g, 'REGIONAL MANAGER', 33 + (76 - textWidth('REGIONAL MANAGER')) / 2, 20, C.blueDark);
  g.rect(6, 30, 122, 94, C.frame).rect(9, 33, 116, 88, C.glass);
  for (let y = 33; y < 82; y += 4) { g.rect(9, y, 116, 2, C.blind).rect(9, y + 2, 116, 1, C.blindDark); } // the blinds, open at the bottom
  g.rect(9, 82, 116, 39, C.glassDark);
  g.rect(14, 86, 24, 28, C.greyDark).rect(16, 88, 20, 11, '#7a7d89').rect(16, 101, 20, 11, '#7a7d89').rect(23, 93, 6, 1, C.black).rect(23, 106, 6, 1, C.black); // his cabinet
  g.rect(48, 96, 56, 4, C.top).rect(48, 100, 56, 20, C.wood).rect(52, 92, 14, 4, C.black).rect(54, 84, 10, 8, C.screen); // his desk and monitor
  g.rect(86, 91, 5, 5, C.cream).rect(91, 92, 1, 3, C.cream); // the World's Best Boss mug
  g.rect(68, 22 + 62, 1, 1, C.wall);
  g.rect(60, 33, 2, 88, C.frame); // glass door frame and a handle
  g.rect(64, 66, 2, 9, C.grey);
  g.rect(9, 120, 116, 4, '#47566c');

  // ---- Centre: windows and the open desks ----
  window(g, 144, 34, 40, 46);
  window(g, 198, 34, 40, 46);
  g.oval(191, 24, 6, 6, C.frame).oval(191, 24, 5, 5, C.cream).rect(191, 20, 1, 4, C.black).rect(191, 24, 3, 1, C.black); // the clock
  // Dwight's desk and Jim's desk, angled toward each other
  deskFront(g, 142, 100, 52, 'left');
  deskFront(g, 202, 100, 52, 'right');
  monitor(g, 152, 80);
  monitor(g, 214, 80);
  g.rect(176, 94, 6, 6, C.yellow).rect(177, 91, 4, 3, C.yellow).rect(178, 89, 2, 2, '#edc4a0'); // a bobblehead
  g.rect(236, 95, 10, 5, C.cream).rect(238, 93, 6, 2, C.pink); // Jim's tea and a note
  g.box(152, 108, 12, 8, '#3c4558', C.black); // chairs, just their backs
  g.box(222, 108, 12, 8, '#3c4558', C.black);

  // ---- Right: the reception wall ----
  g.rect(266, 28, 112, 44, C.frame).rect(268, 30, 108, 40, C.blue).rect(268, 30, 108, 2, '#3a73c4');
  sign(g, 'DUNDER', 268 + (108 - textWidth('DUNDER', 3)) / 2, 33, C.white, 3);
  sign(g, 'MIFFLIN', 268 + (108 - textWidth('MIFFLIN', 2)) / 2 + 1, 50, C.white, 2);
  sign(g, 'PAPER COMPANY', 268 + (108 - textWidth('PAPER COMPANY')) / 2, 63, '#bcd2f2');
  // A teamwork poster and a calendar
  g.rect(274, 78, 28, 26, C.frame).rect(276, 80, 24, 18, '#2b3a66').rect(276, 90, 24, 8, '#5a7bb5').rect(283, 83, 10, 9, C.yellow).rect(276, 99, 24, 3, C.cream);
  g.rect(308, 80, 16, 20, C.cream).rect(308, 80, 16, 4, C.red).rect(311, 87, 10, 1, C.greyDark).rect(311, 91, 10, 1, C.greyDark).rect(311, 95, 7, 1, C.greyDark);
  // Cabinets, cooler and plants
  CABINET(g, 340, 84);
  CABINET(g, 359, 84);
  g.box(324, 74, 11, 16, C.sky, C.black).rect(326, 76, 3, 10, C.white).box(322, 90, 15, 34, C.cream, C.black).rect(326, 100, 3, 3, C.red).rect(332, 100, 3, 3, C.blue);
  g.box(255, 100, 12, 24, C.pot, C.black);
  g.oval(261, 88, 8, 11, C.greenDark).oval(258, 86, 5, 7, C.green).oval(264, 85, 5, 8, C.green);
  // An exit sign over a door on the far left wall edge
  g.rect(128, 18, 8, 5, C.green).rect(129, 19, 6, 3, C.cream);
  return g;
}

/** Pam's round reception desk, for the front. The top edge is at the top of the picture, so the things on it stand above it. */
export const COUNTER = { w: 240, h: 66 };
export function createCounter() {
  const g = createGrid(COUNTER.w, COUNTER.h);
  const t = 22; // where the desktop starts
  g.rect(8, t + 2, 232, 6, C.top).rect(10, t, 230, 3, C.top).rect(12, t, 228, 1, C.topHi).rect(6, t + 5, 4, 3, C.top);
  g.rect(14, t + 8, 226, 36, C.wood).rect(10, t + 12, 4, 28, C.wood).rect(14, t + 8, 226, 1, C.woodDark);
  for (let x = 26; x < 240; x += 34) g.rect(x, t + 11, 28, 26, C.woodDark).rect(x + 1, t + 12, 26, 1, '#6b4a31');
  g.rect(14, t + 44, 226, 2, C.woodDark);
  // On the desk: a monitor from behind, the phone, a candy jar, flowers, a mug, a nameplate
  g.rect(180, 2, 34, 19, C.black).rect(182, 4, 30, 14, '#3a4254').rect(194, 19, 6, 3, C.greyDark);
  g.rect(112, 14, 26, 8, C.black).rect(110, 10, 8, 4, C.black).rect(114, 16, 8, 2, C.grey); // phone and handset
  g.rect(86, 6, 14, 16, '#cfe6ea').rect(88, 3, 10, 3, C.grey).rect(88, 12, 10, 9, C.yellow).rect(90, 14, 2, 2, C.red).rect(94, 16, 2, 2, C.green);
  g.rect(56, 14, 8, 8, C.pot).rect(58, 6, 1, 8, C.greenDark).rect(61, 8, 1, 6, C.greenDark).rect(56, 3, 5, 4, C.pink).rect(60, 5, 4, 4, C.yellow);
  g.rect(36, 12, 8, 10, C.cream).rect(44, 14, 2, 5, C.cream).rect(37, 15, 6, 2, C.blue);
  g.rect(144, 15, 28, 7, C.frame).rect(145, 16, 26, 5, C.cream);
  sign(g, 'PAM', 145 + (26 - textWidth('PAM')) / 2, 17, C.blueDark);
  g.rect(150, 22, 16, 1, '#bdb598'); // shadow under the nameplate
  return g;
}

// Things that move. Drawn on top of the still picture every half second: tick counts up.
export function animate(ctx, tick) {
  const flicker = tick % 23 === 7 || tick % 23 === 8;
  for (const x of [34, 128, 224, 318]) {
    ctx.fillStyle = flicker && x === 224 ? '#cfc9a6' : C.light;
    ctx.fillRect(x, 4, 28, 5);
  }
  for (const [x, y] of [[152, 80], [214, 80]]) {
    ctx.fillStyle = tick % 6 < 3 ? C.screen : '#5ea4c9';
    ctx.fillRect(x + 1, y + 1, 18, 13);
    ctx.fillStyle = C.cream;
    ctx.fillRect(x + 2, y + 2, 9, 1);
    ctx.fillStyle = C.screenDark;
    for (let j = 0; j < 3; j += 1) ctx.fillRect(x + 2, y + 4 + j * 2, 8 + ((tick + j) % 4) * 2, 1);
  }
  ctx.fillStyle = C.red; // the second hand
  const hand = [[0, -4], [3, -3], [4, 0], [3, 3], [0, 4], [-3, 3], [-4, 0], [-3, -3]][tick % 8];
  ctx.fillRect(191 + hand[0] / 2, 24 + hand[1] / 2, 1, 1);
}

/** The blinking light on Pam's phone. Drawn on the counter picture. */
export function animateCounter(ctx, tick) {
  ctx.fillStyle = tick % 4 < 2 ? C.red : C.black;
  ctx.fillRect(130, 15, 2, 2);
}
