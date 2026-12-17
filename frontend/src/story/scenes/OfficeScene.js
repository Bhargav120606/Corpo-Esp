import { Scene } from 'phaser';
import { createGrid } from '../pixel/grid.js';
import * as items from '../pixel/items.js';
import { P } from '../pixel/palette.js';
import { castSpec, firstName, makeSprite, stand, walk } from '../pixel/cast.js';
import { DETECTIVE } from '../pixel/people.js';
import { addEmote, addTexture, bubble, HEIGHT, hex, label, WIDTH } from './kit.js';

const WALL = 66;
const SPEED = 78; // pixels per second
const REACH = 30;
const TABLE = { x: 142, y: 150, w: 60, h: 26 };
const LANE = { y: 101, from: 130, to: 232 }; // where the sales manager walks
const CHAT = { x: 222, y: 174 };
const LINES = ['WHO TOOK MY MUG?', 'PAPER NEVER DIES.', 'IS IT FRIDAY YET?', 'DO NOT CLICK IT.', 'THE COPIER ATE IT'];

const caseBoard = () => {
  const g = createGrid(56, 38).box(0, 0, 56, 38, P.navy, P.ink);
  [P.yellow, P.cream, P.red, P.cream, P.yellow, P.sky].forEach((c, i) => {
    g.box(5 + (i % 3) * 16, 4 + Math.floor(i / 3) * 16, 14, 13, c, P.ink).rect(8 + (i % 3) * 16, 8 + Math.floor(i / 3) * 16, 8, 1, P.ink).rect(8 + (i % 3) * 16, 11 + Math.floor(i / 3) * 16, 5, 1, P.ink);
  });
  return g;
};
const screen = () => createGrid(64, 42).box(0, 0, 64, 4, P.slate, P.ink).box(2, 3, 60, 36, P.cream, P.ink)
  .rect(5, 6, 54, 30, P.blue).rect(28, 13, 2, 16, P.yellow).rect(30, 15, 2, 12, P.yellow).rect(32, 17, 2, 8, P.yellow).rect(34, 19, 2, 4, P.yellow)
  .rect(28, 39, 8, 3, P.ink);
const cork = () => {
  const g = createGrid(58, 40).box(0, 0, 58, 40, P.wood, P.umber);
  for (let i = 0; i < 26; i += 1) g.rect(10 + i, 10 + Math.round(i / 2.6), 1, 1, P.red).rect(36 - Math.round(i / 1.5), 20 + Math.round(i / 2.2), 1, 1, P.red);
  return g.box(5, 5, 11, 12, P.cream, P.ink).box(35, 8, 14, 14, P.sky, P.ink).rect(39, 11, 6, 7, P.tan).rect(39, 10, 6, 2, P.umber).box(12, 25, 12, 10, P.yellow, P.ink);
};
const rug = () => createGrid(96, 40).box(0, 0, 96, 40, P.blue, P.navy).box(5, 5, 86, 30, P.sky, P.yellow);

// `spot` is where the detective stands to use the object. `solid` is where nobody can walk,
// with room to spare so the detective never disappears behind the furniture.
export const PLACES = [
  { id: 'cases', name: 'CASE BOARD', x: 14, y: 10, art: caseBoard, spot: { x: 42, y: 80 }, tag: 50 },
  { id: 'replay', name: 'REPLAY SCREEN', x: 90, y: 8, art: screen, spot: { x: 122, y: 80 }, tag: 52 },
  { id: 'board', name: 'CORKBOARD', x: 174, y: 9, art: cork, spot: { x: 203, y: 80 }, tag: 51 },
  { id: 'interview', name: 'INTERVIEW', x: 258, y: 18, art: items.door, spot: { x: 274, y: 80 }, tag: 3 },
  { id: 'computer', name: 'COMPUTER', x: 24, y: 118, art: items.desk, spot: { x: 60, y: 173 }, tag: 79, solid: { x: 15, y: 92, w: 90, h: 80 } },
  { id: 'locker', name: 'EVIDENCE', x: 276, y: 108, art: items.cabinet, spot: { x: 262, y: 152 }, tag: 93, solid: { x: 267, y: 108, w: 46, h: 72 } },
];

/** A walkable room. Call hold('left', true) to move and use() to open what is near. Emits 'near' and 'open'. */
export default class OfficeScene extends Scene {
  create() {
    this.held = new Set();
    this.near = null;
    this.locked = false;
    const add = (key, grid, x, y, depth) => this.add.image(x, y, addTexture(this, key, grid)).setOrigin(0).setDepth(depth);
    add('office-room', items.room(WIDTH, HEIGHT, WALL), 0, 0, 0);
    add('rug', rug(), 130, 104, 1);

    this.glow = this.add.rectangle(0, 0, 10, 10).setOrigin(0).setStrokeStyle(2, hex(P.yellow)).setDepth(300).setVisible(false);
    for (const place of PLACES) {
      const art = add(`place-${place.id}`, place.art(), place.x, place.y, place.solid ? 120 : 2);
      place.size = { w: art.width, h: art.height };
      art.setInteractive({ useHandCursor: true });
      art.on('pointerup', () => !this.locked && this.events.emit('open', place.id));
    }
    add('office-monitor', items.monitor(), 45, 94, 121);
    this.plant = add('office-plant', items.plant(), 296, 58, 91);

    add('office-cooler', items.waterCooler(), 157, 42, 3);
    add('office-copier', items.copier(), 233, 42, 3);
    add('office-table', items.breakTable(), TABLE.x, TABLE.y, TABLE.y + TABLE.h);
    label(this, 60, 80, 'DETECTIVE').setDepth(122);

    this.hero = makeSprite(this, { id: 'detective', ...DETECTIVE }).setPosition(112, 134);
    this.cast();
    this.facing = 'down';
    this.whenReady?.();
  }

  /** Two colleagues bring the room to life. They never block the detective. */
  cast() {
    this.boss = makeSprite(this, castSpec('E001')).setPosition(LANE.to, LANE.y).setDepth(LANE.y);
    this.boss.way = -1;
    this.boss.rest = 1500;
    this.friend = makeSprite(this, castSpec('E016')).setPosition(CHAT.x, CHAT.y).setDepth(CHAT.y);
    stand(this.friend, 'left');
    this.bossPlate = label(this, 0, 0, firstName('E001').toUpperCase()).setDepth(LANE.y - 1);
    let turn = 0;
    this.time.addEvent({
      delay: 7000,
      loop: true,
      callback: () => {
        if (this.locked) return;
        const words = bubble(this, 198, 133, LINES[turn % LINES.length]);
        turn += 1;
        this.time.delayedCall(3600, () => words.destroy());
      },
    });
    this.time.addEvent({ delay: 560, loop: true, callback: () => { this.friend.y = this.friend.y === CHAT.y ? CHAT.y - 1 : CHAT.y; } });
  }

  /** The manager strolls from the copier to the cooler and back, and waits when the detective is in the way. */
  stroll(delta) {
    const { boss } = this;
    this.bossPlate.setPosition(Math.round(boss.x - this.bossPlate.width / 2), LANE.y + 2);
    const gap = this.hero.x - boss.x;
    const meeting = Math.abs(this.hero.y - LANE.y) < 40 && Math.abs(gap) < 46;
    if (meeting !== Boolean(this.bossSign)) {
      this.bossSign?.destroy();
      this.bossSign = meeting ? addEmote(this, 0, 0, 'confused') : null;
    }
    this.bossSign?.setPosition(Math.round(boss.x) + 15, LANE.y - 18);
    if (meeting || boss.rest > 0) {
      if (!meeting) boss.rest -= delta;
      stand(boss, meeting ? (gap < 0 ? 'left' : 'right') : 'down');
      return;
    }
    this.bossX = (this.bossX ?? boss.x) + (boss.way * 26 * Math.min(delta, 50)) / 1000;
    boss.x = Math.round(this.bossX);
    walk(boss, boss.way < 0 ? 'left' : 'right');
    if (boss.way < 0 ? boss.x <= LANE.from : boss.x >= LANE.to) {
      boss.way = -boss.way;
      boss.rest = 2600;
    }
  }

  hold(direction, on) {
    if (on) this.held.add(direction);
    else this.held.delete(direction);
  }

  /** While a window is open over the office, nobody walks. */
  setLocked(locked) {
    this.locked = locked;
    if (locked) this.held.clear();
  }

  use() {
    if (this.near && !this.locked) this.events.emit('open', this.near.id);
  }

  blocked(x, y) {
    if (x < 10 || x > WIDTH - 10 || y < WALL + 6 || y > HEIGHT - 4) return true;
    if (x > 290 && y < 94) return true; // the plant
    if (x > TABLE.x - 9 && x < CHAT.x + 12 && y > TABLE.y - 2) return true; // the break table and the colleague beside it
    if (Math.abs(y - this.boss.y) < 8 && Math.abs(x - this.boss.x) < 16 && Math.abs(x - this.boss.x) < Math.abs(this.hero.x - this.boss.x)) return true;
    return PLACES.some(({ solid: s }) => s && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h);
  }

  update(_, delta) {
    const dx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0);
    const dy = (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0);
    const moving = !this.locked && (dx || dy);
    if (moving) {
      const pace = (SPEED * Math.min(delta, 50)) / 1000 / (dx && dy ? Math.SQRT2 : 1);
      this.at ??= { x: this.hero.x, y: this.hero.y };
      if (!this.blocked(this.at.x + dx * pace, this.at.y)) this.at.x += dx * pace;
      if (!this.blocked(this.at.x, this.at.y + dy * pace)) this.at.y += dy * pace;
      this.hero.setPosition(Math.round(this.at.x), Math.round(this.at.y));
      this.facing = dx ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      walk(this.hero, this.facing);
    } else stand(this.hero, this.facing);
    this.hero.setDepth(this.hero.y);
    this.stroll(delta);
    this.look();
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
    this.tag?.destroy();
    this.tag = null;
    this.glow.setVisible(Boolean(best));
    if (best) {
      this.glow.setPosition(best.x - 2, best.y - 2).setSize(best.size.w + 4, best.size.h + 4);
      this.tag = label(this, best.x + best.size.w / 2, best.tag, `E ${best.name}`, { fill: P.yellow, colour: P.ink }).setDepth(301);
    }
    this.events.emit('near', best?.id ?? null);
  }
}
