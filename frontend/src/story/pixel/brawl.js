// The office group behind the start page: two rows posing for a photo, and throwing paper at each other. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { P } from './palette.js';

const W = 46; // wide enough for a raised arm on both sides
const H = 72; // bodies reach below the bottom edge, so nobody ends in the air
const MID = 23;
const PALE = { skin: '#f0c9a4', shade: '#d39f7a' };
const TAN = { skin: '#d9a273', shade: '#b67d52' };
const BROWN = { skin: '#9a6544', shade: '#774a30' };
const WHITE = '#f7f4ea';

// hair: short, messy, thin, long, curls, bob. wear: suit, shirt, knit, blouse.
// The first six stand at the back, the others in front, from left to right.
export const GROUP = [
  { ...PALE, hair: 'thin', hairColour: '#b9b4aa', wear: 'suit', cloth: '#3b3f4a', tie: '#7c3b46' },
  { ...PALE, hair: 'bob', hairColour: '#4a2d24', wear: 'blouse', cloth: '#5c7a35', fold: '#46602a', lips: true },
  { ...PALE, hair: 'thin', hairColour: '#5a4030', wear: 'suit', cloth: '#2f323d', tie: '#3557c4', wide: true },
  { ...BROWN, hair: 'long', hairColour: '#1d1a22', wear: 'blouse', cloth: '#c22f3a', fold: '#951f2a', lips: true },
  { ...PALE, hair: 'short', hairColour: '#a9774c', wear: 'suit', cloth: '#6b5646', tie: '#b8343a' },
  { ...PALE, hair: 'bob', hairColour: '#a2452a', wear: 'blouse', cloth: '#efe6cf', fold: '#cdbf9c', dots: '#5f8f4e', lips: true },
  { ...TAN, hair: 'long', hairColour: '#3a241c', wear: 'shirt', cloth: '#f3ece4', fold: '#bdb0ae', stripes: '#d3c6c4', lips: true },
  { ...PALE, hair: 'messy', hairColour: '#80552f', wear: 'shirt', cloth: '#fbf5e2', fold: '#c4b998', tie: '#33272b', crossed: true },
  { ...PALE, hair: 'curls', hairColour: '#b07a42', wear: 'knit', cloth: '#cf2f36', fold: '#a82029', stripes: '#a82029', lips: true },
  { ...PALE, hair: 'short', hairColour: '#33251f', wear: 'suit', cloth: '#5a6072', tie: '#3f58c9', crossed: true },
  { ...BROWN, hair: 'thin', hairColour: '#2a2226', wear: 'suit', cloth: '#2f3a5c', tie: '#c99a3a', moustache: true },
  { ...PALE, hair: 'messy', hairColour: '#1f1a1e', wear: 'suit', cloth: '#343d52', tie: '#7ea3e0' },
];
const PER_ROW = GROUP.length / 2;
export const MIN_WIDTH = PER_ROW * 30; // shoulders still fit side by side
export const TOPS = { back: 68, front: 45 }; // top of each picture, counted from the bottom edge
export const TALL = TOPS.back + 2;
export const HEAD = { half: 10, top: 1, bottom: 22 }; // the part of a picture that must stay visible

/** Where everyone stands. x is the middle of the body, y the top of the picture. The back row looks between the front heads. */
export function places(width, bottom) {
  const step = width / PER_ROW;
  return GROUP.map((look, i) => {
    const back = i < PER_ROW;
    return { look, back, x: Math.round(step * ((i % PER_ROW) + (back ? 0.96 : 0.48))), y: bottom - (back ? TOPS.back : TOPS.front) };
  });
}

/** A thin dark edge, so pale faces stand out from the light room. */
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

/** One person from the waist up, looking at us. face: open, closed or ouch. arm: 0, or the side that is raised (-1 left, 1 right). */
function person(look, face, arm) {
  const g = createGrid(W, H);
  const { skin, shade, hair, hairColour: h, wear, cloth, tie } = look;
  const row = (y, half, colour, tall = 1) => g.rect(MID - half, y, half * 2, tall, colour);
  const both = (x, y, w, tall, colour) => g.rect(MID - x - w, y, w, tall, colour).rect(MID + x, y, w, tall, colour);
  const big = look.wide ? 2 : 0;
  const dark = look.fold ?? '#23242d';

  // Hair that falls behind the body
  if (hair === 'long') row(5, 10, h, 22);
  if (hair === 'bob') row(5, 10, h, 17);
  if (hair === 'curls') row(5, 9, h, 18);

  // Body
  [[24, 8], [25, 11], [26, 13], [28, 14]].forEach(([y, half]) => row(y, half + big, cloth, H - y));
  if (look.stripes) for (let x = -12; x < 13; x += 4) g.rect(MID + x, 27, 1, H - 27, look.stripes);
  if (look.dots) for (let i = 0; i < 45; i += 1) g.rect(MID - 11 + ((i * 7) % 22), 27 + Math.floor(i / 3) * 3, 1, 1, look.dots);
  both(10 + big, 32, 1, H - 32, dark);
  row(20, 4, shade, 5);
  if (wear === 'suit') {
    for (let y = 24; y < 40; y += 1) row(y, Math.max(1, 6 - Math.floor((y - 24) / 3)), WHITE);
    for (let y = 25; y < 40; y += 1) both(Math.max(1, 6 - Math.floor((y - 24) / 3)), y, 1, 1, dark);
  }
  if (wear === 'shirt') both(1, 24, 4, 2, WHITE).rect(MID - 4, 26, 2, 1, shade).rect(MID + 2, 26, 2, 1, shade);
  if (wear === 'knit') row(21, 5, cloth, 5).rect(MID - 5, 23, 10, 1, look.stripes);
  if (wear === 'blouse') for (let y = 24; y < 30; y += 1) row(y, 29 - y || 1, skin);
  if (tie) row(25, 2, tie, 2).rect(MID - 1, 27, 2, 4, tie).rect(MID - 2, 31, 4, 9, tie).rect(MID - 1, 40, 2, 1, tie);
  if (hair === 'long') both(6, 20, 4, 12, h);
  if (hair === 'curls') both(6, 20, 3, 9, h).rect(MID - 8, 29, 2, 2, h).rect(MID + 6, 29, 2, 2, h);

  // Arms
  if (look.crossed && !arm) {
    row(36, 13 + big, cloth, 6).rect(MID - 12, 36, 24, 1, dark).rect(MID - 12, 42, 24, 1, dark).rect(MID - 6, 39, 14, 1, dark);
    g.rect(MID - 11, 37, 4, 3, skin).rect(MID + 8, 38, 4, 3, skin);
  }
  if (arm) {
    const x = (from, w) => (arm > 0 ? MID + from : MID - from - w);
    g.rect(x(12, 5), 24, 5, 6, cloth).rect(x(15, 4), 16, 4, 10, cloth).rect(x(15, 4), 12, 4, 4, skin);
  }

  // Head
  both(8, 12, 1, 4, shade);
  row(5, 8, skin, 13);
  row(18, 7, skin, 2);
  row(20, 5, skin);
  row(21, 4, shade);
  if (hair === 'short') row(2, 7, h, 2).rect(MID - 8, 4, 16, 3, h).rect(MID - 8, 7, 2, 5, h).rect(MID + 6, 7, 2, 5, h).rect(MID - 6, 7, 4, 1, h);
  if (hair === 'messy') row(1, 6, h, 2).rect(MID - 9, 3, 18, 4, h).rect(MID - 9, 7, 3, 6, h).rect(MID + 6, 7, 3, 6, h).rect(MID - 6, 7, 5, 2, h).rect(MID + 1, 7, 3, 1, h);
  if (hair === 'thin') row(3, 6, h).rect(MID - 8, 4, 16, 1, h).rect(MID - 5, 5, 10, 1, skin).rect(MID - 9, 5, 2, 8, h).rect(MID + 7, 5, 2, 8, h);
  if (['long', 'bob', 'curls'].includes(hair)) {
    row(2, 7, h, 2).rect(MID - 9, 4, 18, 2, h).rect(MID - 9, 6, 2, 13, h).rect(MID + 7, 6, 2, 13, h).rect(MID - 7, 6, 5, 2, h).rect(MID + 3, 6, 4, 2, h).rect(MID - 7, 8, 2, 2, h).rect(MID + 5, 8, 2, 2, h);
  }

  // Face
  const brow = hair === 'thin' && h === '#b9b4aa' ? '#8d877c' : h;
  both(2, 10, 4, 1, brow);
  if (face === 'open') both(2, 12, 3, 2, WHITE).rect(MID - 4, 12, 2, 2, P.ink).rect(MID + 2, 12, 2, 2, P.ink);
  if (face === 'closed') both(2, 13, 3, 1, P.ink);
  if (face === 'ouch') both(4, 11, 1, 1, P.ink).rect(MID - 4, 12, 2, 1, P.ink).rect(MID + 2, 12, 2, 1, P.ink).rect(MID - 5, 13, 1, 1, P.ink).rect(MID + 4, 13, 1, 1, P.ink);
  row(14, 1, shade, 2);
  if (look.moustache) row(16, 3, h);
  if (face === 'ouch') row(17, 2, '#6e2b2b', 2);
  else row(18, 3, look.lips ? '#b5414b' : '#8f5540').rect(MID - 4, 17, 1, 1, shade).rect(MID + 3, 17, 1, 1, shade);
  return toCanvas(outlined(g));
}

const star = () => createGrid(13, 13).rect(6, 1, 1, 11, P.yellow).rect(1, 6, 11, 1, P.yellow).rect(3, 3, 7, 7, P.yellow).rect(4, 4, 5, 5, P.cream).rect(5, 5, 3, 3, P.red);
const ball = () => createGrid(7, 7).rect(1, 0, 5, 7, P.ink).rect(0, 1, 7, 5, P.ink).rect(1, 1, 5, 5, '#ffffff').rect(3, 2, 2, 1, P.slate).rect(2, 4, 2, 1, P.slate);
const sheet = (turn) => (turn
  ? createGrid(10, 5).box(0, 1, 10, 4, '#ffffff', P.ink).rect(2, 3, 5, 1, P.slate)
  : createGrid(8, 10).box(0, 0, 8, 10, '#ffffff', P.ink).rect(2, 3, 4, 1, P.slate).rect(2, 5, 4, 1, P.slate));

// A light yellow office
const ROOM = { wall: '#fdeeb0', line: '#f3dd8e', trim: '#c9a046', blind: '#fff9e0', desk: '#b98a3c', deskTop: '#dcb05a', deskLine: '#9c7230' };
function room(w, h, bottom, windowFrom) {
  const g = createGrid(w, h).rect(0, 0, w, h, ROOM.wall);
  for (let x = 0; x < w; x += 78) g.rect(x, 0, 1, h, ROOM.line); // wall panels
  for (let x = windowFrom; x < w; x += 96) { // windows with blinds, only behind the man so the title stays clear
    const tall = Math.max(10, Math.min(90, bottom - 60));
    g.rect(x, 10, 56, tall, ROOM.trim).rect(x + 2, 12, 52, tall - 4, ROOM.line);
    for (let y = 13; y < 6 + tall; y += 4) g.rect(x + 2, y, 52, 2, ROOM.blind);
  }
  return toCanvas(g);
}
function desk(w, tall) { // on phones the group stands behind a long desk
  const g = createGrid(w, tall).rect(0, 0, w, tall, ROOM.desk).rect(0, 0, w, 4, ROOM.deskTop).rect(0, 4, w, 1, ROOM.deskLine);
  for (let x = 32; x < w; x += 64) g.rect(x, 5, 1, tall - 5, ROOM.deskLine);
  return toCanvas(g);
}

// Who throws at whom, as places in GROUP. Two throws are always on the way.
export const THROWS = [[9, 7], [1, 4], [8, 11], [5, 2], [7, 9], [3, 0], [10, 6], [4, 1], [6, 8], [2, 5], [11, 10], [0, 3]];
const TURN = 24; // ticks for one throw

/** Builds a scene of w by h dots. Call draw(ctx, tick) about 12 times a second. */
export function createBrawl(w, h, groupWidth, bottom) {
  const people = places(groupWidth, bottom);
  const back = room(w, h, bottom, w - groupWidth > 40 ? groupWidth + 12 : w);
  const front = bottom < h ? desk(w, h - bottom) : null;
  const art = people.map(({ look }) => Object.fromEntries(['open', 'closed', 'ouch'].flatMap((face) => [-1, 0, 1].map((arm) => [face + arm, person(look, face, arm)]))));
  const things = { star: toCanvas(outlined(star())), ball: toCanvas(ball()), flat: toCanvas(sheet(true)), tall: toCanvas(sheet(false)) };

  return {
    draw(ctx, tick) {
      ctx.drawImage(back, 0, 0);
      const put = (name, x, y) => ctx.drawImage(things[name], Math.round(x - things[name].width / 2), Math.round(y - things[name].height / 2));

      // Loose sheets sail across the room behind everyone, so they never cover a face.
      for (let i = 0; i < 4; i += 1) {
        const time = 90 + i * 13;
        const part = ((tick + i * 37) % time) / time;
        const way = i % 2 ? 1 - part : part;
        put(Math.floor(tick / 3 + i) % 2 ? 'flat' : 'tall', way * (w + 20) - 10, bottom - 56 - Math.sin(part * Math.PI) * (6 + i * 3));
      }

      const throws = [0, 1].map((lane) => {
        const time = tick + (lane * TURN) / 2;
        const [from, to] = THROWS[(Math.floor(time / TURN) * 2 + lane) % THROWS.length];
        return { from, to, t: time % TURN, side: people[to].x > people[from].x ? 1 : -1 };
      });

      people.forEach(({ x, y }, i) => {
        const throwing = throws.find((s) => s.from === i && s.t < 9);
        const hit = throws.find((s) => s.to === i && s.t >= 18);
        const blink = (tick + i * 17) % 47 < 2;
        const breathe = (tick + i * 5) % 22 < 11 ? 0 : 1;
        // The arm goes up on the far side, then the ball leaves from that hand.
        const arm = throwing ? -throwing.side : 0;
        const pushed = hit && hit.t < 21 ? hit.side * 2 : 0;
        ctx.drawImage(art[i][(hit ? 'ouch' : blink ? 'closed' : 'open') + arm], x - MID + pushed, y + breathe);
      });
      if (front) ctx.drawImage(front, 0, bottom);

      for (const { from, to, t, side } of throws) {
        const a = { x: people[from].x - side * 17, y: people[from].y + 9 };
        const b = { x: people[to].x - side * 8, y: people[to].y + 9 };
        const part = Math.max(0, (t - 7) / 11);
        if (t < 18) put('ball', a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part - Math.sin(part * Math.PI) * 14);
        else if (t < 21) put('star', b.x - side * 3, b.y);
      }
    },
  };
}
