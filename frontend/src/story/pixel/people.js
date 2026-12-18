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
export const PORTRAIT_OVERRIDES = {
  E001: { skin: '#e8c49a', hair: '#25263d', hairHi: '#424468', style: 1, shirt: '#f4f1e6', jacket: '#23284a', tie: '#c2303a', glasses: false },
  E002: { skin: '#ecc9a0', hair: '#7a4d2b', hairHi: '#9e6a40', style: 4, shirt: '#e0ad2b', jacket: '', tie: '#4a3525', glasses: true },
  E003: { skin: '#ecc9a0', hair: '#5a3a24', hairHi: '#7e5438', style: 1, shirt: '#d7e6f7', jacket: '', tie: '#2d3a70', glasses: false },
  E007: { skin: '#e8c49a', hair: '#1d1f36', hairHi: '#383b5c', style: 1, shirt: '#f4f1e6', jacket: '#2d3352', tie: '#3b45c9', glasses: false },
  E008: { skin: '#e6b98e', hair: '#33241f', hairHi: '#5a4036', style: 2, shirt: '#f4f1e6', jacket: '#4a5f7a', tie: '', glasses: false },
  E009: { skin: '#c48f60', hair: '#1d1f36', hairHi: '#383b5c', style: 0, shirt: '#d6e3da', jacket: '#3b4a5e', tie: '#2f6d49', glasses: true },
  E010: { skin: '#f0d2af', hair: '#e5bc4f', hairHi: '#f5db82', style: 3, shirt: '#f4f1e6', jacket: '#6f7c9c', tie: '', glasses: false },
  E011: { skin: '#e8c49a', hair: '#b8b2a6', hairHi: '#d8d2c7', style: 5, shirt: '#e6dfd3', jacket: '#4a433d', tie: '#6b4426', glasses: false },
  E012: { skin: '#ecc9a0', hair: '#3b2b22', hairHi: '#5a4335', style: 5, shirt: '#f4f1e6', jacket: '#2b304d', tie: '#6f7c9c', glasses: false },
  E016: { skin: '#f0d2af', hair: '#96472c', hairHi: '#ba6142', style: 2, shirt: '#fffdf6', jacket: '#c48086', tie: '', glasses: false },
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

  const g = createGrid(32, 32).rect(0, 0, 32, 32, '#fdeeb0');

  // Office confessional wall + framed Venetian window blinds + faint background coworker silhouette
  g.rect(1, 2, 10, 22, '#c9a046').rect(2, 3, 8, 20, '#f3dd8e');
  g.rect(21, 2, 10, 22, '#c9a046').rect(22, 3, 8, 20, '#f3dd8e');
  for (let y = 4; y < 22; y += 2) {
    g.rect(2, y, 8, 1, '#fff9e0').rect(22, y, 8, 1, '#fff9e0');
  }
  // Faint background coworker silhouette in the right window pane
  g.rect(24, 13, 3, 3, '#d7cbb2').rect(23, 16, 5, 6, '#d7cbb2');
  // Wainscoting chair rail
  g.rect(0, 24, 32, 1, '#c9a046').rect(0, 25, 32, 7, '#f2cf6f');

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


/**
 * Detailed 72x92 Office-style confessional pixel portrait matching suspiciousFace.js proportions.
 */
export function detailedPortrait(id, mood = 'calm', spec = {}, { backdrop = true } = {}) {
  const looks = { ...looksOf(id), ...spec };
  const ov = PORTRAIT_OVERRIDES[id] ?? {};
  const skin = ov.skin ?? looks.skin ?? '#e8bd98';
  const skinShade = skin === P.wood || skin === '#c48f60' ? '#9c683f' : '#cf9873';
  const skinDark = skin === P.wood || skin === '#c48f60' ? '#784c2b' : '#a86f50';
  const hair = ov.hair ?? looks.hair ?? '#5d4030';
  const hairDark = hair === P.ink ? '#111226' : hair === '#e6c067' ? '#b8913a' : '#432d22';
  const hairLight = ov.hairHi ?? (hair === P.ink ? '#36395f' : hair === '#e6c067' ? '#f5da8c' : '#7a5740');
  const style = ov.style ?? looks.style ?? 0;
  const shirt = ov.shirt ?? looks.shirt ?? '#b98f35';
  const shirtDark = '#785a1c';
  const suit = ov.jacket ?? (id === 'E002' ? '#4b4340' : '#3d425c');
  const hasSuit = Boolean(suit);
  const shirtShade = id === 'E003' ? '#adc5e0' : '#b88920';
  const suitDark = '#26283a';
  const suitLight = '#5d627d';
  const tie = ov.tie ?? (looks.accent && looks.outfit === 'tie' ? looks.accent : '#5a3426');
  const glasses = ov.glasses ?? looks.glasses ?? false;

  const g = createGrid(72, 92);
  const row = (y, half, colour, h = 1) => g.rect(36 - half, y, half * 2, h, colour);

  // Warm Office background + Venetian window blinds; left out when the person stands in a scene
  if (backdrop) {
    g.rect(0, 0, 72, 92, '#fdeeb0');
    for (const wx of [3, 45]) {
      g.rect(wx, 4, 24, 52, '#c9a046').rect(wx + 2, 6, 20, 48, '#f3dd8e');
      for (let y = 7; y < 53; y += 3) g.rect(wx + 2, y, 20, 2, '#fff9e0');
    }
  }

  // Long hair behind shoulders
  if (style === 2) g.rect(18, 18, 36, 46, hair).rect(20, 22, 2, 36, hairLight);
  if (style === 3) row(3, 8, hair, 5);

  // Suit shoulders & shirt V-neck (or full dress shirt when the person wears no jacket)
  const torsoColour = hasSuit ? suit : shirt;
  [[60, 13], [61, 17], [62, 21], [63, 24], [64, 27], [65, 29], [66, 31], [68, 32], [71, 33], [75, 34], [81, 35]].forEach(([y, half]) => row(y, half, torsoColour, 92 - y));
  if (hasSuit) {
    g.rect(10, 78, 1, 14, suitDark).rect(61, 78, 1, 14, suitDark);

    for (let y = 56; y < 92; y += 1) row(y, Math.max(0, Math.round(12 - (y - 56) * 0.28)), shirt);
    for (let y = 58; y < 92; y += 1) {
      const inner = Math.round(12 - (y - 56) * 0.28);
      const wide = y < 76 ? 3 + Math.round((y - 58) * 0.22) : Math.max(2, 8 - Math.round((y - 76) * 0.4));
      g.rect(36 - inner - wide, y, wide, 1, suitLight).rect(36 + inner, y, wide, 1, suitLight);
      g.rect(36 - inner - 1, y, 1, 1, suitDark).rect(36 + inner, y, 1, 1, suitDark);
    }
  } else {
    g.rect(10, 78, 1, 14, shirtShade).rect(61, 78, 1, 14, shirtShade);
    g.rect(35, 64, 2, 28, shirtShade);
  }

  // Neck, collar, and patterned tie
  row(50, 8, skinShade, 8);
  row(50, 8, skinDark, 2);
  for (let i = 0; i < 7; i += 1) {
    g.rect(27 + i, 54 + i, 3, 3, shirt).rect(42 - i, 54 + i, 3, 3, shirt);
    g.rect(27 + i, 57 + i, 3, 1, shirtDark).rect(42 - i, 57 + i, 3, 1, shirtDark);
  }
  row(59, 3, tie, 5);
  for (let y = 64; y < 92; y += 1) {
    const half = Math.min(5, 2 + Math.floor((y - 62) / 5));
    row(y, half, tie);
    for (let x = 36 - half; x < 36 + half; x += 1) {
      if ((y + Math.abs(((x + 40) % 6) - 3)) % 6 === 0) g.rect(x, y, 1, 1, '#f7f4ea');
    }
  }

  // Ears and head
  g.rect(19, 30, 3, 9, skinShade).rect(50, 30, 3, 9, skinShade).rect(20, 32, 1, 5, skinDark).rect(51, 32, 1, 5, skinDark);
  row(12, 14, skin, 30);
  [[42, 14], [43, 13], [45, 12], [47, 11], [49, 9], [51, 7]].forEach(([y, half]) => row(y, half, skin, 2));
  g.rect(22, 38, 1, 5, skinShade).rect(49, 38, 1, 5, skinShade);
  row(52, 6, skinShade);

  // Detailed hair
  if (style === 5) {
    row(6, 12, hair, 2);
    g.rect(26, 6, 20, 2, skin).rect(20, 10, 4, 16, hair).rect(48, 10, 4, 16, hair);
  } else {
    [[4, 8], [5, 11], [6, 13], [7, 14], [8, 15]].forEach(([y, half]) => row(y, half, hair));
    row(9, 16, hair, 5);
    g.rect(20, 14, 4, 14, hair).rect(48, 14, 4, 14, hair).rect(20, 25, 2, 5, hairDark).rect(50, 25, 2, 5, hairDark);
    if (style === 1 || style === 4) {
      g.rect(24, 14, 8, 2, hair).rect(24, 16, 4, 2, hair).rect(40, 14, 8, 1, hair).rect(44, 15, 4, 3, hair);
    }
    g.rect(30, 5, 12, 1, hairLight).rect(32, 8, 11, 1, hairLight).rect(23, 9, 4, 1, hairLight);
  }

  // Forehead line and mood-expressive eyebrows
  g.rect(32, 20, 8, 1, skinShade);
  if (mood === 'angry') {
    g.rect(25, 24, 5, 1, hairDark).rect(30, 25, 4, 1, hairDark);
    g.rect(42, 24, 5, 1, hairDark).rect(38, 25, 4, 1, hairDark);
  } else if (mood === 'nervous') {
    g.rect(26, 24, 7, 1, hairDark).rect(39, 24, 7, 1, hairDark);
    g.rect(51, 20, 2, 4, '#8fb4ea').rect(51, 23, 1, 1, '#ffffff');
  } else if (mood === 'shocked') {
    g.rect(25, 22, 8, 1, hairDark).rect(39, 22, 8, 1, hairDark);
    g.rect(51, 20, 2, 4, '#8fb4ea').rect(51, 23, 1, 1, '#ffffff');
  } else {
    g.rect(25, 25, 8, 1, hairDark).rect(39, 25, 8, 1, hairDark);
  }

  // Eyes with white sclera, iris, dark pupil, and eyelid shading
  for (const x of [26, 40]) {
    g.rect(x, 29, 6, 4, '#f7f4ea').rect(x + 2, 29, 2, 4, '#3f6f9c').rect(x + 2, 30, 2, 2, P.ink).rect(x, 28, 6, 1, skinDark);
  }

  // Thin metal glasses frames
  if (glasses) {
    for (const x of [23, 38]) {
      g.rect(x, 27, 11, 1, '#8d8674').rect(x, 35, 11, 1, '#8d8674');
      g.rect(x, 28, 1, 7, '#8d8674').rect(x + 10, 28, 1, 7, '#8d8674').rect(x + 8, 29, 1, 1, '#f7f4ea');
    }
    g.rect(34, 29, 4, 1, '#8d8674').rect(21, 29, 2, 1, '#8d8674').rect(49, 29, 2, 1, '#8d8674');
  }

  // Nose and expressive mouth
  g.rect(37, 31, 1, 8, skinShade).rect(33, 39, 6, 1, skinShade).rect(33, 40, 1, 1, skinDark).rect(38, 40, 1, 1, skinDark);
  if (mood === 'cooperative') {
    g.rect(30, 44, 1, 1, skinDark).rect(41, 44, 1, 1, skinDark);
    g.rect(31, 45, 10, 1, skinDark).rect(32, 46, 8, 1, '#b56a58');
  } else if (mood === 'nervous') {
    g.rect(31, 45, 3, 1, skinDark).rect(34, 44, 4, 1, skinDark).rect(38, 45, 3, 1, skinDark);
  } else if (mood === 'angry') {
    g.rect(30, 46, 1, 1, skinDark).rect(41, 46, 1, 1, skinDark).rect(31, 45, 10, 1, skinDark);
  } else if (mood === 'shocked') {
    g.box(32, 43, 8, 6, '#5c1f1f', skinDark).rect(34, 44, 4, 1, '#f7f4ea');
  } else {
    g.rect(31, 45, 10, 1, skinDark).rect(32, 46, 8, 1, '#b56a58').rect(34, 49, 4, 1, skinShade);
  }

  return g;
}
