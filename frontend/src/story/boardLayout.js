// Positions on the corkboard, in CSS pixels. Kept apart from React so it can be tested.
export const CARD = { w: 176, h: 120 };
const GAP = 6;

export const clampTo = ({ w, h }, { x, y }) => ({
  x: Math.round(Math.max(4, Math.min(x, w - CARD.w - 4))),
  y: Math.round(Math.max(10, Math.min(y, h - CARD.h - 4))),
});

const overlaps = (a, b) => Math.abs(a.x - b.x) < CARD.w && Math.abs(a.y - b.y) < CARD.h;

/** The first free place, left to right and top to bottom. When the board is full, cards stack with a small shift. */
export function freeSpot(size, pins) {
  for (let y = 14; y + CARD.h <= size.h; y += CARD.h + GAP) {
    for (let x = 4; x + CARD.w <= size.w; x += CARD.w + GAP) {
      if (!pins.some((p) => overlaps(p, { x, y }))) return { x, y };
    }
  }
  return clampTo(size, { x: 20 + (pins.length % 8) * 22, y: 24 + (pins.length % 8) * 22 });
}

/** Adds the string between two cards, or removes it when it is already there. */
export function toggleString(strings, a, b) {
  if (a === b) return strings;
  const same = ([p, q]) => (p === a && q === b) || (p === b && q === a);
  return strings.some(same) ? strings.filter((s) => !same(s)) : [...strings, [a, b]];
}
