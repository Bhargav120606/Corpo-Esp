import { Scene } from 'phaser';
import { createGrid } from '../pixel/grid.js';
import { P } from '../pixel/palette.js';
import { castSpec, makeSprite, stand, walk } from '../pixel/cast.js';
import { addEmote, addTexture, bubble, HEIGHT, hex, label, WIDTH } from './kit.js';

const WALL = 68;
const SPEED = 78; // pixels per second
const REACH = 36;
const LANE = { y: 112, from: 138, to: 224 };
const LINES = ['PHOTO.ZIP AT 2 AM?!', 'CHECK THE PHISHING LINK.', 'NOBODY MOVE A USB!', 'WHO TOLD PAPERPLEX?'];

// Exact palette from brawl.js / Start.jsx: pale yellow panelled wall, Venetian blinds, warm wood plank floor.
const ROOM = { wall: '#fdeeb0', line: '#f3dd8e', trim: '#c9a046', floor: '#f2cf6f', plank: '#e6bd57', blind: '#fff9e0' };

const officeRoom = () => {
  const g = createGrid(WIDTH, HEIGHT)
    .rect(0, 0, WIDTH, WALL, ROOM.wall)
    .rect(0, WALL, WIDTH, HEIGHT - WALL, ROOM.floor)
    .rect(0, WALL - 3, WIDTH, 3, ROOM.trim)
    .rect(0, WALL, WIDTH, 1, P.ink);

  // Vertical wall panels + horizontal wooden floor planks
  for (let x = 24; x < WIDTH; x += 48) g.rect(x, 0, 1, WALL - 3, ROOM.line);
  for (let y = WALL + 12; y < HEIGHT; y += 12) g.rect(0, y, WIDTH, 1, ROOM.plank);

  // Signature Start-page Venetian blinds centered on the back wall between Board and Door
  for (const wx of [118, 178]) {
    g.rect(wx, 10, 44, 42, ROOM.trim).rect(wx + 2, 12, 40, 38, ROOM.line);
    for (let y = 13; y < 48; y += 3) g.rect(wx + 2, y, 40, 2, ROOM.blind);
  }
  return g;
};

/** Left-wall corkboard with colored dotpins and red string. */
const corkBoard = () => {
  const g = createGrid(72, 44).box(0, 0, 72, 44, '#c9a046', P.ink).box(2, 2, 68, 40, '#c88c5b', '#6b4426');
  for (let i = 0; i < 38; i += 1) {
    g.rect(14 + i, 12 + Math.round(i / 4), 1, 1, P.red);
    g.rect(54 - i, 17 + Math.round(i / 3.2), 1, 1, P.red);
  }
  return g
    .box(6, 7, 16, 15, '#fffdf6', P.ink)
    .rect(12, 6, 4, 3, P.red).rect(13, 6, 1, 1, '#ffffff')
    .box(46, 7, 19, 15, P.sky, P.ink)
    .rect(54, 6, 4, 3, P.blue).rect(55, 6, 1, 1, '#ffffff')
    .rect(52, 11, 7, 6, P.tan).rect(52, 10, 7, 2, P.umber)
    .box(24, 24, 22, 13, P.yellow, P.ink)
    .rect(33, 23, 4, 3, P.yellow).rect(34, 23, 1, 1, '#ffffff');
};

/** Right-wall office door in crisp pixel outline. */
const officeDoor = () => createGrid(36, 52)
  .box(0, 0, 36, 52, '#fff9e0', P.ink)
  .box(3, 3, 30, 49, '#a66d3b', P.ink)
  .box(7, 7, 22, 16, '#c8dff4', P.ink)
  .rect(9, 9, 4, 10, '#eef7ff')
  .box(7, 27, 22, 20, '#8c5a34', P.ink)
  .rect(28, 28, 3, 4, P.yellow);

/** Desk + CRT computer in clean Start-page palette. */
const officeDesk = () => createGrid(82, 32)
  .box(0, 0, 82, 11, '#c9a046', P.ink)
  .rect(2, 2, 78, 2, '#f7df94')
  .box(3, 10, 20, 22, '#8c5a34', P.ink)
  .box(59, 10, 20, 22, '#8c5a34', P.ink)
  .rect(9, 16, 8, 2, P.yellow).rect(65, 16, 8, 2, P.yellow)
  .rect(28, 3, 24, 4, '#fffdf6').rect(29, 4, 22, 2, P.slate);

const crtMonitor = () => createGrid(36, 32)
  .box(2, 0, 32, 23, '#fffdf6', P.ink)
  .rect(3, 1, 30, 2, '#f3dd8e')
  .box(5, 3, 26, 16, P.blue, P.ink)
  .rect(7, 5, 14, 2, P.yellow)
  .rect(7, 9, 18, 1, '#fff9e0')
  .rect(7, 12, 12, 1, '#fff9e0')
  .rect(7, 15, 15, 1, '#fff9e0')
  .rect(27, 20, 3, 1, '#17693a')
  .box(12, 22, 12, 4, '#cfc9b4', P.ink)
  .box(4, 25, 28, 7, '#fffdf6', P.ink)
  .rect(20, 28, 8, 1, P.ink);

// Only 3 interactive elements: board, door, computer.
export const PLACES = [
  { id: 'board', name: 'BOARD', x: 18, y: 11, art: corkBoard, spot: { x: 54, y: 82 }, tag: 57 },
  { id: 'door', name: 'DOOR', x: 256, y: 16, art: officeDoor, spot: { x: 274, y: 82 }, tag: 3 },
  { id: 'computer', name: 'COMPUTER', x: 24, y: 120, art: officeDesk, spot: { x: 64, y: 173 }, tag: 79, solid: { x: 16, y: 90, w: 96, h: 80 } },
];

/** Clean 3-element walkable office matching Start.jsx art style. */
export default class OfficeScene extends Scene {
  create() {
    this.held = new Set();
    this.near = null;
    this.locked = false;
    const add = (key, grid, x, y, depth) => this.add.image(x, y, addTexture(this, key, grid)).setOrigin(0).setDepth(depth);
    add('office-room', officeRoom(), 0, 0, 0);

    this.glow = this.add.rectangle(0, 0, 10, 10).setOrigin(0).setStrokeStyle(2, hex(P.ink)).setDepth(300).setVisible(false);
    for (const place of PLACES) {
      const art = add(`place-${place.id}`, place.art(), place.x, place.y, place.solid ? 120 : 2);
      place.size = { w: art.width, h: art.height };
      art.setInteractive({ useHandCursor: true });
      art.on('pointerup', () => !this.locked && this.events.emit('open', place.id));
    }
    const monitor = add('office-crt', crtMonitor(), 47, 92, 121);
    monitor.setInteractive({ useHandCursor: true });
    monitor.on('pointerup', () => !this.locked && this.events.emit('open', 'computer'));

    label(this, 64, 80, 'MICHAEL').setDepth(122);

    // Main Investigator: Michael Scott (E001)
    this.hero = makeSprite(this, castSpec('E001')).setPosition(136, 136);
    this.cast();
    this.facing = 'down';
    this.whenReady?.();
  }

  /** Four Office characters in the bullpen around Investigator Michael Scott. */
  cast() {
    this.dwight = makeSprite(this, castSpec('E002')).setPosition(LANE.to, LANE.y).setDepth(LANE.y);
    this.dwight.way = -1;
    this.dwight.rest = 1500;
    this.dwightPlate = label(this, 0, 0, 'DWIGHT').setDepth(LANE.y - 1);

    this.jim = makeSprite(this, castSpec('E003')).setPosition(222, 162).setDepth(162);
    stand(this.jim, 'right');
    label(this, 222, 164, 'JIM').setDepth(161);

    this.ryan = makeSprite(this, castSpec('E007')).setPosition(264, 146).setDepth(146);
    stand(this.ryan, 'left');
    label(this, 264, 148, 'RYAN').setDepth(145);

    this.pam = makeSprite(this, castSpec('E016')).setPosition(188, 138).setDepth(138);
    stand(this.pam, 'down');
    label(this, 188, 140, 'PAM').setDepth(137);

    let turn = 0;
    this.time.addEvent({
      delay: 7000,
      loop: true,
      callback: () => {
        if (this.locked) return;
        const words = bubble(this, Math.min(230, Math.max(120, this.dwight.x)), LANE.y - 36, LINES[turn % LINES.length]);
        turn += 1;
        this.time.delayedCall(3400, () => words.destroy());
      },
    });
  }

  stroll(delta) {
    const { dwight } = this;
    this.dwightPlate.setPosition(Math.round(dwight.x - this.dwightPlate.width / 2), LANE.y + 2);
    const gap = this.hero.x - dwight.x;
    const meeting = Math.abs(this.hero.y - LANE.y) < 36 && Math.abs(gap) < 42;
    if (meeting !== Boolean(this.dwightSign)) {
      this.dwightSign?.destroy();
      this.dwightSign = meeting ? addEmote(this, 0, 0, 'confused') : null;
    }
    this.dwightSign?.setPosition(Math.round(dwight.x) + 15, LANE.y - 18);
    if (meeting || dwight.rest > 0) {
      if (!meeting) dwight.rest -= delta;
      stand(dwight, meeting ? (gap < 0 ? 'left' : 'right') : 'down');
      return;
    }
    this.dwightX = (this.dwightX ?? dwight.x) + (dwight.way * 26 * Math.min(delta, 50)) / 1000;
    dwight.x = Math.round(this.dwightX);
    walk(dwight, dwight.way < 0 ? 'left' : 'right');
    if (dwight.way < 0 ? dwight.x <= LANE.from : dwight.x >= LANE.to) {
      dwight.way = -dwight.way;
      dwight.rest = 2600;
    }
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

  blocked(x, y) {
    if (x < 10 || x > WIDTH - 10 || y < WALL + 6 || y > HEIGHT - 4) return true;
    if (Math.abs(y - this.dwight.y) < 8 && Math.abs(x - this.dwight.x) < 16 && Math.abs(x - this.dwight.x) < Math.abs(this.hero.x - this.dwight.x)) return true;
    if (Math.hypot(x - 264, y - 146) < 14 || Math.hypot(x - 222, y - 162) < 14 || Math.hypot(x - 188, y - 138) < 14) return true;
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
