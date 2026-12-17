// The picture behind Operation Paper Cut: five people between piles of paper, in front of a wall of boxes. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { angryPortrait, edged, PALE, PORTRAIT, portrait } from './portrait.js';

// From left to right. up: how high the top of the picture is, counted from the bottom edge.
export const CAST = [
  { ...PALE, up: 168, hair: 'messy', hairColour: '#2a2224', wear: 'suit', cloth: '#5d5654', tie: '#2f4480', tie2: '#8ea6d8', eye: '#3c2a20' },
  { ...PALE, up: 157, woman: true, hair: 'curls', hairColour: '#95603a', wear: 'blouse', cloth: '#a9c8e6', stripes: '#8fb2d6', eye: '#4d7a5a' },
  { ...PALE, up: 124, hair: 'messy', hairColour: '#80552f', wear: 'shirt', cloth: '#a6c6ea', tie: '#272b45', seated: true, legs: '#2c3150', eye: '#4d7a5a' },
  { angry: true, up: 172 },
  { ...PALE, up: 182, hair: 'short', hairColour: '#35261f', wear: 'suit', cloth: '#343a4f', tie: '#4c55a8', folded: true, eye: '#4d7a5a' },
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

// Each picture is drawn once, the first time it is needed.
const kept = new Map();
function picture(i, eyes) {
  const key = `${i} ${eyes}`;
  if (!kept.has(key)) kept.set(key, toCanvas(CAST[i].angry ? angryPortrait({ eyes, height: TALL }) : portrait(CAST[i], { eyes, height: TALL })));
  return kept.get(key);
}

/** Builds the picture, w by h dots, with the group between left and left + width. */
export function createPoster(w, h, left, width) {
  const back = wall(w, h);
  const middles = seats(left, width);
  const step = width / CAST.length;
  // Piles in front of the gaps between people, and low ones at the feet: [middle, width, height]
  const piles = [[0.1, 36, 46], [1, 36, 34], [1.95, 34, 14], [3.05, 36, 22], [4, 36, 42], [4.9, 36, 30]]
    .map(([at, wide, tall], i) => ({ x: Math.round(left + step * at - wide / 2 - 4), y: h - tall, art: pile(wide, tall, i) }));
  const sheets = [sheet(false), sheet(true)];

  return {
    draw(ctx, tick) {
      ctx.drawImage(back, 0, 0);
      for (let i = 0; i < 5; i += 1) { // paper falls behind everyone
        const fall = (tick * 1.5 + i * 61) % (h + 40);
        const x = left + ((i * 71) % width) + Math.sin(fall / 14 + i) * 9;
        ctx.drawImage(sheets[Math.floor(fall / 12 + i) % 2], Math.round(x), Math.round(fall - 20));
      }
      for (const i of [0, 1, 3, 4, 2]) { // the seated man is in front
        const time = (tick + i * 19) % 53;
        const eyes = time === 0 || time === 3 ? 'half' : time < 3 ? 'closed' : 'open';
        const breathe = (tick + i * 7) % 30 < 15 ? 0 : 1;
        ctx.drawImage(picture(i, eyes), middles[i] - PORTRAIT.mid, h - CAST[i].up + breathe);
      }
      piles.forEach(({ x, y, art }) => ctx.drawImage(art, x, y));
    },
  };
}
