// The office seen from above: walls, desks full of work, and everything that stands around. Drawn in code.
import { createGrid } from './grid.js';
import { P } from './palette.js';
import { tone } from './portrait.js';

export const ROOM = { w: 464, h: 270 };
export const WALL = 60; // height of the back wall
export const FRONT = 252; // top of the wall at the bottom of the picture

const C = {
  wall: '#e9d9bd', wallShade: '#d3bf9d', frame: '#24222b', carpet: '#4b4953', speck: '#55535e', dark: '#43414a',
  wood: '#d8954e', woodLight: '#ebb06a', woodDark: '#8f5729', edge: '#5c3519', steel: '#9aa0ab', steelDark: '#6d7380', white: '#fbf8ee', paper: '#e7e1cf',
  black: '#201f27', blue: '#3a6fc4', glow: '#8fd0ff', green: '#3f8f5a', plant: '#4a8f3c',
};

/** A window with blinds. Daylight is blue, inner windows are grey. */
function blinds(g, x, y, w, h, light = '#58b4e6') {
  g.rect(x, y, w, h, C.frame).rect(x + 2, y + 2, w - 4, h - 4, light);
  for (let i = y + 2; i < y + h - 3; i += 4) g.rect(x + 2, i, w - 4, 2, '#eef6fa').rect(x + 2, i + 2, w - 4, 1, tone(light, -0.25));
  g.rect(x + Math.floor(w / 3), y + 2, 1, h - 4, '#cfd8dc').rect(x + Math.floor((w * 2) / 3), y + 2, 1, h - 4, '#cfd8dc');
}

/** Walls, carpet, windows and everything flat. */
export function room() {
  const g = createGrid(ROOM.w, ROOM.h).rect(0, 0, ROOM.w, ROOM.h, C.carpet);
  for (let i = 0; i < 1500; i += 1) g.rect((i * 97) % ROOM.w, WALL + ((i * 61 + Math.floor(i / 7) * 13) % (ROOM.h - WALL)), 1, 1, i % 2 ? C.speck : C.dark);

  // Back wall
  g.rect(0, 0, ROOM.w, WALL, C.wall).rect(0, 0, ROOM.w, 4, C.frame).rect(0, WALL - 5, ROOM.w, 4, C.wallShade).rect(0, WALL - 1, ROOM.w, 1, C.frame).rect(0, WALL, ROOM.w, 3, C.dark);
  blinds(g, 8, 10, 42, 36);
  blinds(g, 190, 10, 44, 38);
  blinds(g, 414, 10, 44, 34);
  for (const y of [10, 26]) g.box(57, y, 14, 12, C.white, C.edge).rect(60, y + 4, 8, 1, C.steel).rect(60, y + 7, 6, 1, C.steel); // certificates

  // A colourful map
  g.box(290, 7, 42, 44, '#f2d95c', C.frame);
  g.poly([[291, 8], [306, 8], [302, 20], [291, 24]], '#8fc7e8').poly([[306, 8], [331, 8], [331, 22], [318, 26], [302, 20]], '#f5e98a').poly([[291, 24], [302, 20], [318, 26], [312, 40], [291, 38]], '#f0a9b8').poly([[318, 26], [331, 22], [331, 50], [308, 50], [312, 40]], '#9fd39a');
  g.poly([[291, 38], [312, 40], [308, 50], [291, 50]], '#f2c25a').poly([[300, 9], [302, 9], [313, 30], [310, 50], [308, 50], [311, 30]], '#3a6fc4').rect(305, 24, 3, 3, P.red).rect(322, 34, 2, 2, P.red);

  // Michael's office on the left: glass walls with blinds
  g.rect(101, WALL - 1, 7, 54, C.frame).rect(103, WALL + 2, 3, 48, '#6d8ea6').rect(103, WALL + 2, 1, 48, '#a9c6d8');
  g.rect(0, 147, 108, 25, C.frame).rect(0, 151, 108, 20, C.wall).rect(0, 170, 108, 2, C.frame);
  blinds(g, 4, 153, 46, 15, '#8a8d94');
  blinds(g, 54, 153, 46, 15, '#8a8d94');

  // The wall at the front, seen from above
  g.rect(0, FRONT, ROOM.w, ROOM.h - FRONT, C.wall).rect(0, FRONT, ROOM.w, 4, C.frame);
  for (const x of [10, 62, 398]) blinds(g, x, FRONT + 5, 48, 12, '#8a8d94');
  g.rect(118, FRONT + 4, 26, 14, C.frame).rect(120, FRONT + 6, 22, 12, C.wood).rect(342, FRONT + 4, 26, 14, C.frame).rect(344, FRONT + 6, 22, 12, C.wood).rect(138, FRONT + 12, 2, 2, P.yellow).rect(346, FRONT + 12, 2, 2, P.yellow);

  // Spilled chili
  g.oval(272, 209, 17, 6, '#7a2f14').oval(268, 208, 11, 4, '#a84a1c').oval(289, 213, 5, 2, '#7a2f14').oval(254, 214, 4, 2, '#7a2f14');
  for (const [x, y] of [[262, 207], [269, 210], [275, 206], [281, 210], [265, 212], [290, 213]]) g.rect(x, y, 2, 1, '#d98a3a');
  return g;
}

/** Corkboard with photos, notes and red string. */
export function corkBoard() {
  const g = createGrid(64, 42).box(0, 0, 64, 42, '#7a4b28', C.frame).rect(3, 3, 58, 36, '#c88c5b');
  for (let i = 0; i < 34; i += 1) g.rect(13 + i, 11 + Math.round(i / 4), 1, 1, P.red).rect(48 - i, 18 + Math.round(i / 3), 1, 1, P.red);
  for (const [x, y, shirt] of [[6, 6, P.blue], [44, 8, P.green]]) g.box(x, y, 13, 14, C.white, C.frame).rect(x + 4, y + 3, 5, 5, P.tan).rect(x + 4, y + 2, 5, 2, P.umber).rect(x + 3, y + 8, 7, 4, shirt);
  return g.box(22, 23, 19, 12, P.yellow, C.frame).rect(25, 27, 12, 1, C.frame).rect(25, 30, 9, 1, C.frame).box(8, 25, 10, 10, P.sky, C.frame).box(47, 26, 10, 9, C.white, C.frame).rect(11, 5, 3, 3, P.red).rect(49, 7, 3, 3, P.red).rect(30, 22, 3, 3, P.red);
}

export const door = () => createGrid(34, 50).box(0, 0, 34, 50, C.frame, C.frame).rect(3, 3, 28, 47, '#b06a2c').rect(5, 5, 24, 45, '#c47a36').box(9, 10, 16, 13, C.white, C.edge).rect(12, 13, 10, 1, C.steel).rect(12, 16, 8, 1, C.steel).rect(25, 28, 3, 4, P.yellow);

/** Three grey cabinets with boxes on top. */
export function cabinets() {
  const g = createGrid(74, 62);
  for (const x of [0, 25, 50]) {
    g.box(x, 18, 24, 44, C.steel, C.frame).rect(x + 1, 19, 22, 2, '#c3c8d0');
    for (const y of [24, 36, 48]) g.box(x + 3, y, 18, 10, '#b1b6c0', C.steelDark).rect(x + 9, y + 4, 6, 2, C.frame);
  }
  g.box(2, 7, 17, 11, '#c8935a', C.edge).rect(9, 8, 3, 9, '#e0b27a').box(21, 4, 14, 14, C.white, C.frame).rect(25, 8, 6, 6, P.red).box(37, 8, 16, 10, '#c8935a', C.edge).rect(44, 9, 3, 8, '#e0b27a').box(55, 2, 16, 16, C.green, C.frame).rect(58, 6, 10, 2, C.white).rect(58, 10, 7, 2, C.white);
  return g;
}

/** An office chair. From the front it stands behind a person, from the back it hides half of them. */
export const chair = () => createGrid(20, 20).rect(3, 0, 14, 12, C.frame).rect(4, 1, 12, 10, '#5b6068').rect(5, 2, 10, 3, '#777d87').rect(0, 5, 3, 7, C.frame).rect(17, 5, 3, 7, C.frame).rect(9, 12, 2, 4, C.frame).rect(4, 16, 12, 2, C.frame).rect(3, 18, 3, 2, C.frame).rect(14, 18, 3, 2, C.frame);

export const DESK = { w: 76, h: 38, seats: [19, 57] };

/** Two tables back to back for four people. look changes the things that lie on it. */
export function desk(look = 0) {
  const g = createGrid(DESK.w, DESK.h).box(0, 0, 76, 38, C.wood, C.edge).rect(1, 1, 74, 1, C.woodLight).rect(1, 29, 74, 1, C.edge).rect(1, 30, 74, 7, C.woodDark);
  for (let x = 4; x < 74; x += 12) g.rect(x, 31, 1, 6, '#7a4721');
  g.rect(37, 1, 2, 29, C.edge).rect(1, 13, 74, 1, '#b97a3a');
  for (const [i, x] of DESK.seats.entries()) {
    // For the person at the back: the screen stands beside them, we see its back
    g.box(x + 7, 1, 11, 9, '#3b414d', C.black).rect(x + 9, 3, 7, 4, '#4d5461').rect(x + 11, 10, 3, 2, C.black);
    g.box(x - 6, 5, 12, 4, '#d5d8de', C.steelDark);
    // For the person at the front: we see the screen
    g.box(x - 8, 13, 16, 11, C.black, C.black).rect(x - 7, 14, 14, 8, C.blue).rect(x - 6, 15, 8, 1, C.glow).rect(x - 6, 17, 11, 1, C.glow).rect(x - 6, 19, 6, 1, C.glow).rect(x - 2, 24, 4, 1, C.black);
    g.box(x - 6, 25, 12, 4, '#d5d8de', C.steelDark);
    // Paper, trays, cups and a phone
    if ((i + look) % 2) g.box(x - 17, 3, 9, 8, C.white, C.steelDark).rect(x - 15, 5, 5, 1, C.steel).rect(x - 15, 7, 4, 1, C.steel).box(x + 9, 15, 8, 12, C.black, C.black).rect(x + 10, 17, 6, 2, C.white).rect(x + 10, 21, 6, 2, C.white).rect(x + 10, 25, 6, 1, C.white).rect(x - 15, 19, 5, 5, P.red).rect(x - 14, 20, 3, 2, '#7a1a22');
    else g.box(x - 17, 2, 9, 9, C.black, C.black).rect(x - 16, 3, 7, 2, C.white).rect(x - 16, 6, 7, 2, C.white).box(x + 9, 16, 8, 9, P.yellow, C.edge).rect(x + 11, 19, 4, 1, C.edge).box(x - 17, 17, 8, 7, C.frame, C.black).rect(x - 16, 18, 2, 5, C.steel).rect(x - 13, 19, 3, 3, C.white);
  }
  if (look === 0) g.box(33, 2, 10, 8, '#ffd24a', C.edge).rect(35, 5, 6, 2, P.red).rect(35, 3, 5, 1, '#fff0b0'); // the stapler in jelly
  if (look === 1) g.box(32, 1, 12, 11, C.green, C.frame).rect(34, 3, 8, 2, C.white).rect(34, 7, 8, 2, C.white);
  if (look === 2) g.rect(35, 4, 6, 4, '#e6a94c').rect(34, 2, 2, 3, '#e6a94c').rect(40, 2, 2, 3, '#e6a94c').rect(36, 5, 1, 1, C.black).rect(39, 5, 1, 1, C.black); // a cat figure
  return g;
}

/** Michael's desk with the computer. */
export function bossDesk() {
  const g = createGrid(62, 34).box(0, 4, 62, 30, '#b06a2c', C.edge).rect(1, 5, 60, 1, '#cf8a45').rect(1, 24, 60, 1, C.edge).rect(1, 25, 60, 8, '#8a4e1e').rect(20, 25, 1, 8, C.edge).rect(41, 25, 1, 8, C.edge).rect(9, 28, 4, 1, P.yellow).rect(49, 28, 4, 1, P.yellow);
  g.box(20, 0, 22, 16, C.black, C.black).rect(22, 2, 18, 11, C.blue).rect(24, 4, 10, 1, C.glow).rect(24, 6, 14, 1, C.glow).rect(24, 8, 8, 1, C.glow).rect(28, 16, 6, 2, C.black).box(21, 18, 20, 5, '#d5d8de', C.steelDark);
  return g.box(4, 8, 12, 11, C.white, C.steelDark).rect(6, 11, 7, 1, C.steel).rect(6, 14, 5, 1, C.steel).rect(48, 9, 8, 8, C.white).rect(56, 11, 2, 4, C.white).rect(49, 10, 6, 2, '#5c3a21').rect(50, 13, 4, 2, P.blue); // a mug
}

/** The round reception counter. */
export function reception() {
  const g = createGrid(96, 46);
  g.oval(47, 11, 47, 34, C.edge).oval(47, 11, 46, 33, (x) => (x % 5 === 0 ? C.edge : x % 5 === 1 ? C.woodLight : '#b87434'));
  g.oval(47, 3, 47, 32, C.edge).oval(47, 3, 46, 31, '#d9d3c3').oval(47, 1, 45, 28, '#c9c2b0');
  g.oval(47, -4, 32, 22, C.edge).oval(47, -5, 31, 21, null);
  g.box(69, 5, 13, 10, C.black, C.black).rect(71, 7, 9, 5, '#4d5461').box(12, 9, 9, 9, C.white, C.steelDark).rect(14, 12, 5, 1, C.steel).rect(24, 20, 7, 3, P.yellow).box(58, 21, 11, 6, C.frame, C.black).rect(60, 22, 4, 2, C.steel).rect(40, 24, 8, 4, C.white).rect(41, 25, 5, 1, C.steel);
  return g.rect(80, 14, 6, 5, '#a8562c').rect(78, 9, 10, 5, C.plant).rect(81, 6, 4, 4, '#6ab055');
}

/** A blue guitar that leans on the wall. */
export const guitar = () => createGrid(19, 52).rect(8, 0, 4, 7, C.frame).rect(7, 1, 1, 1, C.steel).rect(7, 4, 1, 1, C.steel).rect(12, 1, 1, 1, C.steel).rect(12, 4, 1, 1, C.steel)
  .oval(9, 31, 7, 6, C.frame).oval(9, 43, 9, 8, C.frame).oval(9, 31, 6, 5, C.blue).oval(9, 43, 8, 7, C.blue).rect(3, 40, 2, 6, C.glow).oval(10, 38, 4, 6, C.white)
  .rect(8, 7, 4, 28, C.edge).rect(9, 7, 2, 28, C.woodLight).rect(7, 37, 6, 2, C.frame).rect(7, 42, 6, 2, C.frame).rect(9, 30, 1, 14, C.steel);

export function plant() {
  const g = createGrid(26, 34).rect(8, 24, 10, 10, C.frame).rect(9, 25, 8, 8, '#4a4d58').rect(9, 25, 8, 2, '#3a2a1c');
  for (const [x, y, c] of [[10, 2, 0], [4, 6, 1], [15, 6, 0], [1, 12, 0], [18, 12, 1], [8, 10, 1], [12, 15, 0], [4, 17, 0], [16, 18, 1]]) g.rect(x, y, 7, 5, c ? '#3a7430' : '#5fa24c').rect(x + 1, y + 1, 4, 1, '#86c26e');
  return g;
}

export const cooler = () => createGrid(18, 40).box(4, 0, 10, 14, '#8fd0ff', C.frame).rect(6, 2, 2, 9, '#e4f6ff').box(2, 13, 14, 27, C.white, C.frame).rect(5, 18, 3, 3, P.blue).rect(10, 18, 3, 3, P.red).rect(4, 24, 10, 4, C.steel);

export const copier = () => createGrid(34, 32).box(0, 4, 34, 28, C.white, C.frame).box(2, 0, 24, 8, '#c3c8d0', C.frame).rect(4, 2, 20, 4, '#3b414d').rect(28, 7, 4, 3, C.green).box(4, 14, 26, 6, C.steel, C.steelDark).box(4, 22, 26, 6, C.steel, C.steelDark).rect(14, 16, 6, 1, C.frame).rect(14, 24, 6, 1, C.frame);

export const snacks = () => createGrid(28, 42).box(0, 0, 28, 42, '#b3262f', C.frame).box(3, 4, 16, 28, '#22303f', C.frame)
  .rect(5, 7, 4, 4, P.yellow).rect(11, 7, 4, 4, C.green).rect(5, 14, 4, 4, '#e77b3a').rect(11, 14, 4, 4, P.sky).rect(5, 21, 4, 4, C.white).rect(11, 21, 4, 4, P.red).rect(21, 8, 4, 6, C.white).rect(21, 17, 4, 2, C.frame).rect(5, 35, 13, 4, C.frame);

export const breakTable = () => createGrid(50, 34).oval(24, 15, 24, 13, C.edge).oval(24, 13, 24, 12, '#e9e2cf').rect(21, 27, 7, 6, C.frame)
  .box(17, 5, 13, 9, '#7d8492', C.frame).rect(19, 6, 9, 3, '#a84a1c').rect(7, 12, 5, 5, C.white).rect(8, 13, 3, 2, '#5c3a21').rect(34, 14, 8, 5, '#d98a3a').rect(36, 15, 4, 2, '#f3c98a');

export const mop = () => createGrid(16, 30).rect(8, 0, 2, 24, C.woodLight).rect(3, 23, 12, 3, C.white).rect(2, 26, 14, 3, '#c9c2b0').rect(5, 26, 1, 3, C.steel).rect(9, 26, 1, 3, C.steel).rect(12, 26, 1, 3, C.steel);
export const pot = () => createGrid(18, 13).box(1, 1, 15, 11, '#8d96ab', C.frame).rect(3, 3, 3, 7, '#c3c8d0').rect(0, 4, 1, 3, C.frame).oval(14, 6, 2, 4, '#7a2f14');
export const crossword = () => createGrid(16, 11).box(0, 0, 16, 11, C.white, C.frame).rect(3, 3, 2, 2, C.black).rect(7, 3, 2, 2, C.black).rect(5, 5, 2, 2, C.black).rect(10, 6, 3, 1, C.steel).rect(10, 3, 3, 1, C.steel);
