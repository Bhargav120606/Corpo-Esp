// Detailed 26x36 shaded RPG-style pixel-art characters for the playable Office room,
// matching the outlined cel-shaded 3/4 proportions of the reference art while preserving The Office cast look.
import { createGrid, toCanvas } from './grid.js';
import { P } from './palette.js';

export const OFFICE_FRAME = { w: 26, h: 36 };
export const OFFICE_FACINGS = ['down', 'left', 'right', 'up'];

// Two idle breathing frames (0, 1) + two stride walking frames (2, 3)
const IDLE_FRAMES = [0, 1];
const WALK_FRAMES = [2, 3];
const TOTAL_STEPS = 4;

const SPECS = {
  E001: {
    name: 'Michael',
    skin: '#f0c79e', skinShade: '#cf9a6e', skinHi: '#f8dfc2',
    hair: '#2a2738', hairHi: '#4a4563', hairShade: '#1a1826', hairStyle: 'parted',
    shirt: '#f6f3ea', shirtShade: '#dcd5c3',
    jacket: '#2b345c', jacketHi: '#414d80', jacketShade: '#1d2342',
    tie: '#c4323b', pants: '#23284a', pantsShade: '#171b33',
    shoes: '#4b2e1e', shoesHi: '#754a32',
    glasses: false, prop: 'mug',
  },
  E002: {
    name: 'Dwight',
    skin: '#f0c79e', skinShade: '#ce976b', skinHi: '#f9e1c4',
    hair: '#875731', hairHi: '#ad7444', hairShade: '#5d391e', hairStyle: 'center',
    shirt: '#e3b02f', shirtShade: '#ba8919',
    jacket: '', jacketHi: '', jacketShade: '',
    tie: '#5a3a22', pants: '#4d4136', pantsShade: '#352b23',
    shoes: '#3f281a', shoesHi: '#64422c',
    glasses: true, prop: 'clipboard',
  },
  E003: {
    name: 'Jim',
    skin: '#f2cba2', skinShade: '#d09b6e', skinHi: '#fae2c7',
    hair: '#603b25', hairHi: '#8a583b', hairShade: '#422616', hairStyle: 'tousled',
    shirt: '#dce9f7', shirtShade: '#b2c8e0',
    jacket: '', jacketHi: '', jacketShade: '',
    tie: '#2c3d75', pants: '#323d59', pantsShade: '#21283d',
    shoes: '#523423', shoesHi: '#7d5239',
    glasses: false, prop: 'coffee',
  },
  E007: {
    name: 'Ryan',
    skin: '#ebc096', skinShade: '#c69063', skinHi: '#f6d8b8',
    hair: '#202236', hairHi: '#3d4163', hairShade: '#141524', hairStyle: 'styled',
    shirt: '#4d5775', shirtShade: '#343c54',
    jacket: '#25293e', jacketHi: '#3b4161', jacketShade: '#181a29',
    tie: '', pants: '#272b3d', pantsShade: '#181b29',
    shoes: '#2d2424', shoesHi: '#524444',
    glasses: false, prop: 'phone',
  },
  E016: {
    name: 'Pam',
    skin: '#f4cfb0', skinShade: '#d49f77', skinHi: '#fbe5d1',
    hair: '#96422c', hairHi: '#be5c41', hairShade: '#66281a', hairStyle: 'long',
    shirt: '#fffdf6', shirtShade: '#e3dac7',
    jacket: '#c47d86', jacketHi: '#dc99a1', jacketShade: '#965660',
    tie: '', pants: '#363b57', pantsShade: '#24283d',
    shoes: '#5c3a27', shoesHi: '#87583e',
    glasses: false, prop: 'tablet',
  },
};

function outline(g) {
  const edge = createGrid(g.w, g.h);
  const filled = (x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.cells[y * g.w + x];
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const c = filled(x, y) || ((filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) && P.ink);
      if (c) edge.rect(x, y, 1, 1, c);
    }
  }
  return edge;
}

/** Draw one cel-shaded 26x36 character frame. `facing`: down|up|side (right); `step`: 0..3. */
export function officeActorFrame(employeeId, facing = 'down', step = 0) {
  const s = SPECS[employeeId] ?? SPECS.E001;
  const side = facing === 'left' || facing === 'right';
  const up = facing === 'up';
  const breath = step === 1 ? 1 : 0;
  const stride = step === 2 ? -1 : step === 3 ? 1 : 0;

  const g = createGrid(OFFICE_FRAME.w, OFFICE_FRAME.h);

  // Legs + boots/shoes (y = 24..34)
  const lOff = stride === -1 ? -1 : 0;
  const rOff = stride === 1 ? -1 : 0;
  if (side) {
    const frontX = 11 + (stride > 0 ? 1 : 0);
    const backX = 10 + (stride < 0 ? -1 : 0);
    // Back leg + shoe
    g.rect(backX, 24, 3, 7 + lOff, s.pantsShade);
    g.rect(backX, 31 + lOff, 4, 3, s.shoes);
    // Front leg + shaded shoe
    g.rect(frontX, 24, 4, 7 + rOff, s.pants);
    g.rect(frontX, 24, 1, 7 + rOff, s.pantsShade);
    g.rect(frontX, 31 + rOff, 5, 3, s.shoes);
    g.rect(frontX + 2, 31 + rOff, 2, 1, s.shoesHi);
  } else {
    g.rect(9, 24, 3, 7 + lOff, s.pants);
    g.rect(9, 24, 1, 7 + lOff, s.pantsShade);
    g.rect(14, 24, 3, 7 + rOff, s.pants);
    g.rect(16, 24, 1, 7 + rOff, s.pantsShade);
    // Leather boots/shoes
    g.rect(8, 31 + lOff, 4, 3, s.shoes).rect(9, 31 + lOff, 2, 1, s.shoesHi);
    g.rect(14, 31 + rOff, 4, 3, s.shoes).rect(15, 31 + rOff, 2, 1, s.shoesHi);
  }

  // Torso, rolled/jacket sleeves, tie, and belt (y = 14..24)
  const ty = 14 + breath;
  const sleeve = s.jacket || s.shirt;
  const sleeveShade = s.jacketShade || s.shirtShade;
  const sleeveHi = s.jacketHi || s.shirt;

  if (side) {
    // 3/4 torso
    g.rect(9, ty, 8, 9 - breath, sleeve);
    g.rect(9, ty, 2, 9 - breath, sleeveShade);
    if (!up && s.jacket) g.rect(14, ty, 3, 7 - breath, s.shirt);
    if (!up && s.tie) g.rect(15, ty + 1, 1, 5, s.tie);
    // Belt + buckle
    g.rect(9, 23, 8, 1, '#5c3a21').rect(13, 23, 2, 1, '#e6bd57');
    // Arm swinging with stride
    const armX = 11 - stride;
    g.rect(armX, ty + 1, 3, 6, sleeveHi);
    g.rect(armX, ty + 4, 3, 1, sleeveShade);
    g.rect(armX, ty + 7, 3, 2, s.skin);
  } else {
    g.rect(8, ty, 10, 9 - breath, s.jacket || s.shirt);
    g.rect(8, ty, 1, 9 - breath, sleeveShade);
    g.rect(17, ty, 1, 9 - breath, sleeveShade);
    if (!up && s.jacket) {
      g.rect(11, ty, 4, 8 - breath, s.shirt);
      g.rect(11, ty, 1, 4, s.shirtShade);
    } else if (!up) {
      g.rect(10, ty + 2, 6, 1, s.shirtShade); // subtle shirt crease
    }
    if (!up && s.tie) g.rect(12, ty + 1, 2, 6, s.tie);
    // Belt + buckle
    g.rect(8, 23, 10, 1, '#5c3a21').rect(12, 23, 2, 1, '#e6bd57');
    // Left + right arms with sleeve shading & hands
    const lArmY = ty + 1 + (stride > 0 ? 1 : 0);
    const rArmY = ty + 1 + (stride < 0 ? 1 : 0);
    g.rect(6, lArmY, 2, 6, sleeveHi).rect(6, lArmY + 5, 2, 1, sleeveShade).rect(6, lArmY + 6, 2, 2, s.skin);
    g.rect(18, rArmY, 2, 6, sleeveHi).rect(18, rArmY + 5, 2, 1, sleeveShade).rect(18, rArmY + 6, 2, 2, s.skin);
  }

  // Live character props (mug steam, glowing phone, clipboard, IT tablet)
  if (!up) {
    const px = side ? 15 - stride : 18;
    const py = ty + 6;
    if (s.prop === 'mug' || s.prop === 'coffee') {
      g.rect(px, py, 3, 3, '#fffdf6').rect(px, py, 3, 1, '#5c3a21');
      if (step === 0 || step === 2) g.rect(px + 1, py - 2, 1, 1, '#ffffff'); // live rising steam!
      else g.rect(px + 2, py - 3, 1, 1, '#ffffff');
    } else if (s.prop === 'phone') {
      g.rect(px, py - 1, 3, 4, P.ink);
      g.rect(px + 1, py, 1, 2, step % 2 === 0 ? '#6ad4ff' : '#ffd24a'); // live glowing screen!
    } else if (s.prop === 'clipboard') {
      const cx = side ? 14 : 5;
      g.rect(cx, ty + 4, 3, 5, '#8c5a34').rect(cx + 1, ty + 5, 1, 3, '#fffdf6');
    } else if (s.prop === 'tablet') {
      g.rect(px, py - 1, 3, 4, '#2d3352').rect(px + 1, py, 1, 2, step % 2 === 0 ? '#8ef5b0' : '#6ad4ff');
    }
  }

  // Neck shadow + cel-shaded Head (y = 3..14)
  const hy = 3 + breath;
  g.rect(11, hy + 10, 4, 1, s.skinShade); // shadowed neck under jaw
  g.rect(9, hy + 2, 8, 8, s.skin);
  g.rect(9, hy + 9, 8, 1, s.skinShade); // chin contour
  if (side) {
    g.rect(8, hy + 5, 1, 3, s.skinShade); // ear
    g.rect(15, hy + 6, 2, 1, s.skinHi); // 3/4 nose highlight
  } else {
    g.rect(8, hy + 5, 1, 2, s.skinShade); // ears
    g.rect(17, hy + 5, 1, 2, s.skinShade);
  }

  // Hair + shading highlights
  if (up) {
    g.rect(8, hy, 10, 9, s.hair);
    g.rect(10, hy + 1, 6, 2, s.hairHi);
    g.rect(8, hy + 7, 10, 2, s.hairShade);
  } else if (side) {
    g.rect(8, hy, 9, 4, s.hair);
    g.rect(8, hy + 3, 4, 5, s.hair);
    g.rect(10, hy + 1, 5, 1, s.hairHi);
    g.rect(16, hy + 3, 1, 1, s.hairShade);
    if (s.hairStyle === 'long') g.rect(7, hy + 3, 3, 9, s.hair).rect(8, hy + 4, 1, 7, s.hairHi);
    // Expressive eye + brow + mouth
    g.rect(14, hy + 5, 2, 1, s.hairShade); // brow
    g.rect(15, hy + 6, 1, 2, P.ink); // eye
    g.rect(14, hy + 8, 2, 1, s.skinShade); // mouth
    if (s.glasses) g.rect(13, hy + 5, 4, 1, '#5a4e43').rect(16, hy + 6, 1, 2, '#9bc4e8');
  } else {
    g.rect(8, hy, 10, 3, s.hair);
    g.rect(10, hy + 1, 5, 1, s.hairHi);
    if (s.hairStyle === 'parted' || s.hairStyle === 'styled') {
      g.rect(9, hy + 3, 3, 1, s.hair).rect(15, hy + 3, 2, 1, s.hairShade);
    } else if (s.hairStyle === 'center') {
      g.rect(9, hy + 3, 3, 1, s.hair).rect(14, hy + 3, 3, 1, s.hair);
    } else if (s.hairStyle === 'tousled') {
      g.rect(8, hy + 2, 2, 2, s.hairHi).rect(14, hy + 3, 3, 1, s.hair);
    } else if (s.hairStyle === 'long') {
      g.rect(7, hy + 2, 2, 10, s.hair).rect(17, hy + 2, 2, 10, s.hair).rect(8, hy + 3, 1, 7, s.hairHi);
    }
    // Expressive eyes, brows, nose hint & mouth
    g.rect(10, hy + 5, 2, 1, s.hairShade).rect(14, hy + 5, 2, 1, s.hairShade);
    g.rect(10, hy + 6, 2, 2, P.ink).rect(14, hy + 6, 2, 2, P.ink);
    g.rect(10, hy + 6, 1, 1, '#ffffff').rect(14, hy + 6, 1, 1, '#ffffff'); // eye shine!
    g.rect(13, hy + 7, 1, 1, s.skinShade);
    g.rect(12, hy + 9, 2, 1, '#9e6246');
    if (s.glasses) {
      g.rect(9, hy + 5, 4, 3, '#5a4e43').rect(13, hy + 6, 1, 1, '#5a4e43').rect(13, hy + 5, 4, 3, '#5a4e43');
      g.rect(10, hy + 6, 2, 2, P.ink).rect(14, hy + 6, 2, 2, P.ink);
      g.rect(10, hy + 6, 1, 1, '#bfe3ff').rect(14, hy + 6, 1, 1, '#bfe3ff');
    }
  }

  return outline(g);
}

const officeFrameName = (facing, step = 0) => `${facing}-${step}`;

function officeActorSheet(employeeId) {
  const canvas = document.createElement('canvas');
  canvas.width = OFFICE_FRAME.w * TOTAL_STEPS;
  canvas.height = OFFICE_FRAME.h * OFFICE_FACINGS.length;
  const ctx = canvas.getContext('2d');
  OFFICE_FACINGS.forEach((facing, row) => {
    for (let step = 0; step < TOTAL_STEPS; step += 1) {
      const art = toCanvas(officeActorFrame(employeeId, facing, step));
      ctx.save();
      ctx.translate(step * OFFICE_FRAME.w, row * OFFICE_FRAME.h);
      if (facing === 'left') {
        ctx.translate(OFFICE_FRAME.w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(art, 0, 0);
      ctx.restore();
    }
  });
  return canvas;
}

/** Add shaded 26x36 Office sprite with live idle + walk animations, standing on its feet. */
export function makeOfficeSprite(scene, employeeId) {
  const key = `office-actor-${employeeId}`;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.addCanvas(key, officeActorSheet(employeeId));
    OFFICE_FACINGS.forEach((facing, row) => {
      for (let step = 0; step < TOTAL_STEPS; step += 1) {
        tex.add(officeFrameName(facing, step), 0, step * OFFICE_FRAME.w, row * OFFICE_FRAME.h, OFFICE_FRAME.w, OFFICE_FRAME.h);
      }
    });
  }
  for (const facing of OFFICE_FACINGS) {
    const walkKey = `${key}-walk-${facing}`;
    if (!scene.anims.exists(walkKey)) {
      scene.anims.create({
        key: walkKey,
        frameRate: 7,
        repeat: -1,
        frames: WALK_FRAMES.map((step) => ({ key, frame: officeFrameName(facing, step) })),
      });
    }
    const idleKey = `${key}-idle-${facing}`;
    if (!scene.anims.exists(idleKey)) {
      scene.anims.create({
        key: idleKey,
        frameRate: 3,
        repeat: -1,
        frames: IDLE_FRAMES.map((step) => ({ key, frame: officeFrameName(facing, step) })),
      });
    }
  }
  return scene.add.sprite(0, 0, key, officeFrameName('down', 0)).setOrigin(0.5, 1);
}

export const walkOffice = (sprite, facing) => sprite.play(`${sprite.texture.key}-walk-${facing}`, true);
export const idleOffice = (sprite, facing) => sprite.play(`${sprite.texture.key}-idle-${facing}`, true);
