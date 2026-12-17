// The office brawl behind the start page: six pairs, finger guns and a lot of paper. Plain canvas, drawn in code.
import { castFrame } from './cast.js';
import { createGrid, toCanvas } from './grid.js';
import { P } from './palette.js';

const W = 24; // wider than a person, so a stretched arm fits
const TALL = 25; // one empty row on top for the outline
const PALE = '#f0c9a4';

const FIGHTERS = {
  Michael: { skin: PALE, hair: P.ink, style: 0, shirt: P.blue, accent: P.red },
  Jim: { skin: PALE, hair: P.umber, style: 1, shirt: P.sky, accent: P.navy },
  Pam: { skin: PALE, hair: '#9a5a34', style: 2, shirt: '#e08aa0', accent: P.cream },
  Angela: { skin: PALE, hair: '#e6c067', style: 3, shirt: P.slate, accent: P.cream },
  Kevin: { skin: PALE, hair: '#c9a486', style: 0, shirt: P.green, accent: P.yellow, wide: true },
  Oscar: { skin: P.tan, hair: P.ink, style: 0, shirt: P.red, accent: P.cream },
  Kelly: { skin: P.wood, hair: P.ink, style: 2, shirt: '#d9569a', accent: P.yellow },
  Ryan: { skin: PALE, hair: P.ink, style: 1, shirt: P.slate, accent: P.ink },
  Stanley: { skin: P.umber, hair: P.slate, style: 0, shirt: P.yellow, accent: P.red, wide: true },
  Toby: { skin: PALE, hair: '#a9825c', style: 0, shirt: P.wood, accent: P.green },
  Andy: { skin: PALE, hair: P.umber, style: 1, shirt: P.red, accent: P.yellow },
  Darryl: { skin: P.umber, hair: P.ink, style: 0, shirt: P.sky, accent: P.navy, wide: true },
};

// The first three pairs stand at the back, the others in front.
export const PAIRS = [
  { names: ['Kelly', 'Ryan'], fight: 'throw', start: 5 },
  { names: ['Andy', 'Darryl'], fight: 'shove', start: 11 },
  { names: ['Stanley', 'Toby'], fight: 'throw', start: 17 },
  { names: ['Michael', 'Jim'], fight: 'guns', start: 0 },
  { names: ['Pam', 'Angela'], fight: 'throw', start: 13 },
  { names: ['Kevin', 'Oscar'], fight: 'shove', start: 0 },
];
export const MIN_WIDTH = 186; // three pairs side by side still have room
export const ROWS = { back: 47, front: 9 }; // feet, counted from the bottom edge
export const STRIP = 80; // height of the floor

/** Where everyone stands: x is the middle of the body. `bottom` is the edge the rows are counted from. */
export function homes(width, bottom) {
  const column = width / 3;
  return PAIRS.map((pair, i) => {
    const middle = column * (i % 3) + column / 2;
    const apart = Math.min(27, column / 2 - 11);
    return { ...pair, left: Math.round(middle - apart), right: Math.round(middle + apart), y: bottom - (i < 3 ? ROWS.back : ROWS.front) };
  });
}

/** A thin dark edge, so pale hands and hair stand out from the light room. */
function outlined(g) {
  const edge = createGrid(g.w, g.h);
  const filled = (x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.cells[y * g.w + x];
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const colour = filled(x, y) || ((filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) && P.ink);
      if (colour) edge.rect(x, y, 1, 1, colour);
    }
  }
  return edge;
}

/** One person looking right. Poses: stand, walk1, walk2, aim, wind (arm back to throw). */
function pose(look, kind) {
  const body = castFrame({ ...look, glasses: false }, 'right', { walk1: 1, walk2: 2 }[kind] ?? 0);
  const g = createGrid(W, TALL - 1);
  body.cells.forEach((colour, i) => { if (colour) g.rect(i % 16, Math.floor(i / 16), 1, 1, colour); });
  if (look.wide) g.rect(3, 13, 10, 6, look.shirt).rect(7, 12, 2, 5, P.ink);
  g.rect(11, 11, 1, 4, look.accent);
  if (kind === 'aim') g.rect(7, 12, 2, 5, look.shirt).rect(8, 12, 8, 2, look.shirt).rect(16, 11, 3, 3, look.skin).rect(19, 12, 3, 1, look.skin).rect(17, 9, 1, 2, look.skin);
  if (kind === 'wind') g.rect(7, 12, 2, 5, look.shirt).rect(3, 8, 5, 2, look.shirt).rect(2, 5, 2, 4, look.shirt).rect(1, 3, 3, 3, look.skin);
  const lowered = createGrid(W, TALL);
  g.cells.forEach((colour, i) => { if (colour) lowered.rect(i % W, Math.floor(i / W) + 1, 1, 1, colour); });
  return toCanvas(outlined(lowered));
}

const star = () => createGrid(13, 13).rect(6, 1, 1, 11, P.yellow).rect(1, 6, 11, 1, P.yellow).rect(3, 3, 7, 7, P.yellow).rect(4, 4, 5, 5, P.cream).rect(5, 5, 3, 3, P.red);
const ball = () => createGrid(7, 7).rect(1, 0, 5, 7, P.ink).rect(0, 1, 7, 5, P.ink).rect(1, 1, 5, 5, '#ffffff').rect(3, 2, 2, 1, P.slate).rect(2, 4, 2, 1, P.slate);
const sheet = (turn) => (turn
  ? createGrid(10, 5).box(0, 1, 10, 4, '#ffffff', P.ink).rect(2, 3, 5, 1, P.slate)
  : createGrid(8, 10).box(0, 0, 8, 10, '#ffffff', P.ink).rect(2, 3, 4, 1, P.slate).rect(2, 5, 4, 1, P.slate));

// A light yellow office
const ROOM = { wall: '#fdeeb0', line: '#f3dd8e', trim: '#c9a046', floor: '#f2cf6f', plank: '#e6bd57', blind: '#fff9e0' };
function room(w, h, floorTop, windowFrom) {
  const g = createGrid(w, h).rect(0, 0, w, floorTop, ROOM.wall).rect(0, floorTop, w, h - floorTop, ROOM.floor).rect(0, floorTop - 3, w, 3, ROOM.trim);
  for (let x = 0; x < w; x += 78) g.rect(x, 0, 1, floorTop - 3, ROOM.line); // wall panels
  for (let y = floorTop + 13; y < h; y += 14) g.rect(0, y, w, 1, ROOM.plank);
  const tall = Math.max(10, Math.min(90, floorTop - 34));
  for (let x = windowFrom; x < w; x += 96) { // windows with blinds, only behind the man so the title stays clear
    g.rect(x, 10, 56, tall, ROOM.trim).rect(x + 2, 12, 52, tall - 4, ROOM.line);
    for (let y = 13; y < 6 + tall; y += 4) g.rect(x + 2, y, 52, 2, ROOM.blind);
  }
  for (let i = 0; i < w / 9; i += 1) { // paper that already landed
    const x = (i * 53) % w;
    const y = floorTop + 6 + ((i * 29) % Math.max(1, h - floorTop - 10));
    g.rect(x, y, 5, 3, '#c4973f').rect(x, y, 5, 2, '#fffdf2');
  }
  return toCanvas(g);
}

/** Builds a scene of w by h dots. Call draw(ctx, tick) about 12 times a second. */
export function createBrawl(w, h, fightWidth, bottom) {
  const people = homes(fightWidth, bottom);
  const floorTop = bottom - STRIP;
  const back = room(w, h, floorTop, fightWidth < w ? fightWidth + 4 : w);
  const art = new Map(Object.entries(FIGHTERS).map(([name, look]) => [name, Object.fromEntries(['stand', 'walk1', 'walk2', 'aim', 'wind'].map((k) => [k, pose(look, k)]))]));
  const things = { star: toCanvas(outlined(star())), ball: toCanvas(ball()), flat: toCanvas(sheet(true)), tall: toCanvas(sheet(false)) };

  return {
    people,
    draw(ctx, tick) {
      ctx.drawImage(back, 0, 0);
      const person = (name, x, y, kind, lookLeft) => {
        const picture = art.get(name)[kind];
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y - TALL));
        if (lookLeft) ctx.scale(-1, 1);
        ctx.drawImage(picture, -8, 0); // the body is 16 wide and starts at the left edge of its picture
        ctx.restore();
      };
      const put = (name, x, y) => ctx.drawImage(things[name], Math.round(x - things[name].width / 2), Math.round(y - things[name].height / 2));

      for (const { names: [a, b], fight, start, left, right, y } of people) {
        const gap = right - left;
        if (fight === 'guns') {
          const t = (tick + start) % 26;
          const shotA = t < 4;
          const shotB = t >= 13 && t < 17;
          person(a, left - (shotA ? 2 : 0), y - (shotB ? 3 : 0), 'aim', false);
          person(b, right + (shotB ? 2 : 0), y - (shotA ? 3 : 0), 'aim', true);
          if (shotA && t < 2) put('star', left + 18, y - 12);
          if (shotB && t < 15) put('star', right - 18, y - 12);
        }
        if (fight === 'throw') {
          const t = (tick + start) % 36;
          const half = t % 18;
          const aThrows = t < 18;
          const flying = half >= 4 && half < 13;
          const hit = half >= 13 && half < 16;
          const pictureOf = (throws) => (throws ? (half < 4 ? 'wind' : half < 7 ? 'aim' : 'stand') : 'stand');
          person(a, left - (!aThrows && hit ? 2 : 0), y - (!aThrows && hit ? 2 : 0), pictureOf(aThrows), false);
          person(b, right + (aThrows && hit ? 2 : 0), y - (aThrows && hit ? 2 : 0), pictureOf(!aThrows), true);
          const part = (half - 4) / 9;
          if (flying) put('ball', aThrows ? left + 10 + part * (gap - 16) : right - 10 - part * (gap - 16), y - 15 - Math.sin(part * Math.PI) * 9);
          if (hit && half < 15) put('star', aThrows ? right - 7 : left + 7, y - 17);
        }
        if (fight === 'shove') {
          const t = (tick + start) % 34;
          const reach = gap / 2 - 11; // they stop before they overlap
          const step = t < 9 ? (t / 9) * reach : t < 15 ? reach : t < 24 ? reach * (1 - (t - 15) / 9) : 0;
          const moving = t < 9 || (t >= 15 && t < 24);
          const kind = moving ? `walk${1 + (Math.floor(t / 2) % 2)}` : 'stand';
          const shake = t >= 9 && t < 15 ? t % 2 : 0;
          person(a, left + step - shake, y, kind, false);
          person(b, right - step + shake, y, kind, true);
          if (t >= 9 && t < 13) put('star', (left + right) / 2, y - 26);
        }
      }

      // Loose sheets sail across the whole room, behind the man in front.
      for (let i = 0; i < 7; i += 1) {
        const time = 70 + i * 9;
        const part = ((tick + i * 31) % time) / time;
        const way = i % 2 ? 1 - part : part;
        const top = floorTop - 4 + (i % 3) * 7;
        put(Math.floor(tick / 3 + i) % 2 ? 'flat' : 'tall', way * (w + 20) - 10, top - Math.sin(part * Math.PI) * (22 + i * 3));
      }
    },
  };
}
