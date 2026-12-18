// The cast for the opening cutscenes, built on the game's own portrait(). To change how someone looks, edit their line in CHARS.
import { createGrid } from './grid.js';
import { portrait, PALE, TAN, BROWN, edged } from './portrait.js';

export const CHARS = {
  dwight: { ...PALE, hair: 'short', hairColour: '#7a4d2b', wear: 'shirt', cloth: '#d9a52e', tie: '#4a3525', tie2: '#7a5c42', eye: '#4d6a7a', glasses: true, part: true },
  jim: { ...PALE, hair: 'messy', hairColour: '#5a3a24', wear: 'shirt', cloth: '#dce9f7', tie: '#2c3d75', eye: '#4d6a4a' },
  stanley: { ...BROWN, hair: 'thin', hairColour: '#3a2c28', wear: 'suit', cloth: '#6b5a48', tie: '#b8343a', moustache: true, wide: true, old: true, glasses: true },
  michael: { ...PALE, hair: 'short', hairColour: '#2d2320', wear: 'suit', cloth: '#3b3d45', tie: '#3a3d4a', eye: '#5d7a8a', stripes: '#54586a', shirt: '#a9c4f2', dots: '#8a93a8', dots2: '#6f86c8' },
  pam: { ...PALE, woman: true, hair: 'curls', hairColour: '#96422c', wear: 'blouse', cloth: '#8e2b45', eye: '#4d7a5a' },
  jimWork: { ...PALE, hair: 'messy', hairColour: '#4a2f1e', wear: 'shirt', cloth: '#f4f1e6', tie: '#1f2030', eye: '#4d6a4a' },
  // The rest of the office, for the Case Closed finale
  kevin: { ...PALE, hair: 'thin', hairColour: '#8a6a48', wear: 'shirt', cloth: '#c3d0b4', tie: '#7a5230', eye: '#5b4a3a', wide: true },
  angela: { ...PALE, woman: true, hair: 'bob', hairColour: '#e3c46e', wear: 'knit', cloth: '#efe3c8', eye: '#4d6a7a' },
  oscar: { ...TAN, hair: 'short', hairColour: '#1e1612', wear: 'shirt', cloth: '#bccbe0', tie: '#5a3a6a', eye: '#3b2a1e' },
  andy: { ...PALE, hair: 'short', hairColour: '#7a5a3a', wear: 'knit', cloth: '#b23a3a', eye: '#4d6a7a' },
  creed: { ...PALE, hair: 'thin', hairColour: '#e2ded6', wear: 'shirt', cloth: '#a8b4a0', tie: '#5a5a4a', eye: '#5d6a6a', old: true },
  meredith: { ...PALE, woman: true, hair: 'bob', hairColour: '#c4532c', wear: 'blouse', cloth: '#5a8a6a', eye: '#4d6a5a', old: true },
  kelly: { ...TAN, woman: true, hair: 'long', hairColour: '#1a1210', wear: 'blouse', cloth: '#e0508c', eye: '#3b2a1e' },
  ryan: { ...PALE, hair: 'messy', hairColour: '#241a14', wear: 'suit', cloth: '#26272e', tie: '#26272e', eye: '#4d5a6a' },
  phyllis: { ...PALE, woman: true, hair: 'bob', hairColour: '#a8683e', wear: 'knit', cloth: '#8ea0cf', eye: '#4d6a5a', old: true },
  darryl: { ...BROWN, hair: 'short', hairColour: '#140e0a', wear: 'shirt', cloth: '#6a7c9a', eye: '#2b1d14' },
  toby: { ...PALE, hair: 'thin', hairColour: '#6a5040', wear: 'shirt', cloth: '#d8d0b8', tie: '#4a5a7a', eye: '#5d6a5a' },
};
const M = 44;

/** mouth: null (as drawn), 'talk', 'shout', 'smile', 'laugh'. */
export function face(name, { eyes = 'open', gaze = 0, mood = 'calm', mouth = null, arm = 0, height = 140 } = {}) {
  const look = CHARS[name];
  const g = portrait(look, { eyes: mouth === 'laugh' ? 'closed' : eyes, look: gaze, mood, arm, height });
  const { skin, shade, dark } = look;
  if (look.part) g.rect(M, 5, 1, 11, skin).rect(M - 1, 14, 3, 3, skin);
  if (look.glasses) {
    for (const x of [M - 12, M + 2]) g.rect(x, 26, 11, 1, '#4a4038').rect(x, 35, 11, 1, '#4a4038').rect(x, 26, 1, 10, '#4a4038').rect(x + 10, 26, 1, 10, '#4a4038');
    g.rect(M - 1, 29, 3, 1, '#4a4038');
  }
  if (mouth) {
    g.rect(M - 8, 42, 16, 8, skin);
    if (mouth === 'talk') g.rect(M - 4, 43, 8, 4, '#5c2420').rect(M - 3, 43, 6, 1, '#f7f4ea').rect(M - 3, 47, 6, 1, '#bd7a68');
    if (mouth === 'shout') g.rect(M - 6, 41, 12, 9, '#5c2420').rect(M - 5, 41, 10, 2, '#f7f4ea').rect(M - 3, 47, 6, 2, '#b5504c');
    if (mouth === 'smile') g.rect(M - 5, 45, 10, 1, dark).rect(M - 6, 44, 1, 1, dark).rect(M + 5, 44, 1, 1, dark).rect(M - 3, 46, 6, 1, shade);
    if (mouth === 'laugh') {
      g.rect(M - 6, 43, 12, 6, '#5c2420').rect(M - 5, 43, 10, 2, '#f7f4ea');
      for (const x of [M - 10, M + 4]) g.rect(x - 1, 27, 9, 8, skin).rect(x, 31, 2, 1, dark).rect(x + 2, 30, 2, 1, dark).rect(x + 4, 31, 2, 1, dark);
    }
  }
  if (look.moustache && mouth) g.rect(M - 6, 41, 12, 2, '#2a201d');
  return edged(g);
}

/** Someone seen from behind: hair, neck and shoulders. */
export function back(name) {
  const look = CHARS[name];
  const g = createGrid(88, 140);
  const row = (y, half, c, tall = 1) => g.rect(M - half, y, half * 2, tall, c);
  [[58, 14], [61, 22], [64, 28], [68, 33], [74, 35]].forEach(([y, half]) => row(y, half, look.cloth, 140 - y));
  g.rect(M, 66, 1, 74, '#b2c8e0').rect(M - 26, 80, 1, 60, '#b2c8e0').rect(M + 25, 80, 1, 60, '#b2c8e0');
  row(48, 8, look.shade, 12);
  g.rect(M - 17, 28, 4, 10, look.shade).rect(M + 13, 28, 4, 10, look.shade);
  row(6, 11, look.hairColour, 4); row(10, 15, look.hairColour, 36); row(46, 12, look.hairColour, 4); row(50, 8, look.hairColour, 3);
  if (look.woman) { row(46, 18, look.hairColour, 26); row(72, 13, look.hairColour, 4); for (let x = -15; x <= 14; x += 6) g.rect(M + x, 40 + ((x + 15) % 7), 2, 26, '#66281a'); }
  g.rect(M - 8, 9, 10, 2, '#7e5438').rect(M + 3, 16, 7, 2, '#7e5438').rect(M - 10, 24, 6, 2, '#7e5438').rect(M - 18, 14, 3, 12, look.hairColour).rect(M + 15, 14, 3, 14, look.hairColour);
  return edged(g);
}
