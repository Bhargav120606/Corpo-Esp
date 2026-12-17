// The office group behind the start page: two rows posing for a photo, and throwing paper at each other. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { P } from './palette.js';
import { BROWN, PALE, PORTRAIT, portrait, TAN } from './portrait.js';

// hair: short, messy, thin, long, curls, bob. wear: suit, shirt, knit, blouse.
// The first six stand at the back, the others in front, from left to right.
export const GROUP = [
  { ...PALE, hair: 'thin', hairColour: '#b9b4aa', old: true, wear: 'suit', cloth: '#3b3f4a', tie: '#7c3b46' },
  { ...PALE, hair: 'bob', hairColour: '#4a2d24', wear: 'blouse', cloth: '#5c7a35', woman: true },
  { ...PALE, hair: 'thin', hairColour: '#5a4030', wear: 'suit', cloth: '#2f323d', tie: '#3557c4', wide: true },
  { ...BROWN, hair: 'long', hairColour: '#1d1a22', wear: 'blouse', cloth: '#c22f3a', woman: true },
  { ...PALE, hair: 'short', hairColour: '#a9774c', wear: 'suit', cloth: '#6b5646', tie: '#b8343a' },
  { ...PALE, hair: 'bob', hairColour: '#a2452a', wear: 'blouse', cloth: '#efe6cf', dots: '#5f8f4e', dots2: '#c2303a', woman: true },
  { ...TAN, hair: 'long', hairColour: '#3a241c', wear: 'shirt', cloth: '#f3ece4', stripes: '#d3c6c4', woman: true },
  { ...PALE, hair: 'messy', hairColour: '#80552f', wear: 'shirt', cloth: '#fbf5e2', tie: '#33272b', crossed: true },
  { ...PALE, hair: 'curls', hairColour: '#b07a42', wear: 'knit', cloth: '#cf2f36', woman: true },
  { ...PALE, hair: 'short', hairColour: '#33251f', wear: 'suit', cloth: '#5a6072', tie: '#3f58c9', crossed: true },
  { ...BROWN, hair: 'thin', hairColour: '#2a2226', wear: 'suit', cloth: '#2f3a5c', tie: '#c99a3a', moustache: true },
  { ...PALE, hair: 'messy', hairColour: '#1f1a1e', wear: 'suit', cloth: '#343d52', tie: '#7ea3e0' },
];
const PER_ROW = GROUP.length / 2;
export const MIN_WIDTH = PER_ROW * 50;
export const TOPS = { back: 138, front: 88 }; // top of each picture, counted from the bottom edge
export const TALL = TOPS.back + 2;
export const HEAD = { half: 19, top: 2, bottom: 52 }; // the part of a picture that must stay visible

/** Where everyone stands. x is the middle of the body, y the top of the picture. The back row looks between the front heads. */
export function places(width, bottom) {
  const step = width / PER_ROW;
  return GROUP.map((look, i) => {
    const back = i < PER_ROW;
    return { look, back, x: Math.round(step * ((i % PER_ROW) + (back ? 0.96 : 0.48))), y: bottom - (back ? TOPS.back : TOPS.front) };
  });
}

/** A thin dark edge, so small things stand out from the light room. */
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

// Each picture is drawn once, the first time it is needed.
const kept = new Map();
function picture(i, eyes, arm) {
  const key = `${i} ${eyes} ${arm}`;
  if (!kept.has(key)) kept.set(key, toCanvas(portrait(GROUP[i], { eyes, arm, height: TALL })));
  return kept.get(key);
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
const BIG = 2;

/**
 * Builds a scene of w by h dots. Call draw(ctx, tick) about 12 times a second.
 * The room and the paper are drawn BIG times larger than the dots of the people.
 */
export function createBrawl(w, h, groupWidth, bottom) {
  const people = places(groupWidth, bottom);
  const less = (n) => Math.ceil(n / BIG);
  const back = room(less(w), less(h), less(bottom), w - groupWidth > 80 ? less(groupWidth) + 12 : less(w));
  const front = bottom < h ? desk(less(w), less(h - bottom)) : null;
  const things = { star: toCanvas(outlined(star())), ball: toCanvas(ball()), flat: toCanvas(sheet(true)), tall: toCanvas(sheet(false)) };

  return {
    draw(ctx, tick) {
      ctx.imageSmoothingEnabled = false;
      const paint = (art, x, y) => ctx.drawImage(art, Math.round(x), Math.round(y), art.width * BIG, art.height * BIG);
      const put = (name, x, y) => paint(things[name], x - (things[name].width * BIG) / 2, y - (things[name].height * BIG) / 2);
      paint(back, 0, 0);

      // Loose sheets sail across the room behind everyone, so they never cover a face.
      for (let i = 0; i < 4; i += 1) {
        const time = 90 + i * 13;
        const part = ((tick + i * 37) % time) / time;
        const way = i % 2 ? 1 - part : part;
        put(Math.floor(tick / 3 + i) % 2 ? 'flat' : 'tall', way * (w + 40) - 20, bottom - 112 - Math.sin(part * Math.PI) * (8 + i * 4));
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
        const pushed = hit && hit.t < 21 ? hit.side * 3 : 0;
        ctx.drawImage(picture(i, hit ? 'ouch' : blink ? 'closed' : 'open', arm), x - PORTRAIT.mid + pushed, y + breathe);
      });
      if (front) paint(front, 0, bottom);

      for (const { from, to, t, side } of throws) {
        const a = { x: people[from].x - side * (GROUP[from].woman ? 28 : 33), y: people[from].y + 16 };
        const b = { x: people[to].x - side * 18, y: people[to].y + 24 };
        const part = Math.max(0, (t - 7) / 11);
        if (t < 18) put('ball', a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part - Math.sin(part * Math.PI) * 24);
        else if (t < 21) put('star', b.x - side * 5, b.y);
      }
    },
  };
}
