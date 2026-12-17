// The office cast. Each person is a role type in our own style, drawn in code. Nobody copies a real character.
import { createGrid, toCanvas } from './grid.js';
import { P } from './palette.js';
import { figure, looksOf } from './people.js';

export const FRAME = { w: 16, h: 24 };
export const FACINGS = ['down', 'left', 'right', 'up'];
const STEPS = 3; // standing, then two walking frames

/** Add a crisp 1px ink outline like brawl.js within the 16x24 frame so every sprite pops cleanly. */
export function outlined(g) {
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

/** Clothes by kind of job. `item` is the thing that makes the role easy to spot. */
const OUTFITS = {
  sales_manager: { shirt: P.navy, outfit: 'blazer', accent: P.red, item: 'mug' },
  sales_rep: { shirt: P.sky, outfit: 'tie', accent: P.blue, item: 'clipboard' },
  finance: { shirt: P.green, outfit: 'tie', accent: P.ink, glasses: true },
  it: { shirt: P.slate, outfit: 'hoodie', accent: P.ink, item: 'headset' },
  hr: { shirt: P.yellow, outfit: 'cardigan', accent: P.cream },
  reception: { shirt: P.red, outfit: 'cardigan', accent: P.cream },
  operations: { shirt: P.wood, outfit: 'vest', accent: P.yellow },
};

/** Which look a job gets. Unknown jobs fall back to the department, then to plain clothes. */
export function roleLook(role = '', department = '') {
  const text = `${role} ${department}`.toLowerCase();
  if (/reception/.test(text)) return 'reception';
  if (/sales/.test(text)) return /manager/.test(text) ? 'sales_manager' : 'sales_rep';
  if (/financ|account/.test(text)) return 'finance';
  if (/\bit\b|system|support|administrator/.test(text)) return 'it';
  if (/\bhr\b|recruit/.test(text)) return 'hr';
  if (/operation|logistic|warehouse/.test(text)) return 'operations';
  return null;
}

// Same people as data/generated/employees.csv. The API has no employee list yet.
const STAFF = `E001 Michael/Sales Manager/Sales, E002 Dwight/Sales Representative/Sales, E003 Jim/Sales Representative/Sales,
E004 Priya/Sales Representative/Sales, E005 Rohan/Sales Representative/Sales, E006 Ananya/Sales Representative/Sales,
E007 Karthik/Sales Representative/Sales, E008 Neha/Sales Representative/Sales, E009 Oscar/Senior Accountant/Finance,
E010 Angela/Finance Manager/Finance, E011 Vikram/Finance Analyst/Finance, E012 Kevin/Accountant/Finance,
E013 Sneha/Finance Analyst/Finance, E014 Aditya/Accountant/Finance, E015 Sanjay/IT Administrator/IT,
E016 Meera/IT Administrator/IT, E017 Nikhil/Systems Engineer/IT, E018 Isha/Support Engineer/IT, E019 Rahul/Support Engineer/IT,
E020 Deepa/Systems Engineer/IT, E021 Toby/HR Manager/HR, E022 Lakshmi/HR Executive/HR, E023 Harsha/Recruiter/HR,
E024 Pooja/HR Executive/HR, E025 Darryl/Operations Manager/Operations, E026 Rajesh/Operations Executive/Operations,
E027 Divya/Logistics Coordinator/Operations, E028 Suresh/Warehouse Lead/Operations, E029 Fatima/Operations Executive/Operations,
E030 Aarav/Logistics Coordinator/Operations`;
const staff = new Map(STAFF.split(/,\s*/).map((line) => {
  const [who, role, department] = line.split('/');
  const [id, name] = who.split(' ');
  return [id, { name, role, department }];
}));
export const firstName = (id) => staff.get(id)?.name ?? id;

export const INTRUDER = { id: 'intruder', skin: P.ink, hair: P.ink, style: 0, shirt: P.ink, outfit: 'hood', accent: P.red };

/** Everything needed to draw one employee. Face and hair come from the ID, clothes from the job. */
export function castSpec(id) {
  if (id === INTRUDER.id) return INTRUDER;
  const person = staff.get(id);
  const look = person && roleLook(person.role, person.department);
  return { id, ...looksOf(id), ...OUTFITS[look] };
}

/** One frame: the plain figure, then clothes and the role item on top. */
export function castFrame(spec, facing, step) {
  const g = figure(spec, facing === 'left' || facing === 'right' ? 'side' : facing, step);
  const { outfit, accent, item } = spec;
  const front = facing === 'down';
  const side = facing === 'left' || facing === 'right';

  if (outfit === 'hood') {
    g.rect(3, 1, 10, 10, P.navy).rect(5, 0, 6, 1, P.navy).rect(3, 11, 10, 8, P.navy);
    if (front) g.rect(5, 4, 6, 6, P.ink).rect(6, 6, 1, 1, accent).rect(9, 6, 1, 1, accent);
    if (side) g.rect(8, 4, 5, 6, P.ink).rect(10, 6, 1, 1, accent);
    g.rect(4, 14, 8, 1, P.ink).rect(3, 10, 10, 1, accent);
  }
  if (front) {
    if (outfit === 'blazer') g.rect(6, 11, 4, 4, P.cream).rect(7, 11, 2, 6, accent).rect(6, 15, 1, 1, P.cream).rect(9, 15, 1, 1, P.cream);
    if (outfit === 'tie') g.rect(7, 11, 2, 1, P.cream).rect(7, 12, 2, 5, accent);
    if (outfit === 'cardigan') g.rect(6, 11, 4, 8, accent).rect(8, 13, 1, 1, P.ink).rect(8, 16, 1, 1, P.ink);
    if (outfit === 'hoodie') g.rect(5, 11, 6, 1, accent).rect(6, 12, 1, 3, P.cream).rect(9, 12, 1, 3, P.cream).rect(5, 16, 6, 2, accent);
    if (outfit === 'vest') g.rect(5, 11, 1, 8, accent).rect(10, 11, 1, 8, accent);
  } else if (facing === 'up' && outfit === 'hoodie') g.rect(5, 11, 6, 3, accent);

  if (item === 'headset') {
    if (facing === 'up') g.rect(4, 2, 8, 1, P.ink);
    else g.rect(4, 1, 8, 1, P.ink);
    g.rect(3, 5, 1, 3, P.ink);
    if (!side) g.rect(12, 5, 1, 3, P.ink);
    if (front) g.rect(4, 9, 2, 1, P.ink);
  }
  if (item === 'mug' && facing !== 'up') g.rect(side ? 9 : 12, 14, 4, 4, P.cream).rect(side ? 9 : 12, 14, 4, 1, P.umber);
  if (item === 'clipboard' && facing !== 'up') g.rect(side ? 9 : 11, 13, 4, 5, P.cream).rect(side ? 9 : 11, 13, 4, 1, P.umber);
  return outlined(g);
}

/** Where a frame sits in the sheet. Frames are named like "left-1". */
export const frameName = (facing, step = 0) => `${facing}-${step}`;

/** Draws the whole walk sheet once: four directions in rows, three steps in columns. */
export function castSheet(spec) {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME.w * STEPS;
  canvas.height = FRAME.h * FACINGS.length;
  const ctx = canvas.getContext('2d');
  FACINGS.forEach((facing, row) => {
    for (let step = 0; step < STEPS; step += 1) {
      const art = toCanvas(castFrame(spec, facing, step));
      ctx.save();
      ctx.translate(step * FRAME.w, row * FRAME.h);
      if (facing === 'left') { // the side view looks right, so turn it around
        ctx.translate(FRAME.w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(art, 0, 0);
      ctx.restore();
    }
  });
  return canvas;
}

/** Adds the sheet and the walk animations to the scene once, and returns a sprite standing on its feet. */
export function makeSprite(scene, spec) {
  const key = `cast-${spec.id}`;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.addCanvas(key, castSheet(spec));
    FACINGS.forEach((facing, row) => {
      for (let step = 0; step < STEPS; step += 1) texture.add(frameName(facing, step), 0, step * FRAME.w, row * FRAME.h, FRAME.w, FRAME.h);
    });
  }
  for (const facing of FACINGS) {
    const name = `${key}-${facing}`;
    if (!scene.anims.exists(name)) scene.anims.create({ key: name, frameRate: 7, repeat: -1, frames: [1, 2].map((step) => ({ key, frame: frameName(facing, step) })) });
  }
  return scene.add.sprite(0, 0, key, frameName('down')).setOrigin(0.5, 1);
}

export const walk = (sprite, facing) => sprite.play(`${sprite.texture.key}-${facing}`, true);
export const stand = (sprite, facing) => sprite.stop().setFrame(frameName(facing));

/** A small sign over a head. */
export function emote(kind) {
  const g = createGrid(13, 13);
  if (kind === 'warning') { // a red triangle
    for (let y = 0; y < 12; y += 1) g.rect(6 - Math.floor(y / 2), y, 1 + 2 * Math.floor(y / 2), 1, P.red);
    return g.rect(6, 4, 1, 4, P.cream).rect(6, 9, 1, 1, P.cream);
  }
  g.box(0, 0, 13, 13, P.cream, P.ink);
  if (kind === 'alert') g.rect(6, 2, 2, 6, P.red).rect(6, 9, 2, 2, P.red);
  if (kind === 'confused') g.rect(4, 2, 5, 2, P.blue).rect(8, 3, 2, 3, P.blue).rect(6, 6, 2, 2, P.blue).rect(6, 9, 2, 2, P.blue);
  if (kind === 'mail') g.box(2, 3, 9, 7, P.yellow, P.ink).rect(4, 5, 1, 1, P.ink).rect(5, 6, 3, 1, P.ink).rect(8, 5, 1, 1, P.ink);
  if (kind === 'ok') g.rect(3, 6, 2, 2, P.green).rect(4, 7, 2, 2, P.green).rect(5, 8, 2, 2, P.green).rect(7, 6, 2, 2, P.green).rect(8, 4, 2, 2, P.green).rect(9, 3, 2, 2, P.green);
  return g;
}
