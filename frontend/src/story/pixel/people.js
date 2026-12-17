// People are drawn from a seed, so each employee always looks the same on every screen.
import { createGrid } from './grid.js';
import { P } from './palette.js';

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Style choices only. They carry no information about the person. */
export function looksOf(id) {
  const h = hash(id);
  return {
    skin: [P.tan, P.wood][h % 2],
    hair: [P.ink, P.umber, P.navy][(h >>> 3) % 3],
    style: (h >>> 6) % 4, // 0 short, 1 side parting, 2 long, 3 bun
    shirt: [P.blue, P.green, P.slate, P.yellow, P.red][(h >>> 9) % 5],
    glasses: (h >>> 13) % 3 === 0,
  };
}

/**
 * A 16 by 24 standing figure.
 * @param {'down'|'up'|'side'} facing side means facing right
 * @param {0|1|2} step 0 stands, 1 and 2 are the two walking frames
 */
export function figure({ skin, hair, style, shirt, glasses, hat }, facing = 'down', step = 0) {
  const g = createGrid(16, 24);
  const [left, right] = [[0, 0], [2, 0], [0, 2]][step];
  g.rect(5, 18, 3, 5 - left, P.navy).rect(8, 18, 3, 5 - right, P.navy);
  g.rect(5, 22 - left, 3, 1, P.ink).rect(8, 22 - right, 3, 1, P.ink);
  g.rect(4, 11, 8, 8, shirt);
  if (facing === 'side') g.rect(7, 12, 2, 5, P.ink).rect(7, 16, 2, 1, skin);
  else g.rect(3, 12, 1, 5, shirt).rect(12, 12, 1, 5, shirt).rect(3, 17, 1, 1, skin).rect(12, 17, 1, 1, skin);
  g.rect(4, 3, 8, 8, skin);
  if (facing === 'up') g.rect(4, 2, 8, 8, hair);
  else if (facing === 'side') g.rect(4, 2, 8, 3, hair).rect(4, 4, 3, 5, hair).rect(10, 6, 1, 2, P.ink);
  else {
    g.rect(4, 2, 8, 3, hair).rect(6, 6, 1, 2, P.ink).rect(9, 6, 1, 2, P.ink);
    if (style === 1) g.rect(4, 5, 3, 1, hair);
    if (glasses) g.rect(5, 6, 6, 1, P.ink);
  }
  if (style === 2) g.rect(3, 4, 1, 8, hair).rect(facing === 'side' ? 3 : 12, 4, 1, 8, hair);
  if (style === 3) g.rect(6, 0, 4, 2, hair);
  if (hat) {
    g.rect(2, 4, 12, 1, P.ink).rect(5, 0, 6, 4, P.umber).rect(5, 3, 6, 1, P.yellow);
    if (facing !== 'up') g.rect(7, 11, 2, 4, P.cream); // collar
  }
  return g;
}

export const DETECTIVE = { skin: P.tan, hair: P.umber, style: 0, shirt: P.wood, glasses: false, hat: true };

// Subtle character overrides so signature coworkers match their office persona in 32x32 portraits.
const PORTRAIT_OVERRIDES = {
  E001: { skin: '#e8c49a', hair: '#25263d', hairHi: '#424468', style: 1, shirt: '#f4f1e6', jacket: '#23284a', tie: '#c2303a', glasses: false },
  E002: { skin: '#ecc9a0', hair: '#7a4d2b', hairHi: '#9e6a40', style: 4, shirt: '#e0ad2b', jacket: '', tie: '#4a3525', glasses: true },
  E003: { skin: '#ecc9a0', hair: '#5a3a24', hairHi: '#7e5438', style: 1, shirt: '#d7e6f7', jacket: '', tie: '#2d3a70', glasses: false },
  E009: { skin: '#c48f60', hair: '#1d1f36', hairHi: '#383b5c', style: 0, shirt: '#d6e3da', jacket: '#3b4a5e', tie: '#2f6d49', glasses: true },
  E010: { skin: '#f0d2af', hair: '#e5bc4f', hairHi: '#f5db82', style: 3, shirt: '#f4f1e6', jacket: '#6f7c9c', tie: '', glasses: false },
  E012: { skin: '#ecc9a0', hair: '#3b2b22', hairHi: '#5a4335', style: 5, shirt: '#f4f1e6', jacket: '#2b304d', tie: '#6f7c9c', glasses: false },
  E021: { skin: '#e8c49a', hair: '#9a7a56', hairHi: '#b8966e', style: 5, shirt: '#e8e2d0', jacket: '#6b5a48', tie: '#3b45c9', glasses: false },
};

/** A 32 by 32 confessional portrait with Venetian office blinds and expressive pixel features. */
export function portrait(id, mood = 'calm', looks = looksOf(id)) {
  const ov = PORTRAIT_OVERRIDES[id] ?? {};
  const skin = ov.skin ?? looks.skin;
  const skinShade = skin === P.wood || skin === '#c48f60' ? '#96633a' : '#cfa374';
  const hair = ov.hair ?? looks.hair;
  const hairHi = ov.hairHi ?? (hair === P.ink ? '#34375c' : hair === P.umber ? '#8f5f39' : '#53578c');
  const style = ov.style ?? looks.style;
  const shirt = ov.shirt ?? looks.shirt;
  const jacket = ov.jacket ?? (looks.outfit === 'blazer' ? P.navy : looks.outfit === 'cardigan' ? P.slate : '');
  const tie = ov.tie ?? (looks.accent && looks.outfit === 'tie' ? looks.accent : '');
  const glasses = ov.glasses ?? looks.glasses;

  const g = createGrid(32, 32).rect(0, 0, 32, 32, '#f7edd4');

  // Office confessional wall + framed Venetian window blinds + faint background coworker silhouette
  g.rect(1, 2, 10, 22, '#cfc9b4').rect(2, 3, 8, 20, '#faf4e1');
  g.rect(21, 2, 10, 22, '#cfc9b4').rect(22, 3, 8, 20, '#faf4e1');
  for (let y = 4; y < 22; y += 2) {
    g.rect(2, y, 8, 1, '#e8d89c').rect(22, y, 8, 1, '#e8d89c');
  }
  // Faint background coworker silhouette in the right window pane
  g.rect(24, 13, 3, 3, '#d7cbb2').rect(23, 16, 5, 6, '#d7cbb2');
  // Wainscoting chair rail
  g.rect(0, 24, 32, 1, '#cfc9b4').rect(0, 25, 32, 7, '#ede3c8');

  // Long hair behind shoulders
  if (style === 2) g.rect(7, 8, 18, 17, hair).rect(8, 10, 1, 12, hairHi);
  if (style === 3) g.rect(12, 2, 8, 4, hair).rect(13, 3, 5, 1, hairHi);

  // Shoulders, shirt, collar, tie, jacket
  g.rect(5, 24, 22, 8, shirt).rect(6, 23, 20, 2, shirt);
  if (jacket) {
    g.rect(5, 24, 7, 8, jacket).rect(20, 24, 7, 8, jacket);
    g.rect(6, 23, 5, 2, jacket).rect(21, 23, 5, 2, jacket);
  }
  // Collar & neck
  g.rect(13, 20, 6, 4, skinShade).rect(14, 20, 4, 3, skin);
  g.rect(12, 23, 2, 2, '#fffdf6').rect(18, 23, 2, 2, '#fffdf6');
  g.rect(13, 24, 6, 8, '#fffdf6');
  if (tie) {
    g.rect(15, 24, 2, 8, tie).rect(14, 24, 4, 2, tie);
  } else {
    g.rect(14, 24, 4, 2, shirt);
  }

  // Head & ears
  g.rect(8, 12, 2, 4, skinShade).rect(22, 12, 2, 4, skinShade);
  g.rect(9, 7, 14, 14, skin);
  g.rect(10, 19, 12, 2, skinShade);
  g.rect(10, 20, 12, 1, skin);

  // Hair styles (0 short, 1 side parting, 2 long, 3 bun, 4 middle part, 5 thinning top)
  if (style === 5) {
    g.rect(9, 6, 14, 2, hair).rect(12, 6, 8, 1, skin).rect(9, 8, 2, 4, hair).rect(21, 8, 2, 4, hair);
  } else {
    g.rect(9, 5, 14, 4, hair).rect(11, 6, 9, 1, hairHi);
    g.rect(8, 7, 2, 5, hair).rect(22, 7, 2, 5, hair);
    if (style === 1) g.rect(10, 8, 7, 2, hair).rect(11, 9, 3, 1, hairHi);
    if (style === 4) g.rect(10, 8, 5, 2, hair).rect(17, 8, 5, 2, hair).rect(15, 7, 2, 2, skin);
  }

  // Eyes with white sclera + dark pupil
  g.rect(11, 13, 3, 2, '#ffffff').rect(18, 13, 3, 2, '#ffffff');
  g.rect(12, 13, 2, 2, P.ink).rect(19, 13, 2, 2, P.ink);

  // Subtle nose bridge & cheek shading
  g.rect(15, 13, 1, 3, skinShade).rect(16, 16, 1, 1, skinShade);

  // Expressive eyebrows + mouth by mood
  if (mood === 'angry') {
    g.rect(11, 11, 2, 1, P.ink).rect(13, 12, 2, 1, P.ink);
    g.rect(19, 11, 2, 1, P.ink).rect(17, 12, 2, 1, P.ink);
    g.rect(13, 18, 6, 1, '#9c3a3a').rect(14, 19, 4, 1, '#7a2525');
  } else if (mood === 'nervous') {
    g.rect(11, 11, 3, 1, P.ink).rect(18, 11, 3, 1, P.ink);
    g.rect(22, 10, 1, 3, '#8fb4ea').rect(22, 12, 1, 1, '#ffffff'); // sweat bead
    g.rect(13, 18, 2, 1, '#a94a4a').rect(15, 17, 2, 1, '#a94a4a').rect(17, 18, 2, 1, '#a94a4a');
  } else if (mood === 'cooperative') {
    g.rect(11, 11, 3, 1, P.ink).rect(18, 11, 3, 1, P.ink);
    g.rect(12, 17, 1, 1, '#a94a4a').rect(13, 18, 6, 1, '#a94a4a').rect(19, 17, 1, 1, '#a94a4a');
  } else {
    g.rect(11, 12, 3, 1, P.ink).rect(18, 12, 3, 1, P.ink);
    g.rect(13, 18, 6, 1, '#a94a4a');
  }

  // Square glasses frame
  if (glasses) {
    g.rect(10, 12, 5, 1, P.ink).rect(17, 12, 5, 1, P.ink).rect(15, 13, 2, 1, P.ink);
    g.rect(10, 12, 1, 4, P.ink).rect(14, 12, 1, 4, P.ink);
    g.rect(17, 12, 1, 4, P.ink).rect(21, 12, 1, 4, P.ink);
    g.rect(10, 15, 5, 1, P.ink).rect(17, 15, 5, 1, P.ink);
  }

  return g;
}
