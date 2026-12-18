import { Scene } from 'phaser';
import * as art from '../pixel/bullpen.js';
import { idleOffice, makeOfficeSprite, skinOf, sleeveOf, walkOffice } from '../pixel/officeActors.js';
import { P } from '../pixel/palette.js';
import { addTexture, hex, label } from './kit.js';

const { DESK, FRONT, ROOM, WALL } = art;
const SPEED = 95; // pixels per second
const REACH = 34;

const DESKS = [{ x: 136, y: 98 }, { x: 136, y: 188 }, { x: 358, y: 110 }, { x: 334, y: 189 }];

/**
 * Who works where. Nobody walks around, only Michael does.
 * desk, seat and side: a chair at a desk, at the back (facing us) or at the front (we see the back).
 */
export const WORKERS = [
  { id: 'E002', name: 'DWIGHT', desk: 0, seat: 0, side: 'back', work: 'type', line: 'IDENTITY THEFT IS NOT A JOKE!' },
  { id: 'E007', name: 'RYAN', desk: 0, seat: 1, side: 'back', work: 'phone', line: 'WAIT, WHY CHECK MY 2 AM LOGS?' },
  { id: 'E003', name: 'JIM', desk: 0, seat: 0, side: 'front', work: 'type', line: 'CHECK THE STAPLER.' },
  { id: 'E005', name: 'STANLEY', desk: 1, seat: 0, side: 'back', work: 'crossword', line: 'IS IT FIVE O\'CLOCK YET?' },
  { id: 'E004', name: 'PHYLLIS', desk: 1, seat: 1, side: 'back', work: 'type', line: 'I GOT THAT EMAIL TOO.' },
  { id: 'E010', name: 'ANGELA', desk: 2, seat: 0, side: 'back', work: 'type', line: 'PLEASE KEEP YOUR VOICE DOWN.' },
  { id: 'E009', name: 'OSCAR', desk: 2, seat: 1, side: 'front', work: 'type', line: 'THE NUMBERS DO NOT ADD UP.' },
  { id: 'E006', name: 'ANDY', desk: 3, seat: 0, side: 'back', work: 'phone', line: 'CAN I CALL YOU BACK?' },
  { id: 'E017', name: 'KELLY', desk: 3, seat: 1, side: 'front', work: 'type', line: 'SO MANY EMAILS TODAY!' },
  { id: 'E016', name: 'PAM', x: 285, y: 124, work: 'phone', line: 'THAT HELPDESK LINK LOOKED OFF.' },
  { id: 'E012', name: 'KEVIN', x: 308, y: 216, work: 'mop', line: 'NOT MY CHILI...' },
  { id: 'E011', name: 'CREED', x: 437, y: 236, facing: 'up', work: 'copy', line: 'NOBODY SAW THIS.' },
];

/** The feet of a worker. */
export function placeOf(worker) {
  if (worker.desk === undefined) return { x: worker.x, y: worker.y };
  const { x, y } = DESKS[worker.desk];
  return { x: x + DESK.seats[worker.seat], y: worker.side === 'back' ? y + 18 : y + DESK.h + 22 };
}

// Nobody can walk here
export const SOLID = [
  ...DESKS.map(({ x, y }) => ({ x: x - 5, y: y - 2, w: DESK.w + 10, h: DESK.h + 24 })),
  { x: 8, y: 82, w: 70, h: 38 }, // Michael's desk
  { x: 99, y: 0, w: 12, h: 118 }, // glass wall
  { x: 0, y: 144, w: 112, h: 32 },
  { x: 234, y: 92, w: 104, h: 62 }, // reception
  { x: 248, y: 200, w: 72, h: 20 }, // chili
  { x: 414, y: 196, w: 50, h: 44 }, // copier
  { x: 0, y: 170, w: 36, h: 50 }, // snacks
  { x: 42, y: 198, w: 56, h: 30 }, // table
  { x: 412, y: 60, w: 52, h: 28 }, // cooler and plants
  { x: 226, y: 228, w: 24, h: 24 },
];

export const PLACES = [
  { id: 'door', name: 'DOOR', x: 245, y: 9, draw: art.door, spot: { x: 262, y: 76 }, tag: 0, depth: 2 },
  { id: 'computer', name: 'COMPUTER', x: 12, y: 86, draw: art.bossDesk, spot: { x: 43, y: 128 }, tag: 72, depth: 118 },
];
export const START = { x: 122, y: 180 };
// Where Michael stood when the office was last left, so coming back from the computer puts him in the same place.
let lastSpot = null;

export const isBlocked = (x, y) => x < 12 || x > ROOM.w - 12 || y < WALL + 10 || y > FRONT - 2
  || SOLID.some((s) => x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h);

/** The office from above. Everyone works at their place. Michael walks to the computer or the door. */
export default class OfficeScene extends Scene {
  static SIZE = ROOM;

  create() {
    this.held = new Set();
    this.near = null;
    this.locked = false;
    this.busy = []; // one function per worker, called on every beat
    const add = (key, grid, x, y, depth) => this.add.image(x, y, addTexture(this, `pen-${key}`, grid)).setOrigin(0).setDepth(depth);
    this.put = add;

    add('room', art.room(), 0, 0, 0);
    add('cabinets', art.cabinets(), 336, 2, 3);
    add('guitar', art.guitar(), 76, 6, 60);
    add('cooler', art.cooler(), 418, 47, 87);
    DESKS.forEach(({ x, y }, i) => {
      add(`desk-${i}`, art.desk(i), x, y, y + 20);
      for (const seat of DESK.seats) {
        add('chair', art.chair(), x + seat - 10, y - 16, y - 2);
        add('chair', art.chair(), x + seat - 10, y + DESK.h + 4, y + DESK.h + 24);
      }
    });
    add('reception', art.reception(), 238, 108, 150);
    add('plant', art.plant(), 438, 50, 84);
    add('plant', art.plant(), 225, 216, 249);
    add('copier', art.copier(), 420, 182, 214);
    add('snacks', art.snacks(), 4, 176, 218);
    add('table', art.breakTable(), 45, 194, 226);
    add('pot', art.pot(), 243, 196, 206);
    label(this, 262, 0, 'BOARD ROOM', { fill: '#17693a', colour: '#d8ffe4' }).setDepth(4);
    label(this, 243, FRONT + 4, 'THREAT LEVEL MIDNIGHT', { fill: '#1a0d10', colour: '#ff5a4a' }).setDepth(5);

    this.glow = this.add.rectangle(0, 0, 10, 10).setOrigin(0).setStrokeStyle(2, hex(P.yellow)).setDepth(400).setVisible(false);
    for (const place of PLACES) {
      if (place.id !== 'door') label(this, place.x + 31, place.tag, place.name).setDepth(5);
      const image = add(place.id, place.draw(), place.x, place.y, place.depth);
      place.size = { w: image.width, h: image.height };
      image.setInteractive({ useHandCursor: true });
      image.on('pointerup', () => !this.locked && this.events.emit('open', place.id));
    }

    this.arrow = this.add.image(0, 0, addTexture(this, 'pen-arrow', art.arrow())).setOrigin(0.5, 0).setDepth(403).setVisible(false);
    this.busy.push((beat) => { if (this.goal) this.arrow.y = this.goal.spot.y - 8 + (beat % 4 < 2 ? 0 : 3); });

    this.workers = WORKERS.map((worker) => this.seat(worker));
    const spot = lastSpot ?? { ...START, facing: 'down' };
    this.hero = makeOfficeSprite(this, 'E001').setPosition(spot.x, spot.y);
    this.at = { x: spot.x, y: spot.y };
    this.facing = spot.facing;
    idleOffice(this.hero, this.facing);

    // A small sign over the player's head for two seconds, so you can find yourself.
    this.you = label(this, spot.x, spot.y - 50, 'YOU', { fill: P.cream, colour: P.ink }).setDepth(302);
    this.time.delayedCall(2000, () => { this.you?.destroy(); this.you = null; });

    let beat = 0;
    this.time.addEvent({ delay: 180, loop: true, callback: () => { beat += 1; this.busy.forEach((act) => act(beat)); } });
    this.whenReady?.();
  }

  /** Puts a worker in place and starts the small movements of their work. */
  seat(worker) {
    const { x, y } = placeOf(worker);
    const front = worker.side === 'front';
    const facing = worker.facing ?? (front ? 'up' : 'down');
    const depth = y - 1;
    idleOffice(makeOfficeSprite(this, worker.id, { hands: false, phone: worker.work === 'phone' }).setPosition(x, y).setDepth(depth), facing);
    const bit = (dx, dy, w, h, colour, over = 30) => this.add.rectangle(x + dx, y + dy, w, h, hex(colour)).setOrigin(0).setDepth(depth + over);
    const skin = skinOf(worker.id);

    if (worker.work === 'type' && front) {
      const arms = [bit(-10, -18, 3, 5, sleeveOf(worker.id), 1), bit(7, -18, 3, 5, sleeveOf(worker.id), 1)];
      const cursor = bit(-3, -44, 5, 1, '#ffffff');
      this.busy.push((beat) => {
        arms[beat % 2].y = y - 19;
        arms[(beat + 1) % 2].y = y - 18;
        cursor.setVisible(beat % 6 < 3).setPosition(x - 5 + (Math.floor(beat / 6) % 4) * 2, y - 45 + (Math.floor(beat / 24) % 3) * 2);
      });
    } else if (worker.work === 'type') {
      const hands = [bit(-5, -13, 3, 3, skin), bit(2, -13, 3, 3, skin)];
      const pause = x % 5;
      this.busy.push((beat) => {
        const on = (beat + pause) % 22 < 17; // stops to think now and then
        hands[0].y = y - 13 - (on && beat % 2 ? 1 : 0);
        hands[1].y = y - 13 - (on && beat % 2 === 0 ? 1 : 0);
      });
    } else if (worker.work === 'phone') {
      // The raised arm and phone are part of her body picture (see officeActorFrame).
      const mouth = bit(-1, -24, 2, 1, '#7a2b25', 1);
      const light = bit(worker.desk === undefined ? 14 : -15, -2, 2, 2, P.red);
      this.busy.push((beat) => { mouth.setVisible(beat % 14 < 9 && beat % 2 === 0); light.setVisible(beat % 4 < 2); });
    } else if (worker.work === 'crossword') {
      this.put('crossword', art.crossword(), x - 8, y - 18, depth + 30);
      const pencil = bit(4, -18, 2, 7, P.yellow, 31);
      const hand = bit(4, -12, 4, 3, skin, 31);
      this.busy.push((beat) => { const dx = beat % 20 < 10 ? Math.floor(beat / 2) % 3 : 0; pencil.x = x + 2 + dx; hand.x = x + 2 + dx; });
    } else if (worker.work === 'mop') {
      const mop = this.put('mop', art.mop(), x - 18, y - 27, depth + 1);
      const hands = [bit(-10, -19, 5, 3, skin, 2), bit(-9, -14, 5, 3, skin, 2)];
      this.busy.push((beat) => {
        const dx = [0, -1, -2, -2, -2, -1][beat % 6];
        mop.x = x - 17 + dx;
        hands.forEach((hand, i) => { hand.x = x - 10 + dx + i; });
      });
    } else if (worker.work === 'copy') {
      const light = this.add.rectangle(424, 184, 3, 4, hex('#c9ffd6')).setOrigin(0).setDepth(216);
      const page = this.add.rectangle(428, 202, 14, 3, hex('#ffffff')).setOrigin(0).setDepth(216);
      this.busy.push((beat) => { light.x = 424 + (beat % 18); page.setVisible(beat % 18 > 9); });
    }
    return { ...worker, x, y };
  }

  /** Puts a moving arrow at the place where the player should go. null takes it away. */
  setGoal(id) {
    this.goal = PLACES.find((p) => p.id === id) ?? null;
    if (this.goal) this.arrow.setPosition(this.goal.spot.x, this.goal.spot.y - 8);
    this.arrow.setVisible(Boolean(this.goal) && this.near !== this.goal);
  }

  hold(direction, on) {
    if (on) this.held.add(direction);
    else this.held.delete(direction);
  }

  setLocked(locked) {
    this.locked = locked;
    if (locked) this.held.clear();
  }

  use() {
    if (this.near && !this.locked) this.events.emit('open', this.near.id);
  }

  update(_, delta) {
    const dx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0);
    const dy = (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0);
    if (!this.locked && (dx || dy)) {
      const pace = (SPEED * Math.min(delta, 50)) / 1000 / (dx && dy ? Math.SQRT2 : 1);
      this.at ??= { x: this.hero.x, y: this.hero.y };
      if (!isBlocked(this.at.x + dx * pace, this.at.y)) this.at.x += dx * pace;
      if (!isBlocked(this.at.x, this.at.y + dy * pace)) this.at.y += dy * pace;
      this.hero.setPosition(Math.round(this.at.x), Math.round(this.at.y));
      this.facing = dx ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      walkOffice(this.hero, this.facing);
      this.walking = true;
    } else if (this.walking) {
      this.walking = false;
      idleOffice(this.hero, this.facing);
    }
    this.hero.setDepth(this.hero.y);
    lastSpot = { x: this.hero.x, y: this.hero.y, facing: this.facing };
    if (this.you) {
      // Above the head, unless a sign (E COMPUTER, a name) is already there: then below the feet
      const crowded = Boolean(this.tag || this.plate);
      this.you.setPosition(Math.round(Math.max(7, this.hero.x - this.you.width / 2)), crowded ? this.hero.y + 4 : this.hero.y - 50);
    }
    this.look();
    this.greet();
  }

  /** Shows the name of the worker beside Michael. */
  greet() {
    const close = this.workers.find((w) => Math.abs(w.x - this.hero.x) < 30 && Math.abs(w.y - this.hero.y) < 42) ?? null;
    if (close === this.met) return;
    this.met = close;
    this.plate?.destroy();
    this.plate = close && label(this, close.x, close.side === 'front' ? close.y + 3 : close.y - 50, close.name).setDepth(299);
  }

  look() {
    let best = null;
    let distance = REACH;
    for (const place of PLACES) {
      const d = Math.hypot(place.spot.x - this.hero.x, place.spot.y - this.hero.y);
      if (d < distance) [best, distance] = [place, d];
    }
    if (best === this.near) return;
    this.near = best;
    this.arrow.setVisible(Boolean(this.goal) && best !== this.goal);
    this.tag?.destroy();
    this.tag = null;
    this.glow.setVisible(Boolean(best));
    if (best) {
      this.glow.setPosition(best.x - 2, best.y - 2).setSize(best.size.w + 4, best.size.h + 4);
      this.tag = label(this, best.x + best.size.w / 2, best.tag, `E ${best.name}`, { fill: P.yellow, colour: P.ink }).setDepth(401);
    }
    this.events.emit('near', best?.id ?? null);
  }
}
