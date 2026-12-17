// The picture behind Operation Paper Cut: five people fight over paper, in front of a wall of boxes. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { angryPortrait, edged, PALE, PORTRAIT, portrait, tone } from './portrait.js';

// From left to right. up: how high the top of the picture is, counted from the bottom edge.
export const CAST = [
  { ...PALE, up: 168, hair: 'messy', hairColour: '#2a2224', wear: 'suit', cloth: '#5d5654', tie: '#2f4480', tie2: '#8ea6d8', eye: '#3c2a20' },
  { ...PALE, up: 157, woman: true, hair: 'curls', hairColour: '#95603a', wear: 'blouse', cloth: '#a9c8e6', stripes: '#8fb2d6', eye: '#4d7a5a' },
  { ...PALE, up: 124, hair: 'messy', hairColour: '#80552f', wear: 'shirt', cloth: '#a6c6ea', tie: '#272b45', seated: true, legs: '#2c3150', eye: '#4d7a5a' },
  { ...PALE, man: true, up: 172, wear: 'suit', cloth: '#4b4340' },
  { ...PALE, up: 182, hair: 'short', hairColour: '#35261f', wear: 'suit', cloth: '#343a4f', tie: '#4c55a8', eye: '#4d7a5a' },
];
export const STEP = { min: 36, best: 48 }; // room for one person; a head with ears is 34 dots wide
export const TALL = 190;

/** The middle of each person, inside a space of `width` dots that starts at `left`. */
export function seats(left, width) {
  const last = CAST.length - 1;
  const edge = Math.min(36, (width - last * STEP.min) / 2); // half a body, so the outer two are not cut off
  return CAST.map((_, i) => Math.round(left + edge + ((width - edge * 2) / last) * i));
}

const PAPER = { page: '#fffdf2', side: '#eee3c4', line: '#c9b98f' };
const BOX = { face: '#f3da93', lid: '#e9c977', line: '#cda552', label: '#fff6d6', text: '#d9b768' };

function wall(w, h) {
  const g = createGrid(w, h).rect(0, 0, w, h, BOX.line);
  for (let r = 0; r * 22 < h; r += 1) {
    for (let x = r % 2 ? -22 : 0; x < w; x += 44) {
      const y = h - (r + 1) * 22;
      g.rect(x + 1, y + 1, 42, 20, BOX.face).rect(x + 1, y + 1, 42, 6, BOX.lid).rect(x + 1, y + 7, 42, 1, BOX.line);
      g.rect(x + 13, y + 10, 18, 8, BOX.label).rect(x + 15, y + 12, 12, 1, BOX.text).rect(x + 15, y + 14, 14, 1, BOX.text).rect(x + 15, y + 16, 8, 1, BOX.text);
    }
  }
  return toCanvas(g);
}

/** A pile of paper. The small shifts are always the same, so the picture never changes between visits. */
function pile(w, tall, seed) {
  const g = createGrid(w + 8, tall + 1);
  for (let y = tall - 4, i = 0; y >= 0; y -= 4, i += 1) {
    const x = 1 + ((i * 5 + seed * 3) % 6);
    g.rect(x, y + 1, w, 4, PAPER.side).rect(x, y + 1, w, 1, PAPER.page).rect(x, y + 4, w, 1, PAPER.line).rect(x + w - 2, y + 2, 2, 2, PAPER.line);
  }
  return toCanvas(edged(g));
}

const sheet = (turn) => toCanvas(edged(turn
  ? createGrid(16, 8).rect(1, 2, 14, 4, PAPER.page).rect(3, 4, 9, 1, PAPER.line)
  : createGrid(14, 18).rect(1, 1, 12, 16, PAPER.page).rect(3, 4, 8, 1, PAPER.line).rect(3, 7, 8, 1, PAPER.line).rect(3, 10, 5, 1, PAPER.line)));

const star = () => toCanvas(edged(createGrid(21, 21).rect(9, 1, 3, 19, '#f2c230').rect(1, 9, 19, 3, '#f2c230').rect(4, 4, 13, 13, '#f2c230').rect(6, 6, 9, 9, '#fff3c4').rect(8, 8, 5, 5, '#c2303a')));
const ball = () => toCanvas(edged(createGrid(12, 12).rect(3, 1, 6, 10, PAPER.page).rect(1, 3, 10, 6, PAPER.page).rect(2, 2, 8, 8, PAPER.page).rect(4, 4, 4, 1, PAPER.line).rect(3, 7, 3, 1, PAPER.line).rect(7, 6, 2, 1, PAPER.line)));
/** The price plan they all want. part: 0 is the whole sheet, -1 and 1 are the torn halves. */
function prize(part) {
  const g = createGrid(26, 30).rect(1, 1, 24, 28, PAPER.page).rect(4, 5, 12, 2, '#c2303a');
  for (let y = 10; y < 26; y += 4) g.rect(4, y, 18, 1, PAPER.line);
  if (part) for (let y = 0; y < 30; y += 1) { const tear = 13 + (Math.floor(y / 2) % 2 ? 2 : -1); g.rect(part < 0 ? tear : 0, y, part < 0 ? 26 : tear, 1, null); }
  return toCanvas(edged(g));
}

// Each picture is drawn once, the first time it is needed.
const kept = new Map();
function picture(i, eyes, arm = 0) {
  const key = `${i} ${eyes} ${arm}`;
  if (!kept.has(key)) {
    const grid = CAST[i].man ? angryPortrait({ eyes: eyes === 'ouch' ? 'closed' : eyes, height: TALL }) : portrait(CAST[i], { eyes, arm, angry: true, height: TALL });
    kept.set(key, toCanvas(grid));
  }
  return kept.get(key);
}

/** A bent arm from the shoulder over the elbow to the hand, drawn over the body. */
function drawArm(ctx, { cloth, skin, shade, wear }, shoulder, elbow, hand) {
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

const TUG = 64; // ticks for one fight over a sheet
const RIP = 44; // when it tears
const TURN = 26; // ticks for one thrown ball
const PAIRS = [{ a: 0, b: 1, up: 82, start: 0 }, { a: 3, b: 4, up: 90, start: 30 }];
const TARGETS = [0, 3, 1, 4];
const THROWER = 2;

/** Builds the picture, w by h dots, with the group between left and left + width. */
export function createPoster(w, h, left, width) {
  const back = wall(w, h);
  const middles = seats(left, width);
  const step = width / CAST.length;
  // Piles in front of the gaps between people, and low ones at the feet: [middle, width, height]
  const piles = [[0.1, 36, 46], [1, 36, 34], [1.95, 34, 14], [3.05, 36, 22], [4, 36, 42], [4.9, 36, 30]]
    .map(([at, wide, tall], i) => ({ x: Math.round(left + step * at - wide / 2 - 4), y: h - tall, art: pile(wide, tall, i) }));
  const sheets = [sheet(false), sheet(true)];
  const things = { star: star(), ball: ball(), whole: prize(0), left: prize(-1), right: prize(1) };

  return {
    draw(ctx, tick) {
      const put = (art, x, y) => ctx.drawImage(art, Math.round(x - art.width / 2), Math.round(y - art.height / 2));
      ctx.drawImage(back, 0, 0);
      for (let i = 0; i < 7; i += 1) { // paper falls behind everyone
        const fall = (tick * 1.5 + i * 47) % (h + 40);
        put(sheets[Math.floor(fall / 12 + i) % 2], left + ((i * 71) % width) + Math.sin(fall / 14 + i) * 9, fall - 12);
      }

      const tugs = PAIRS.map((pair) => {
        const t = (tick + pair.start) % TUG;
        const torn = t >= RIP;
        return { ...pair, t, torn, pull: torn ? 0 : Math.round(Math.sin(t / 2.6) * (3 + t / 12)) };
      });
      const t = tick % TURN;
      const target = TARGETS[Math.floor(tick / TURN) % TARGETS.length];
      const side = target > THROWER ? 1 : -1;

      const at = CAST.map(({ up }, i) => {
        const tug = tugs.find(({ a, b }) => a === i || b === i);
        const away = tug?.a === i ? -1 : 1;
        const shift = !tug ? 0 : tug.torn ? (tug.t < RIP + 6 ? away * 3 : 0) : Math.round(tug.pull * 0.5); // they fall back when it tears
        return { x: middles[i] + shift, y: h - up + ((tick + i * 7) % 12 < 6 ? 0 : 1) };
      });
      const person = (i) => {
        const time = (tick + i * 19) % 53;
        const hit = i === target && t >= 19;
        const arm = i === THROWER && t < 10 ? -side : 0; // the far arm goes up, then the ball leaves from that hand
        ctx.drawImage(picture(i, hit ? 'ouch' : time < 2 ? 'closed' : 'open', arm), at[i].x - PORTRAIT.mid, at[i].y);
      };

      for (const { a, b, up, torn, pull, t: time } of tugs) {
        person(a);
        person(b);
        const middle = (middles[a] + middles[b]) / 2 + pull;
        const apart = torn ? 11 : 0;
        const y = h - up - (torn ? 5 : 0);
        if (torn) {
          put(things.left, middle - apart, y);
          put(things.right, middle + apart, y);
          ctx.fillStyle = PAPER.page;
          for (let n = 0; n < 7; n += 1) ctx.fillRect(Math.round(middle + (n - 3) * 5), Math.round(y - 8 + (time - RIP) * (1.6 + (n % 3) * 0.7)), 3, 2); // scraps
          if (time < RIP + 4) put(things.star, middle, y);
        } else put(things.whole, middle, y);
        for (const [i, way] of [[a, -1], [b, 1]]) { // each holds on with the far arm
          const wide = CAST[i].woman ? 21 : 27;
          drawArm(ctx, CAST[i], { x: at[i].x + way * wide, y: at[i].y + 73 }, { x: at[i].x + way * (wide + 1), y: y + 15 }, { x: middle + way * (apart + 22), y: y + 3 });
        }
      }
      person(THROWER); // in front
      piles.forEach(({ x, y, art }) => ctx.drawImage(art, x, y));

      const from = { x: middles[THROWER] - side * 32, y: at[THROWER].y + 15 };
      const to = { x: at[target].x - side * 17, y: at[target].y + 22 };
      const part = Math.max(0, (t - 8) / 11);
      if (t < 19) put(things.ball, from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part - Math.sin(part * Math.PI) * 26);
      else if (t < 22) put(things.star, to.x - side * 3, to.y);
    },
  };
}
