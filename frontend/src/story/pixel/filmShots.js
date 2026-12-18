// The opening cutscenes (Chapter 1 and Chapter 2), drawn in code. Nothing here is a video.
//
// Every picture is a SHOT: a name, a camera and a paint function. The words people say live in story/openingActs.js,
// so to change a line you only edit that file. To change a picture, edit its paint function or the helpers above it.
//
// The picture is 384 x 216 dots. paint(t, says, act) draws it: t is seconds since the shot began, and says is how many
// seconds the person talks (their mouth moves until then). cam is the camera: [seconds, x, y, zoom] steps that snap one
// after the other, the way the show does.
import { createGrid, toCanvas } from './grid.js';
import { edged } from './portrait.js';
import { back, face } from './filmChars.js';

export const WORLD = { w: 384, h: 216 };
const W = WORLD.w;
const H = WORLD.h;
const INK = '#1b1d3a';
const CREAM = '#fffdf6';
const YELLOW = '#f2c230';
const FONT = "'Press Start 2P', 'Courier New', monospace";

let g = null; // the canvas being drawn on, set for each frame
const kept = new Map();
const keep = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const box = (x, y, w, h, c, line = INK) => { r(x, y, w, h, line); r(x + 1, y + 1, w - 2, h - 2, c); };
const word = (t, x, y, size, c) => { g.font = `${size}px ${FONT}`; g.fillStyle = c; g.textAlign = 'center'; g.fillText(t, x, y); };
const tickOf = (t) => Math.floor(t / 0.08);

/** A person from the chest up. x is the middle, y the top of the head. */
function person(name, x, y, o = {}, scale = 1, flip = false) {
  const art = keep(`${name} ${JSON.stringify(o)}`, () => toCanvas(face(name, o)));
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(flip ? -scale : scale, scale);
  g.drawImage(art, -44, 0);
  g.restore();
}

const behind = (name, x, y, scale = 1) => { const art = keep(`back ${name}`, () => toCanvas(back(name))); g.drawImage(art, Math.round(x - 44 * scale), Math.round(y), 88 * scale, 140 * scale); };

/** Mouth for someone who is talking. */
const talking = (t, says, loud) => (says && t < says ? (tickOf(t) % 3 < 2 ? (loud ? 'shout' : 'talk') : 'smile') : null);

function blinds(x, y, w, h) {
  box(x - 2, y - 2, w + 4, h + 4, '#cfd6da', '#2c2a30');
  for (let j = 0; j < h; j += 5) { r(x, y + j, w, 3, '#e4e2d6'); r(x, y + j + 3, w, 1, '#8f8c7c'); }
  r(x + w * 0.3, y, 1, h, '#8f8c7c'); r(x + w * 0.72, y, 1, h, '#8f8c7c');
}

function plant(x, y) {
  box(x - 9, y, 18, 20, '#8b5f36');
  for (let i = 0; i < 34; i += 1) r(x - 16 + ((i * 17) % 30), y - 40 + ((i * 11) % 38), 7, 4, i % 2 ? '#5d7f4d' : '#3f5f38');
}

function monitor(x, y, s = 1) {
  box(x, y, 34 * s, 27 * s, '#d8d3c4'); r(x + 3 * s, y + 3 * s, 28 * s, 19 * s, '#2f4f8a');
  for (let i = 0; i < 4; i += 1) r(x + 6 * s, y + (6 + i * 4) * s, (10 + ((i * 7) % 13)) * s, s, '#8fb4ea');
  r(x + 13 * s, y + 27 * s, 8 * s, 4 * s, '#b9b4a2'); r(x + 8 * s, y + 31 * s, 18 * s, 2 * s, '#b9b4a2');
}

/** The open office: ceiling lights, windows, a door, cabinets and shelves. pan moves it sideways. */
function officeWall(pan = 0) {
  r(0, 0, W, H, '#e6e2d3');
  r(0, 0, W, 22, '#cfccc0');
  for (let x = -((pan % 96) + 96) % 96 - 40; x < W; x += 96) box(x, 6, 52, 9, '#fffef2', '#a9a699');
  for (let i = -1; i < 5; i += 1) {
    const x = i * 190 - pan;
    blinds(x + 14, 34, 52, 58);
    box(x + 80, 30, 36, 96, '#b5794a', '#2c2a30'); r(x + 108, 80, 3, 6, YELLOW);
    box(x + 124, 62, 30, 64, '#a3a9b4'); for (let j = 0; j < 3; j += 1) { box(x + 128, 68 + j * 19, 22, 15, '#b5bbc5', '#6d7380'); r(x + 135, 74 + j * 19, 8, 2, '#2c2a30'); }
    box(x + 160, 34, 26, 38, '#c8935a'); for (let j = 0; j < 3; j += 1) for (let k = 0; k < 5; k += 1) r(x + 163 + k * 4, 38 + j * 11, 3, 8, ['#2f6fae', '#c4323b', '#3f8f5a', '#f7f4ea', '#f2c230'][(k + j) % 5]);
  }
  box(206 - pan, 28, 26, 16, '#c2303a', '#2c2a30'); word('NO', 219 - pan, 36, 4, '#fff'); word('SMOKING', 219 - pan, 42, 3, '#fff');
  r(0, 126, W, 90, '#6f7c9c'); r(0, 126, W, 2, '#54607c');
}

/** The desk in front, which hides everyone's lower half. */
function desk(y, items = true) {
  r(0, y, W, H - y, '#b5794a'); r(0, y, W, 1, INK); r(0, y + 1, W, 3, '#d89a63'); r(0, y + 18, W, H - y - 18, '#8a5a37'); r(0, y + 18, W, 1, '#6b4426');
  if (!items) return;
  box(14, y - 2, 52, 8, '#e6e2d3'); for (let i = 0; i < 11; i += 1) r(17 + i * 4, y, 2, 3, '#8f8c7c');
  box(318, y - 6, 34, 13, '#2c2a30'); r(322, y - 3, 11, 7, '#54607c'); for (let i = 0; i < 6; i += 1) r(337 + (i % 3) * 4, y - 3 + Math.floor(i / 3) * 4, 2, 2, '#d8d3c4');
  box(268, y + 1, 30, 9, '#fdf0bf');
}

const jello = () => keep('jello', () => {
  const s = createGrid(64, 34);
  s.oval(32, 28, 30, 4, '#f4f1e6').oval(32, 27, 24, 3, '#d8d3c4');
  s.poly([[8, 27], [10, 16], [16, 8], [24, 4], [40, 4], [48, 8], [54, 16], [56, 27]], '#e5d544');
  s.rect(16, 16, 32, 7, INK).rect(18, 14, 28, 3, '#4a4b57').rect(17, 20, 30, 1, '#8d8674').rect(44, 15, 5, 8, INK);
  s.poly([[14, 12], [22, 6], [26, 6], [18, 13]], '#fff6a8').rect(12, 16, 2, 7, '#fff6a8').rect(50, 18, 2, 6, '#c9b62e');
  return toCanvas(edged(s));
});

/** It wobbles: each row slides a little. */
function drawJello(x, y, t) {
  const art = jello();
  for (let j = 0; j < 34; j += 1) {
    const sway = j < 27 ? Math.round(Math.sin(t * 13) * 2.4 * (1 - j / 27)) : 0;
    g.drawImage(art, 0, j, 64, 1, Math.round(x - 32 + sway), Math.round(y + j), 64, 1);
  }
}

function crossword(x, y) {
  box(x, y, 40, 30, '#f7f4ea');
  for (let i = 0; i < 6; i += 1) for (let j = 0; j < 5; j += 1) r(x + 3 + i * 6, y + 4 + j * 5, 5, 4, (i * 3 + j * 5) % 4 ? '#d8d3c4' : INK);
  r(x + 30, y - 8, 2, 16, YELLOW);
}

function spoonAndCup(x, y, up) {
  box(x, y, 20, 18, '#c2303a'); r(x + 2, y + 2, 16, 4, '#e2606a');
  const sy = up ? y - 30 : y - 8, sx = up ? x - 14 : x + 6;
  r(sx, sy, 3, 16, '#aab0bc'); r(sx - 2, sy - 5, 7, 7, '#c2303a');
}

/** Small workers at the far desks. look: true when they look up. */
function workers(look) {
  [['pam', 36], ['stanley', 300], ['jim', 352]].forEach(([n, x]) => {
    person(n, x, look ? 82 : 86, { eyes: look ? 'open' : 'half' }, 0.5);
    monitor(x - 36, 108, 0.8);
    r(x - 40, 134, 70, 6, '#b5794a'); r(x - 40, 140, 70, 12, '#8a5a37');
  });
}

const poly = (pts, c, line = INK) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = c; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } };

/** A hand with its sleeve: the palm is at x, y. */
function mitt(x, y, sleeve, cuff = '#f7f4ea', from = 30, open = false) {
  box(x - 8, y + 8, 17, from, sleeve); r(x - 7, y + 8, 15, 3, cuff);
  box(x - 7, y - 3, 15, 12, '#edc4a0', '#8a5a43');
  if (open) for (let i = 0; i < 4; i += 1) box(x - 7 + i * 4, y - 13 + Math.abs(i - 1.5) * 2, 4, 12, '#edc4a0', '#8a5a43');
  else for (let i = 1; i < 4; i += 1) r(x - 7 + i * 4, y - 1, 1, 6, '#d39c78');
}

function keyboard(x, y, w) { box(x, y, w, 20, '#e6e2d3'); for (let j = 0; j < 3; j += 1) for (let i = 0; i < (w - 6) / 5 - 1; i += 1) r(x + 3 + i * 5, y + 4 + j * 5, 4, 3, '#a9a699'); }

function deskPhone(x, y) {
  box(x, y, 62, 74, '#2c2a30'); box(x + 24, y + 8, 30, 22, '#7f9a8a');
  for (let i = 0; i < 12; i += 1) r(x + 26 + (i % 3) * 9, y + 38 + Math.floor(i / 3) * 8, 6, 5, '#aab0bc');
  box(x + 4, y + 2, 14, 66, '#1f2030'); box(x + 2, y + 2, 18, 14, '#3b3d45'); box(x + 2, y + 54, 18, 14, '#3b3d45');
}

function jelloClose(t) {
  r(0, 0, W, H, '#c98a52'); r(0, 0, 60, H, '#1f2030'); r(60, 0, 2, H, INK);
  poly([[100, 0], [262, 0], [318, H], [128, H]], '#34353f');
  keyboard(112, 8, 86);
  poly([[212, 34], [278, 26], [288, 62], [222, 72]], '#fdf6c8'); poly([[226, 48], [266, 42], [267, 46], [227, 52]], '#2f4f8a');
  box(224, 4, 40, 18, '#2f4f8a'); box(286, 4, 22, 30, '#3b3d45'); r(292, 0, 2, 8, YELLOW);
  deskPhone(272, 74);
  g.fillStyle = '#f4f1e6'; g.beginPath(); g.ellipse(178, 138, 86, 24, 0, 0, 7); g.fill(); g.strokeStyle = INK; g.stroke();
  const art = jello();
  for (let j = 0; j < 34; j += 1) g.drawImage(art, 0, j, 64, 1, Math.round(98 + Math.sin(t * 11) * 4 * Math.max(0, 1 - j / 27)), 62 + j * 2.5, 160, 3);
}

/** Jim at his own desk, as in the footage: monitor with notes, the round reception behind. */
function jimAtDesk(t, o) {
  r(0, 0, W, H, '#dedaca'); r(0, 96, W, 120, '#7b8190');
  person('pam', 96, 14, { eyes: 'half' }, 0.45);
  poly([[0, 58], [130, 50], [212, 40], [212, 104], [130, 118], [0, 126]], '#a9733f'); for (let x = 20; x < 212; x += 38) r(x, 56 - x / 16, 2, 66, '#8a5a37');
  poly([[0, 54], [212, 36], [212, 48], [0, 66]], '#8d8d86');
  r(232, 14, 3, 80, INK); box(222, 18, 24, 56, '#2c2a30');
  box(304, 92, 80, 44, '#8f98a8'); box(296, 118, 88, 30, '#7b8495'); box(352, 130, 32, 60, '#5c2e26');
  person('jimWork', 250, 52, o.j, 1.1);
  const lift = o.spoon ? -26 : 0;
  box(214, 140, 22, 22, '#dfe9ee'); r(216, 148, 18, 12, '#c2303a');
  r(206, 122 + lift, 3, 24, '#aab0bc'); box(203, 116 + lift, 9, 8, '#c2303a');
  mitt(203, 140 + lift, '#f4f1e6', '#dce9f7', 40); mitt(240, 152, '#f4f1e6', '#dce9f7', 70);
  poly([[0, 146], [150, 132], [182, 216], [0, 216]], '#d89a63');
  monitor(14, 96, 1.6); box(68, 82, 42, 48, '#fdf0bf'); for (let i = 0; i < 6; i += 1) r(73, 90 + i * 6, 30 - (i % 3) * 6, 1, '#8f8c7c');
  keyboard(66, 148, 76); box(28, 176, 70, 26, '#fdf6c8'); box(84, 190, 60, 26, '#f7f4ea'); box(6, 150, 20, 22, '#f7f4ea');
}

/** Over Pam's head: Jim leaning on the counter, smiling down at her. */
function overPam(t, o) {
  r(0, 0, W, H, '#e8e2d2');
  box(0, -4, 168, 230, '#cf9450', '#2c2a30'); r(0, 0, 164, H, '#cf9450'); for (let y = 8; y < H; y += 26) r(0, y, 164, 1, '#c18541');
  r(168, 0, 10, H, '#1b1d3a');
  box(318, 70, 56, 66, '#8a5a37', '#4a2f1e'); box(324, 76, 44, 54, '#e8e2d2', '#4a2f1e'); r(336, 92, 20, 20, '#d8c25a');
  person('jimWork', 250, 34, o.j, 1.35);
  behind('pam', 84, 112, 1.3);
}

function receptionWall() {
  r(0, 0, W, H, '#dedaca');
  for (const [x, y] of [[92, 30], [92, 66], [92, 102], [140, 92]]) { box(x, y, 56, 36, '#f7f4ea', '#8f8c7c'); r(x + 3, y + 3, 50, 10, '#3f8f5a'); poly([[x + 28, y + 12], [x + 40, y + 32], [x + 16, y + 32]], '#3f8f5a', null); }
  box(204, 0, 80, 84, '#34375c', '#2c2a30'); word('TEAMWORK', 244, 76, 7, '#e6e2d3');
  for (let i = 0; i < 16; i += 1) r(214 + ((i * 23) % 58), 12 + ((i * 17) % 48), 5, 5, '#54607c');
  box(326, 10, 48, 40, '#f7f4ea', '#d8a840');
}

/** The wide shot: Pam facing us, Jim's back as he leans in, the cabin blinds in front. */
function twoShot(t, o) {
  receptionWall();
  person('pam', 156, o.py ?? 74, o.p, 1.1);
  box(96, 160, 288, 56, '#b5794a', '#2c2a30'); r(96, 160, 288, 7, '#8d8d86'); for (let x = 112; x < 380; x += 30) r(x, 168, 1, 48, '#8a5a37');
  box(196, 148, 68, 13, '#e6e6e0', '#54607c'); word('RECEPTION', 230, 157, 7, INK);
  behind('jim', 290, 40 + (o.lean ?? 0), 1.5);
  box(262, 196, 58, 20, '#2c2a30'); r(262, 198, 58, 3, '#54545e');
  for (let j = 0; j < H; j += 22) { r(0, j, 80, 13, '#4a4b45'); r(0, j + 13, 80, 9, '#24251f'); } r(80, 0, 8, H, '#1a1a18');
}

function pamNear(t, o) {
  r(0, 0, W, H, '#e0d9c6');
  box(150, 0, 110, 104, '#1b1d3a', '#2c2a30'); word('TEAMWORK', 205, 96, 8, '#cfd4e6');
  for (let i = 0; i < 14; i += 1) r(166 + ((i * 29) % 80), 14 + ((i * 17) % 56), 6, 6, i % 3 ? '#c2303a' : '#f2c230');
  box(300, 0, 84, 70, '#f2c230', '#8a5a12'); box(306, 6, 72, 40, '#e8e2d2', '#6b4426'); for (let i = 0; i < 3; i += 1) r(316, 16 + i * 8, 52, 1, '#8f8c7c');
  for (const [x, y, w] of [[0, 70, 62], [64, 70, 62], [0, 116, 126]]) { box(x, y, w, 44, '#f7f4ea', '#8f8c7c'); r(x + 3, y + 3, w - 6, 12, '#3f8f5a'); poly([[x + w / 2, y + 14], [x + w / 2 + 14, y + 38], [x + w / 2 - 14, y + 38]], '#3f8f5a', null); }
  person('pam', 150, o.py ?? 66, o.p, 1.35);
  box(0, 176, W, 40, '#8d8d86', '#2c2a30'); box(104, 164, 100, 16, '#e6e6e0', '#54607c'); word('RECEPTION', 154, 176, 9, INK);
  behind('jim', 318, 6, 2.1);
}

/** Michael's cabin, drawn from the reference still. */
function michaelRoom() {
  r(0, 0, W, H, '#9fbaa6');
  box(150, -4, 238, 172, '#e8e6dc', '#2c2a30'); for (let y = 2; y < 150; y += 8) { r(151, y, 236, 3, '#c9c8ba'); r(151, y + 3, 236, 1, '#8f8c7c'); }
  r(172, 0, 1, 150, '#8f8c7c'); r(300, 0, 1, 150, '#8f8c7c'); r(150, 0, 6, 168, '#2c2a30');
  box(80, 22, 62, 46, '#f7f4ea', '#2c2a30'); box(84, 26, 54, 38, '#f7f4ea', '#3f8f5a'); word('MICHAEL SCOTT', 111, 38, 4, INK); for (let i = 0; i < 3; i += 1) r(92, 44 + i * 6, 38, 1, '#8f8c7c');
  box(70, 138, 80, 30, '#b5794a'); box(76, 132, 68, 7, '#2c2a30');
  box(102, 98, 18, 34, '#1f2030'); box(98, 90, 27, 12, '#2c2a30'); box(120, 105, 22, 10, '#1f2030'); box(139, 103, 8, 14, '#2c2a30'); r(121, 115, 4, 7, '#c2303a');
  box(74, 141, 72, 12, '#d8a870'); word('All Aboard for Sales', 110, 149, 4, INK);
}

function dwightDesk(t, o) {
  officeWall(30); workers(false);
  person('dwight', 192, o.y ?? 66, o.face, 1);
  desk(152);
  monitor(92, 118, 1.3);
  if (o.jello) drawJello(192, 122, o.jello);
}

function atStanley(t, o) {
  officeWall(150);
  person('dwight', o.dx, 52, o.d);
  person('stanley', 268, 78, o.s);
  desk(160);
  crossword(246, 148); drawJello(o.dx + 34, 132, t);
}

function atJim(t, o) {
  officeWall(260);
  person('dwight', o.dx ?? 84, 46, o.dwight);
  person('jim', 232, 62, o.j);
  desk(150);
  spoonAndCup(266, 152, o.spoon);
  drawJello((o.dx ?? 84) + 32, 122, o.wob ?? t);
}

function cabin(t, { mood = 'calm', talk = 0, pose = 'folded', dwight, dx = 318, dy = 58 }) {
  michaelRoom();
  const up = pose === 'folded' ? 0 : Math.min(1, t / 0.3) * 12;
  const says = tickOf(t) < talk && tickOf(t) % 3 < 2 ? (mood === 'angry' ? 'shout' : 'talk') : null;
  person('michael', 192, 36 - up, { mood: mood === 'worried' ? 'calm' : mood, mouth: says });
  if (dwight) { person('dwight', dx, dy, dwight); drawJello(dx - 30, dy + 78, t); }
  r(0, 160, W, 56, '#8a5a37'); r(0, 160, W, 1, INK); r(0, 161, W, 4, '#b5794a');
  box(236, 148, 20, 22, '#f7f4ea'); word('BEST', 246, 158, 5, INK); word('BOSS', 246, 166, 5, INK);
  const hands = pose === 'slam' ? [[140, 158], [244, 158]] : pose === 'up' ? [[132, 118], [252, 118]] : [[184, 156], [200, 156]];
  hands.forEach(([x, y]) => mitt(x, y - (pose === 'slam' ? Math.max(0, 1 - t / 0.1) * 40 : 0), '#3b3d45', '#a9c4f2', pose === 'folded' ? 8 : 28, pose === 'up'));
  if (pose === 'slam' && t > 0.1 && t < 0.5) for (const [x, y] of [[112, 156], [118, 146], [262, 156], [256, 146]]) r(x, y, 14, 2, '#f7f4ea');
}

function talkingHead(t, o) {
  r(0, 0, W, H, '#c9a58a'); blinds(-10, 0, 186, H); r(182, 0, 4, H, '#2c2a30');
  const bounce = o.laugh ? (Math.floor(t * 9) % 2) * 3 : 0;
  person('jim', 232, 58 + bounce, o.j, 1.35);
}

const laughing = { laugh: true, j: { mouth: 'laugh' } };

function stock(t, fallen) {
  box(16, 14, 112, 66, CREAM); word('Dunder Mifflin stock', 72, 26, 4, INK);
  const before = [[24, 46], [36, 42], [48, 47], [60, 38], [72, 41]], after = [[72, 41], [82, 52], [90, 50], [100, 63], [110, 61], [120, 70]];
  const path = (pts, c, k = 1) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); pts.slice(0, Math.max(2, Math.ceil(pts.length * k))).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  path(before, '#3f8f5a'); if (fallen) path(after, '#c2303a', Math.min(1, t / 0.9));
  word(fallen ? 'Rs 420 > Rs 290' : 'Rs 420', 72, 76, 5, fallen ? '#c2303a' : INK);
}

function counter() {
  box(20, 152, 344, 64, '#b5794a', '#2c2a30'); r(20, 152, 344, 7, '#8d8d86'); r(20, 159, 344, 1, INK);
  for (let x = 40; x < 364; x += 27) r(x, 160, 1, 56, '#8a5a37');
  box(150, 141, 74, 12, '#e6e6e0', '#54607c'); word('RECEPTION', 187, 150, 6, INK);
}

function reception(pan = 0) {
  r(0, 0, W, H, '#dedaca');
  box(196 - pan, 18, 108, 62, '#34375c', '#2c2a30'); word('TEAMWORK', 250 - pan, 74, 6, '#e6e2d3');
  for (let i = 0; i < 9; i += 1) r(212 - pan + i * 10, 56 - ((i * 7) % 22), 3, 3 + ((i * 7) % 22), '#8fb4ea');
  box(318 - pan, 22, 40, 34, '#f7f4ea', '#d8a840'); for (let i = 0; i < 5; i += 1) r(324 - pan, 29 + i * 5, 26, 1, '#8f8c7c');
  for (const [x, y] of [[66, 40], [66, 82], [118, 66]]) { box(x - pan, y, 48, 40, '#f7f4ea', '#8f8c7c'); box(x + 4 - pan, y + 6, 40, 22, '#3f8f5a', '#3f8f5a'); g.fillStyle = '#f7f4ea'; g.beginPath(); g.moveTo(x + 24 - pan, y + 8); g.lineTo(x + 36 - pan, y + 27); g.lineTo(x + 12 - pan, y + 27); g.fill(); }
}

const slats = () => { for (let j = 0; j < H; j += 12) { r(0, j, 44, 7, '#4a4b45'); r(0, j + 7, 44, 5, '#24251f'); } r(42, 0, 5, H, '#1a1a18'); };

function emptyDesk() {
  r(0, 0, W, H, '#dedaca'); blinds(20, 20, 90, 60);
  r(0, 188, W, 28, '#6f7c9c');
  box(176, 118, 40, 52, '#34375c'); r(192, 170, 8, 22, INK); r(178, 192, 36, 3, INK);
  box(96, 96, 190, 10, '#b5794a'); r(108, 106, 8, 84, '#8a5a37'); r(266, 106, 8, 84, '#8a5a37');
  monitor(176, 62);
  box(226, 84, 28, 12, '#f7f4ea');
}

function phone(x, y, t, ringing) {
  const s = ringing ? (tickOf(t) % 2 ? 2 : -2) : 0;
  box(x, y + 10, 42, 18, '#2c2a30'); for (let i = 0; i < 9; i += 1) r(x + 8 + (i % 3) * 5, y + 14 + Math.floor(i / 3) * 4, 3, 2, '#d8d3c4');
  box(x - 3 + s, y, 48, 9, '#4a4b57');
  if (ringing) for (const [dx, dy] of [[-10, -4], [-14, 6], [52, -4], [56, 6]]) r(x + dx, y + dy, 7, 2, '#c2303a');
}

function glass(t, o) {
  reception(0);
  box(236, 6, 132, 128, '#cfe0e4', '#2c2a30');
  for (let y = 12; y < 40; y += 5) r(240, y, 124, 2, '#e4e2d6');
  person('michael', 296, 36, o.m, 0.8);
  box(314, 56, 11, 34, '#2c2a30'); box(310, 70, 16, 14, '#edc4a0', '#8a5a43'); for (let i = 0; i < 3; i += 1) r(311, 74 + i * 3, 10, 1, '#d39c78');
  r(240, 128, 124, 6, '#8a5a37');
  for (let i = 0; i < 50; i += 1) r(246 + i * 0.7, 14 + i * 1.4, 2, 5, 'rgba(255,255,255,.4)');
  r(348, 6, 3, 128, '#2c2a30');
  person('pam', 120, 78, o.p, 1.05);
  if (o.handset) { box(142, 88, 12, 40, '#2c2a30'); box(138, 86, 16, 10, '#4a4b57'); box(138, 120, 16, 10, '#4a4b57'); box(140, 101, 17, 15, '#edc4a0', '#8a5a43'); for (let i = 0; i < 3; i += 1) r(141, 105 + i * 4, 11, 1, '#d39c78'); }
  counter();
  if (o.jim !== null) behind('jim', o.jim ?? 330, 92, 1.1);
}

// ---------- Case Closed (the finale): the conference room ----------
const RED = '#c2303a';
const tick = (x, y) => poly([[x, y + 4], [x + 3, y + 7], [x + 10, y - 2], [x + 12, y], [x + 3, y + 10], [x - 2, y + 6]], RED, null);

function whiteboard(x, y) {
  box(x, y, 150, 86, '#fbfbf6', '#8f8c7c'); r(x + 4, y + 86, 142, 4, '#a9a699');
  g.textAlign = 'left'; g.font = `7px ${FONT}`; g.fillStyle = INK; g.fillText('PROBLEMS', x + 10, y + 16);
  ['SCAMS', 'FAKE HELPDESK', 'THE SPY', 'JELLO'].forEach((t, i) => { g.font = `5px ${FONT}`; g.fillStyle = '#2f4f8a'; g.textAlign = 'left'; g.fillText(t, x + 14, y + 32 + i * 14); tick(x + 120, y + 24 + i * 14); });
  g.textAlign = 'center';
}

function confWall() {
  r(0, 0, W, H, '#e2ddcc'); r(0, 0, W, 10, '#cfccc0');
  for (let x = 20; x < W; x += 96) box(x, 2, 52, 6, '#fffef2', '#a9a699');
}

/** Michael and Dwight at the front, the board behind, three heads of the team in front of us. */
function conference(t, o) {
  confWall(); blinds(196, 22, 176, 98); whiteboard(14, 20);
  person('dwight', 326, 54, o.d ?? {}, 0.95);
  person('michael', 234, 38, o.m ?? {}, 1);
  behind('kevin', 70, 150); behind('angela', 168, 158); behind('oscar', 310, 156);
}

/** One person close up. bg: board, window or wall. */
function closeUp(t, says, a) {
  confWall();
  if (a.bg === 'board') whiteboard(-4, 30);
  else if (a.bg === 'wall') { box(30, 40, 60, 46, '#f7f4ea', '#c9a13a'); word('DUNDIES', 60, 60, 5, INK); r(56, 66, 8, 12, '#c9a13a'); }
  else blinds(-10, 10, 404, 130);
  const talks = a.who && a.char && a.who.toLowerCase().startsWith(a.char);
  const mouth = (talks && mouthOf(t, says, a.loud)) || a.mouth || null;
  person(a.char, a.x ?? 192, a.y ?? 40, { mood: a.mood ?? 'calm', eyes: a.eyes ?? 'open', gaze: a.gaze ?? 0, mouth, arm: a.arm ?? 0 }, 1.3);
}

/** Everyone in a row behind the long table. The camera slides along them. */
const TEAM = ['stanley', 'phyllis', 'kevin', 'angela', 'oscar', 'andy', 'creed', 'meredith', 'kelly', 'ryan', 'darryl', 'pam', 'jim'];
function crowd(t, pan) {
  confWall();
  for (let x = -pan % 192 - 192; x < W; x += 192) blinds(x + 20, 24, 150, 70);
  TEAM.forEach((name, i) => person(name, 40 + i * 64 - pan, 72, { mouth: 'smile', eyes: tickOf(t + i) % 40 === 0 ? 'closed' : 'open' }, 0.8));
  r(0, 150, W, H - 150, '#8a5a37'); r(0, 150, W, 1, INK); r(0, 151, W, 4, '#b5794a');
  for (let x = 30 - (pan % 120); x < W; x += 120) { box(x, 156, 26, 8, '#f7f4ea'); box(x + 56, 152, 10, 12, '#f7f4ea'); }
}

function tobyDoor(t, says) {
  confWall();
  box(126, 14, 132, 202, '#b5794a', '#2c2a30'); r(134, 22, 116, 194, '#3b3d45');
  poly([[134, 22], [96, 6], [96, 216], [134, 216]], '#c98a52');
  person('toby', 192, 54, { eyes: 'half', mouth: mouthOf(t, says, false) ?? 'smile', arm: 1 }, 1.1);
}

function chili(t) {
  r(0, 0, W, H, '#5e6b85'); for (let i = 0; i < 60; i += 1) r((i * 53) % W, (i * 37) % H, 2, 2, '#55617a');
  r(0, 0, W, 28, '#8a5a37'); r(0, 28, W, 2, INK);
  for (const x of [150, 214]) { box(x, 24, 22, 40, '#4a4b57'); box(x - 4, 60, 30, 12, '#2c2a30'); }
  const land = Math.min(1, t / 0.35);
  if (land < 1) { box(176, 30 + land * 110, 34, 26, '#aab0bc'); return; }
  const k = Math.min(1, (t - 0.35) / 0.5);
  g.fillStyle = '#7a3a1e'; g.beginPath(); g.ellipse(196, 160, 30 + k * 110, 10 + k * 34, 0, 0, 7); g.fill();
  for (let i = 0; i < 40; i += 1) r(196 + Math.cos(i * 2.4) * (i * 3.2) * k, 160 + Math.sin(i * 2.4) * (i * 1.0) * k, 4, 3, i % 3 ? '#a0522d' : '#e8d3a0');
  box(230, 132, 38, 28, '#aab0bc'); r(232, 136, 34, 4, '#c9ced8');
}

/** The banner, like Dwight's "It is your birthday." one. */
function bannerShot(t, says, a) {
  confWall(); blinds(110, 60, 164, 80);
  g.save(); g.translate(192, 30); g.rotate(-0.03);
  box(-160, -14, 320, 32, '#fdfdf8', '#b9b4a2'); g.font = `14px ${FONT}`; g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.fillText('IT IS SOLVED.', 0, 9);
  g.restore();
  r(30, 16, 2, 10, '#8f8c7c'); r(352, 20, 2, 10, '#8f8c7c');
  const talker = (name) => (a.who && a.who.toLowerCase().startsWith(name) ? mouthOf(t, says, false) : null);
  person('dwight', 96, 70, { mouth: talker('dwight') ?? 'smile' }, 1.05);
  person('michael', 290, 66, { mouth: talker('michael') ?? 'smile' }, 1.05);
}

/**
 * The last shot, drawn after Jim's famous "Nobody has said anything in... 14 min!" note: Jim to the camera, holding up a legal pad.
 * lines: what is written on the pad, one string per line (the score goes here). Empty leaves the pad blank.
 */
/** Someone (Michael at the end of the campaign) holds up the SCORE CARD, with up to six short lines on it. */
function scoreNote(t, lines = [], holder = 'jim', says = 0) {
  r(0, 0, W, H, '#d2bfae');
  box(-4, -4, 150, 64, '#cfd6da', '#2c2a30'); for (let j = 0; j < 60; j += 5) { r(0, j, 146, 3, '#e8e6dc'); r(0, j + 3, 146, 1, '#9a978a'); }
  r(146, 0, 22, 70, '#3a3b40'); // the window frame behind
  const blink = tickOf(t) % 46 < 2 ? 'closed' : 'open';
  person(holder, 270, 30, { eyes: blink, gaze: 0, mood: holder === 'michael' ? 'calm' : 'annoyed', mouth: holder === 'michael' ? (talking(t, says, false) ?? 'smile') : null }, 1.4);
  const bob = Math.round(Math.sin(t * 2.2) * 1.5);
  g.save(); g.translate(112, 108 + bob); g.rotate(-0.025);
  box(-64, -68, 128, 136, '#f8f1c4', '#8a7a4a');
  r(-63, -67, 126, 8, '#e9dfa6'); // the glued top
  for (let y = -52; y < 66; y += 8) r(-62, y, 124, 1, '#a9c1d6');
  r(-48, -59, 1, 126, '#d98a8a'); r(-45, -59, 1, 126, '#d98a8a'); // the margin
  g.font = `7px ${FONT}`; g.fillStyle = '#3b3570'; g.textAlign = 'left';
  g.font = `9px ${FONT}`; g.fillStyle = '#c2303a'; g.textAlign = 'center'; g.fillText('SCORE CARD', 6, -42);
  g.font = `7px ${FONT}`; g.fillStyle = '#3b3570'; g.textAlign = 'left';
  lines.slice(0, 6).forEach((line, i) => g.fillText(String(line), -40, -22 + i * 16));
  g.restore();
  // His hand at the bottom left of the pad, and his sleeve
  box(34, 138 + bob, 26, 26, '#edc4a0', '#8a5a43'); for (let i = 0; i < 3; i += 1) r(36, 144 + bob + i * 6, 22, 1, '#d39c78');
  box(30, 162 + bob, 34, 54, '#c9d3e6', '#2c2a30');
}

function endCard(t) {
  r(0, 0, W, H, '#101225');
  g.globalAlpha = Math.min(1, t / 0.8);
  word('CASE CLOSED', 192, 104, 16, YELLOW);
  word('Dunder Mifflin, Scranton branch', 192, 132, 6, '#e6e2d3');
  g.globalAlpha = 1;
}

// ---------- the shots ----------
// cam steps: [seconds, x, y, zoom, seconds it takes]. 192, 108 and 1 is the whole picture.
const WHOLE = [[0, 192, 108, 1]];
const laugh = { laugh: true, j: { mouth: 'laugh' } };
const mouthOf = (t, says, loud) => talking(t, says, loud);

export const SHOTS = {
  // --- Chapter 1: the main office ---
  deskSit: { cam: [[0, 192, 108, 1], [1.5, 192, 122, 1.25]], paint: (t) => dwightDesk(t, { face: { eyes: t > 1.0 ? 'ouch' : t > 0.7 ? 'open' : 'half', gaze: 0, mouth: t > 1.0 ? 'talk' : null }, jello: t > 1.0 ? t : 0.3, y: t < 0.7 ? 46 + t * 28 : 66 }) },
  jello: { cam: [[0, 192, 108, 1], [1.2, 180, 120, 1.3]], paint: (t) => jelloClose(t) },
  whoDidThis: { shake: 3, cam: [[0, 192, 108, 1.25], [0.1, 192, 96, 2.5]], paint: (t, s) => { dwightDesk(t, { face: { mood: 'angry', mouth: mouthOf(t, s + 0.4, true) }, y: 56 }); drawJello(192, 126, t); } },
  lookUp: { cam: [[0, 192, 108, 1.05], [1.1, 192, 108, 1.0]], paint: (t) => { officeWall(0); const up = t < 1.1; person('pam', 80, 74, { gaze: up ? 1 : 0, eyes: up ? 'open' : 'half' }, 0.8); person('stanley', 196, 72, { eyes: up ? 'open' : 'half', gaze: up ? -1 : 0 }, 0.8); person('jim', 312, 70, { eyes: up ? 'open' : 'closed' }, 0.8); desk(150); monitor(30, 122); monitor(350, 122); } },
  askStanley: { cam: [[0, 192, 108, 1], [1.0, 150, 100, 1.45]], paint: (t, s) => atStanley(t, { dx: Math.min(120, 30 + t * 220), d: { mood: 'angry', gaze: 1, mouth: mouthOf(t, s, true) }, s: { eyes: 'half' } }) },
  stanleyReply: { cam: [[0, 250, 120, 1.5], [1.1, 268, 112, 2.3]], paint: (t, s) => atStanley(t, { dx: 120, d: { mood: 'angry', gaze: 1 }, s: { eyes: 'half', mood: 'annoyed', mouth: mouthOf(t, s, false) } }) },
  jimCall: { shake: 2, cam: [[0, 192, 108, 1], [0.08, 100, 92, 2.0]], paint: (t, s) => atJim(t, { dwight: { mood: 'angry', gaze: 1, mouth: mouthOf(t, s + 0.3, true) }, j: {} }) },
  jimDesk: { cam: WHOLE, paint: (t, s) => jimAtDesk(t, { j: { eyes: 'half', gaze: -1, mouth: mouthOf(t, s, false) }, spoon: tickOf(t) % 12 < 5 }) },
  michaelCall: { shake: 2, cam: [[0, 192, 108, 1.5], [0.1, 100, 92, 2.2], [1.65, 192, 108, 1.0]], paint: (t, s) => atJim(t, { dwight: { mood: 'angry', mouth: mouthOf(t, s + 0.5, true) }, dx: t < 1.75 ? 84 : 84 - (t - 1.75) * 480, j: { eyes: 'half' }, spoon: true, wob: t * 2 }) },
  run: { shake: 2, cam: [[0, 192, 108, 1.3]], paint: (t) => { officeWall(420 - t * 260); workers(true); const x = 340 - t * 170; person('dwight', x, 66 + (tickOf(t) % 2) * 5, { mood: 'angry' }, 1, true); drawJello(x - 34, 134 + (tickOf(t) % 2) * 3, t * 2); desk(168, false); } },

  // --- Chapter 1: Michael's cabin, then Jim to the camera ---
  cabinEnter: { cam: [[0, 192, 108, 1], [1.2, 300, 96, 1.7]], paint: (t, s) => cabin(t, { dwight: { mood: 'angry', gaze: -1, mouth: mouthOf(t, s, true) }, dx: Math.max(312, 440 - t * 420) }) },
  cabinFourth: { shake: 1, cam: [[0, 310, 96, 1.9], [0.9, 316, 86, 2.7]], paint: (t, s) => cabin(t, { dwight: { mood: 'angry', gaze: -1, mouth: mouthOf(t, s, true) }, dx: 312 }) },
  jimLaugh: { cam: [[0, 225, 104, 1.45]], paint: (t) => talkingHead(t, laugh) },
  cabinNotNow: { cam: [[0, 192, 108, 1], [0.7, 192, 70, 1.8]], paint: (t, s) => cabin(t, { talk: tickOf(s), dwight: { gaze: -1 } }) },
  cabinStapler: { cam: [[0, 312, 96, 2.0]], paint: (t, s) => cabin(t, { dwight: { mood: 'angry', gaze: -1, mouth: mouthOf(t, s, false) }, dx: 312 }) },
  cabinLater: { cam: [[0, 192, 74, 1.8], [0.1, 192, 66, 2.6]], paint: (t, s) => cabin(t, { talk: tickOf(s), mood: 'angry', dwight: { gaze: -1 } }) },
  cabinBreach: { cam: [[0, 300, 100, 1.6], [2.4, 316, 86, 2.6]], paint: (t, s) => cabin(t, { dwight: { mood: 'angry', gaze: -1, mouth: mouthOf(t, s, true) }, dx: 312 }) },
  cabinOut: { shake: 1, cam: [[0, 192, 70, 1.8], [1.0, 192, 62, 2.9]], paint: (t, s) => cabin(t, { talk: tickOf(s), mood: 'angry', dwight: { gaze: -1 } }) },
  cabinLeave: { cam: WHOLE, paint: (t) => cabin(t, { dwight: { eyes: t > 0.8 ? 'half' : 'open', gaze: t < 1.2 ? -1 : 1 }, dx: t < 1.4 ? 312 : 312 + (t - 1.4) * 80 }) },

  // --- Chapter 2: the reception desk ---
  jimOverPam: { cam: [[0, 192, 108, 1], [1.6, 225, 98, 1.35]], paint: (t, s) => overPam(t, { j: { gaze: -1, mouth: mouthOf(t, s, false) ?? 'smile' } }) },
  pamClose: { cam: [[0, 192, 108, 1], [1.6, 184, 96, 1.35]], paint: (t, s, a) => pamNear(t, { p: { gaze: 1, eyes: a.eyes, mouth: mouthOf(t, s, false) ?? a.after } }) },
  pamLaugh: { cam: [[0, 192, 108, 1], [1.0, 184, 100, 1.3]], paint: (t) => pamNear(t, { p: t < 0.9 ? { mouth: 'smile', gaze: 1 } : { gaze: -1, eyes: 'half' } }) },
  twoLaugh: { cam: WHOLE, paint: (t) => twoShot(t, { lean: (tickOf(t) % 2) * 2, py: 74 + (tickOf(t + 0.1) % 2) * 2, p: { mouth: 'laugh' } }) },
  emptyDesk: { cam: [[0, 184, 100, 1.3], [1.8, 196, 100, 1.0, 0.01], [1.95, 196, 90, 1.6]], paint: (t, s) => (t < 1.8 ? pamNear(t, { p: { gaze: -1, mouth: mouthOf(t, s, false) } }) : emptyDesk()) },
  phoneRings: { cam: [[0, 192, 108, 1], [1.0, 150, 120, 1.6]], paint: (t, s) => { twoShot(t, { lean: 2, p: { gaze: 1, mouth: mouthOf(t, s, false) } }); phone(106, 144, t, t < 1.4); } },
  glassPam: { cam: [[0, 140, 110, 1.6]], paint: (t, s) => glass(t, { handset: true, p: { mouth: mouthOf(t, s, false) ?? 'smile' }, m: { mood: 'annoyed' } }) },
  glassMichael: { cam: [[0, 192, 108, 1.0], [0.9, 296, 62, 2.6]], paint: (t, s) => glass(t, { handset: true, p: {}, m: { mood: 'angry', mouth: mouthOf(t, s, true) } }) },
  glassPamAgain: { cam: [[0, 140, 110, 1.6], [2.0, 122, 106, 2.2]], paint: (t, s) => glass(t, { handset: true, p: { gaze: 1, eyes: 'half', mouth: mouthOf(t, s, false) }, m: { mood: 'angry' } }) },
  glassNow: { shake: 4, cam: [[0, 296, 66, 2.4], [0.08, 296, 60, 3.6]], paint: (t, s) => glass(t, { handset: true, p: {}, m: { mood: 'angry', mouth: mouthOf(t, s + 0.4, true) } }) },
  putDown: { cam: [[0, 192, 108, 1], [0.8, 130, 108, 1.5]], paint: (t) => glass(t, { handset: t < 0.4, p: { eyes: 'half' }, jim: 330 + Math.max(0, t - 0.6) * 90, m: { mood: 'angry' } }) },
  screen: { cam: [[0, 192, 108, 1], [0.3, 192, 92.5, 5.6, 1.5]], paint: (t) => { reception(0); person('pam', 318, 88, { gaze: -1 }, 1); counter(); monitor(141, 62, 3); if (t > 1.3) r(0, 0, W, H, '#0b2ee0'); if (t > 1.6) { word('ShieldOS', 192, 100, 9, '#f7f4ea'); } } },

  // --- Case Closed: Michael thanks the team ---
  confWide: { cam: [[0, 192, 108, 1], [1.4, 250, 96, 1.4]], paint: (t, s) => conference(t, { m: { mouth: mouthOf(t, s, false) ?? 'smile' }, d: { mood: 'calm' } }) },
  close: { cam: [[0, 192, 108, 1], [1.4, 192, 100, 1.12, 1.2]], paint: closeUp },
  closeSnap: { cam: [[0, 192, 108, 1], [0.08, 192, 86, 1.6]], paint: closeUp },
  closeLoud: { shake: 4, cam: [[0, 192, 96, 1.3], [0.08, 192, 84, 2.0]], paint: closeUp },
  crowdPan: { cam: WHOLE, paint: (t) => crowd(t, Math.min(448, Math.max(0, t - 0.4) * 120)) },
  crowdEnd: { cam: [[0, 192, 108, 1], [0.6, 312, 104, 1.5]], paint: (t) => crowd(t, 448) },
  toby: { cam: [[0, 192, 108, 1]], paint: tobyDoor },
  chili: { shake: 3, cam: WHOLE, paint: (t) => chili(t) },
  jimLook: { cam: [[0, 225, 104, 1.0], [0.9, 232, 92, 1.7, 0.1]], paint: (t) => talkingHead(t, { j: { gaze: 0 } }) },
  banner: { cam: [[0, 192, 108, 1]], paint: bannerShot },
  caseClosed: { cam: WHOLE, paint: (t) => endCard(t) },
  scoreNote: { cam: [[0, 192, 108, 1], [0.2, 192, 106, 1.06, 4]], paint: (t, s, a) => scoreNote(t, a.lines, a.holder, s) },
};

// ---------- drawing a shot on the page ----------
const smooth = (k) => 1 - (1 - k) ** 3;
/** The camera holds, then snaps to the next framing: the quick zoom the show is known for. */
function camera(keys, t) {
  let now = keys[0].slice(1, 4);
  for (const [at, x, y, z, len = 0.2] of keys.slice(1)) {
    if (t < at) break;
    const k = smooth(Math.min(1, (t - at) / len));
    now = [now[0] + (x - now[0]) * k, now[1] + (y - now[1]) * k, now[2] + (z - now[2]) * k];
  }
  return now;
}
const SHAKE = [[0, 3], [-3, -2], [2, 2], [-2, -1], [1, 1], [0, 0]];

/**
 * One moment of an opening cutscene on w by h dots, the same shape as createBossRoom.
 * act: { shot, talk, ...extras } where talk is how many ticks (80 ms) the person speaks.
 */
export function createFilmScene(w, h, act) {
  const shot = SHOTS[act.shot];
  if (!shot) throw new Error(`No shot called ${act.shot}`);
  const keys = act.cam ?? shot.cam;
  const says = (act.talk ?? 0) * 0.08;
  // The picture always fills the whole page, with no empty or stretched strips
  const world = Object.assign(document.createElement('canvas'), { width: W, height: H });
  return {
    draw(ctx, tick) {
      const t = tick * 0.08;
      g = world.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, W, H);
      shot.paint(t, says, act);
      const [cx, cy, z] = camera(keys, t);
      const zoom = Math.max(1, z);
      // Keep the height the shot asks for and show more at the sides; crop top and bottom only when the whole room is too narrow
      const vw = Math.min(W, ((H / zoom) * w) / h);
      const vh = (vw * h) / w;
      const sx = Math.max(0, Math.min(W - vw, cx - vw / 2));
      const sy = Math.max(0, Math.min(H - vh, cy - vh / 2));
      const [jx, jy] = shot.shake && t < 0.5 ? SHAKE[Math.min(SHAKE.length - 1, tick)].map((n) => Math.round((n * shot.shake) / 3)) : [0, 0];
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(world, sx, sy, vw, vh, jx, jy, w, h);
    },
  };
}
