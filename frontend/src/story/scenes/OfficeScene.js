import { Scene } from 'phaser';
import { createGrid } from '../pixel/grid.js';
import { P } from '../pixel/palette.js';
import { idleOffice, makeOfficeSprite, walkOffice } from '../pixel/officeActors.js';
import { addEmote, addTexture, bubble, HEIGHT, hex, label, WIDTH } from './kit.js';

const WALL = 64;
const SPEED = 80; // pixels per second
const REACH = 38;

const ROOM = { wall: '#fdeeb0', line: '#f3dd8e', trim: '#c9a046', floor: '#f2cf6f', plank: '#e6bd57', blind: '#fff9e0' };

const LINES = [
  { who: 'dwight', text: 'IDENTITY THEFT IS NOT A JOKE!' },
  { who: 'jim', text: '*STARES AT CAMERA*' },
  { who: 'ryan', text: 'WAIT, WHY CHECK MY 2 AM LOGS?' },
  { who: 'pam', text: 'THAT HELPDESK LINK LOOKED OFF.' },
  { who: 'dwight', text: 'CHECK THE STAPLER IN JELL-O!' },
  { who: 'ryan', text: 'IT WAS JUST LUNCH PHOTOS...' },
];

const SOLID_PROPS = [
  { x: 16, y: 128, w: 58, h: 28 },  // Michael's investigation desk
  { x: 132, y: 90, w: 42, h: 22 },  // Dwight's desk
  { x: 194, y: 88, w: 48, h: 22 },  // Pam's reception/IT desk
  { x: 270, y: 128, w: 34, h: 32 }, // Office copier
];

const officeRoom = () => {
  const g = createGrid(WIDTH, HEIGHT)
    .rect(0, 0, WIDTH, WALL, ROOM.wall)
    .rect(0, WALL, WIDTH, HEIGHT - WALL, ROOM.floor)
    .rect(0, WALL - 3, WIDTH, 3, ROOM.trim)
    .rect(0, WALL, WIDTH, 1, P.ink);

  for (let x = 24; x < WIDTH; x += 48) g.rect(x, 0, 1, WALL - 3, ROOM.line);
  for (let y = WALL + 12; y < HEIGHT; y += 12) g.rect(0, y, WIDTH, 1, ROOM.plank);

  // Venetian blinds framing the Scranton wall
  for (const wx of [108, 202]) {
    g.rect(wx, 8, 36, 36, ROOM.trim).rect(wx + 2, 10, 32, 32, ROOM.line);
    for (let y = 11; y < 40; y += 3) g.rect(wx + 2, y, 32, 2, ROOM.blind);
  }

  // Framed Dunder Mifflin banner plaque centered on back wall
  g.box(150, 29, 44, 17, '#fffdf6', P.ink)
    .rect(152, 31, 40, 5, '#3b45c9')
    .rect(154, 33, 36, 1, '#fffdf6')
    .rect(155, 39, 34, 2, '#c9a046')
    .rect(159, 43, 26, 1, P.ink);

  return g;
};

/** Left-wall corkboard with colored dotpins and red string. */
const corkBoard = () => {
  const g = createGrid(64, 40).box(0, 0, 64, 40, '#c9a046', P.ink).box(2, 2, 60, 36, '#c88c5b', '#6b4426');
  for (let i = 0; i < 32; i += 1) {
    g.rect(13 + i, 11 + Math.round(i / 4), 1, 1, P.red);
    g.rect(47 - i, 16 + Math.round(i / 3.2), 1, 1, P.red);
  }
  return g
    .box(6, 7, 14, 13, '#fffdf6', P.ink)
    .rect(11, 6, 4, 3, P.red).rect(12, 6, 1, 1, '#ffffff')
    .box(41, 7, 17, 13, P.sky, P.ink)
    .rect(48, 6, 4, 3, P.blue).rect(49, 6, 1, 1, '#ffffff')
    .rect(47, 10, 5, 5, P.tan).rect(47, 9, 5, 2, P.umber)
    .box(22, 22, 19, 11, P.yellow, P.ink)
    .rect(30, 21, 4, 3, P.yellow).rect(31, 21, 1, 1, '#ffffff');
};

/** Tall right-wall office door (52px tall vs 36px humans). */
const officeDoor = () => createGrid(34, 52)
  .box(0, 0, 34, 52, '#fff9e0', P.ink)
  .box(3, 3, 28, 49, '#a66d3b', P.ink)
  .box(6, 7, 22, 16, '#c8dff4', P.ink)
  .rect(8, 9, 4, 10, '#eef7ff')
  .box(6, 27, 22, 20, '#8c5a34', P.ink)
  .rect(26, 28, 3, 4, P.yellow);

/** Proportional investigation desk (50x22, waist-high to 36px humans) with World's Best Boss mug. */
const officeDesk = () => createGrid(50, 22)
  .box(0, 0, 50, 8, '#c9a046', P.ink)
  .rect(2, 2, 46, 2, '#f7df94')
  .box(2, 7, 12, 15, '#8c5a34', P.ink)
  .box(36, 7, 12, 15, '#8c5a34', P.ink)
  .rect(6, 12, 4, 1, P.yellow).rect(40, 12, 4, 1, P.yellow)
  .rect(39, 1, 5, 4, '#fffdf6').rect(40, 2, 3, 2, '#3b45c9');

/** Human-scale CRT computer (20x17) sitting cleanly on top of the desk. */
const crtMonitor = () => createGrid(20, 17)
  .box(2, 0, 16, 11, '#fffdf6', P.ink)
  .box(4, 2, 12, 7, P.blue, P.ink)
  .rect(6, 3, 7, 1, P.yellow)
  .rect(6, 5, 8, 1, '#fff9e0')
  .rect(15, 9, 2, 1, '#17693a')
  .box(7, 10, 6, 3, '#cfc9b4', P.ink)
  .box(3, 13, 14, 4, '#fffdf6', P.ink);

/** Water cooler + Kevin's Chili Pot nook along back wall. */
const breakNook = () => createGrid(36, 28)
  // Water cooler bottle + stand
  .box(4, 1, 9, 10, '#aee0ff', P.ink).rect(6, 3, 2, 5, '#eefaff')
  .box(3, 11, 11, 17, '#fffdf6', P.ink).rect(5, 13, 7, 3, '#c5daf8')
  .rect(6, 18, 2, 2, P.blue).rect(9, 18, 2, 2, P.red)
  // Side table + Kevin's Chili Pot
  .box(17, 16, 18, 12, '#c9a046', P.ink)
  .box(20, 9, 12, 8, '#363b57', P.ink)
  .rect(18, 11, 2, 2, P.ink).rect(32, 11, 2, 2, P.ink)
  .rect(22, 10, 8, 2, '#c44624');

/** Dwight's desk with his stapler suspended inside bright amber Jell-O! */
const dwightDesk = () => createGrid(38, 18)
  .box(0, 0, 38, 7, '#c9a046', P.ink)
  .rect(2, 2, 34, 2, '#f7df94')
  .box(2, 6, 10, 12, '#8c5a34', P.ink)
  .box(26, 6, 10, 12, '#8c5a34', P.ink)
  // Stapler-in-Jell-O cube!
  .box(14, 0, 9, 6, '#ffd24a', P.ink).rect(16, 2, 5, 2, P.red)
  // Mustard mug
  .rect(29, 1, 4, 4, '#e3b02f');

/** Pam's Reception / IT desk with Dundie trophy + small terminal + desk phone. */
const pamDesk = () => createGrid(44, 18)
  .box(0, 0, 44, 7, '#c9a046', P.ink)
  .rect(2, 2, 40, 2, '#f7df94')
  .box(2, 6, 11, 12, '#8c5a34', P.ink)
  .box(31, 6, 11, 12, '#8c5a34', P.ink)
  // Small terminal
  .box(8, 0, 11, 6, '#2d3352', P.ink).rect(10, 1, 7, 3, '#8ef5b0')
  // Dundie Trophy!
  .rect(25, 0, 3, 5, '#e6bd57').rect(24, 5, 5, 2, '#5c3a21')
  // Desk phone
  .box(33, 1, 7, 4, P.ink).rect(34, 2, 3, 2, '#c5daf8');

/** Proportional office copier in lower-right corner. */
const officeCopier = () => createGrid(28, 26)
  .box(1, 0, 26, 5, '#dcd5c3', P.ink)
  .box(2, 5, 24, 21, '#f4f1e6', P.ink)
  .rect(4, 7, 14, 2, '#2d3352')
  .rect(4, 12, 20, 4, '#cfc9b4')
  .rect(4, 19, 20, 4, '#cfc9b4')
  .box(21, 1, 5, 3, '#fffdf6', P.ink);

/** Potted Scranton fern + Metal filing cabinet for back-right wall. */
const wallFern = () => createGrid(16, 24)
  .rect(5, 2, 6, 6, '#2f6d49').rect(2, 5, 12, 6, '#3fa066').rect(4, 8, 8, 4, '#17693a')
  .box(4, 12, 8, 12, '#a66d3b', P.ink);

const filingCabinet = () => createGrid(18, 28)
  .box(0, 0, 18, 28, '#8d96ab', P.ink)
  .box(2, 3, 14, 6, '#aeb6c8', P.ink).rect(7, 5, 4, 2, '#2d3352')
  .box(2, 11, 14, 6, '#aeb6c8', P.ink).rect(7, 13, 4, 2, '#2d3352')
  .box(2, 19, 14, 6, '#aeb6c8', P.ink).rect(7, 21, 4, 2, '#2d3352')
  .rect(11, 4, 3, 3, P.yellow);

// Keep the 3 clean interactive stations so Board, Computer, and Door stay prominent.
export const PLACES = [
  { id: 'board', name: 'BOARD', x: 16, y: 12, art: corkBoard, spot: { x: 48, y: 86 }, tag: 54 },
  { id: 'door', name: 'DOOR', x: 266, y: 12, art: officeDoor, spot: { x: 283, y: 86 }, tag: 2 },
  { id: 'computer', name: 'COMPUTER', x: 22, y: 132, art: officeDesk, spot: { x: 84, y: 148 }, tag: 102, solid: SOLID_PROPS[0] },
];

/** Playable Dunder Mifflin Scranton office with live props and proportional 26x36 RPG characters. */
export default class OfficeScene extends Scene {
  create() {
    this.held = new Set();
    this.near = null;
    this.locked = false;
    const add = (key, grid, x, y, depth) => this.add.image(x, y, addTexture(this, key, grid)).setOrigin(0).setDepth(depth);
    add('office-room', officeRoom(), 0, 0, 0);
    this.glow = this.add.rectangle(0, 0, 10, 10).setOrigin(0).setStrokeStyle(2, hex(P.ink)).setDepth(300).setVisible(false);

    // Non-interactive authentic Office props & live details
    add('break-nook', breakNook(), 102, 46, 72);
    add('wall-fern', wallFern(), 224, 44, 68);
    add('filing-cabinet', filingCabinet(), 242, 40, 68);
    add('dwight-desk', dwightDesk(), 134, 92, 108);
    add('pam-desk', pamDesk(), 196, 90, 106);
    add('office-copier', officeCopier(), 274, 132, 156);

    // Interactive stations (Board, Door, proportional Desk + CRT Computer)
    for (const place of PLACES) {
      const art = add(`place-${place.id}`, place.art(), place.x, place.y, place.solid ? 150 : 2);
      place.size = { w: art.width, h: art.height };
      art.setInteractive({ useHandCursor: true });
      art.on('pointerup', () => !this.locked && this.events.emit('open', place.id));
    }
    const monitor = add('office-crt', crtMonitor(), 36, 118, 152);
    monitor.setInteractive({ useHandCursor: true });
    monitor.on('pointerup', () => !this.locked && this.events.emit('open', 'computer'));

    label(this, 48, 96, 'PC DOSSIER').setDepth(155);

    this.setupLiveProps();

    // Main Investigator: Michael Scott (E001)
    this.hero = makeOfficeSprite(this, 'E001').setPosition(104, 150);
    this.facing = 'down';
    idleOffice(this.hero, 'down');

    this.cast();
    this.whenReady?.();
  }

  /** Continuous live animations on clock, chili steam, water bubbles, monitor cursor, phone & copier LEDs. */
  setupLiveProps() {
    // 1. Live wall clock above the Dunder Mifflin plaque
    this.add.rectangle(166, 7, 13, 13, hex('#fffdf6')).setOrigin(0).setStrokeStyle(1, hex(P.ink)).setDepth(3);
    const clockHand = this.add.rectangle(172, 13, 1, 4, hex(P.red)).setOrigin(0.5, 1).setDepth(4);

    // 2. Live blinking CRT cursor & screen scanline
    const crtDot = this.add.rectangle(49, 124, 2, 2, hex('#8ef5b0')).setOrigin(0).setDepth(154);

    // 3. Live chili pot rising steam puffs
    const steamA = this.add.rectangle(125, 52, 2, 2, hex('#ffffff')).setOrigin(0).setDepth(75);
    const steamB = this.add.rectangle(129, 49, 2, 2, hex('#ffffff')).setOrigin(0).setDepth(75);

    // 4. Live water cooler rising bubble
    const bubbleDot = this.add.rectangle(109, 54, 2, 2, hex('#ffffff')).setOrigin(0).setDepth(75);

    // 5. Blinking phone alert on Pam's desk & copier status LED
    const phoneLed = this.add.rectangle(234, 91, 2, 2, hex(P.red)).setOrigin(0).setDepth(110);
    const copierLed = this.add.rectangle(292, 139, 2, 2, hex('#3fa066')).setOrigin(0).setDepth(160);

    let tick = 0;
    this.time.addEvent({
      delay: 420,
      loop: true,
      callback: () => {
        tick += 1;
        clockHand.angle = (tick * 30) % 360;
        crtDot.setVisible(tick % 2 === 0);
        phoneLed.setVisible(tick % 3 !== 0);
        copierLed.setFillStyle(tick % 4 === 0 ? hex('#ffd24a') : hex('#3fa066'));
        steamA.y = 52 - (tick % 3) * 2;
        steamB.y = 50 - ((tick + 1) % 3) * 2;
        bubbleDot.y = 54 - (tick % 4);
      },
    });
  }

  /** All 4 Office characters moving, breathing, holding props, and reacting live. */
  cast() {
    // Dwight patrolling center aisle near his Jell-O stapler desk
    this.dwight = makeOfficeSprite(this, 'E002').setPosition(182, 128).setDepth(128);
    this.dwight.way = -1;
    this.dwight.rest = 1200;
    this.dwight.facing = 'down';
    idleOffice(this.dwight, 'down');
    this.dwightPlate = label(this, 0, 0, 'DWIGHT').setDepth(127);

    // Ryan pacing nervously near the copier checking his phone
    this.ryan = makeOfficeSprite(this, 'E007').setPosition(246, 158).setDepth(158);
    this.ryan.way = -1;
    this.ryan.rest = 1700;
    this.ryan.facing = 'down';
    idleOffice(this.ryan, 'down');
    this.ryanPlate = label(this, 0, 0, 'RYAN').setDepth(157);

    // Jim casually standing by the break nook / Dwight's desk, glancing toward the camera
    this.jim = makeOfficeSprite(this, 'E003').setPosition(116, 108).setDepth(108);
    this.jim.facing = 'down';
    idleOffice(this.jim, 'down');
    label(this, 116, 110, 'JIM').setDepth(107);

    // Pam by Reception / IT desk with her live tablet
    this.pam = makeOfficeSprite(this, 'E016').setPosition(222, 120).setDepth(120);
    this.pam.facing = 'down';
    idleOffice(this.pam, 'down');
    label(this, 222, 122, 'PAM').setDepth(119);

    // Jim periodically glances from Dwight toward the camera ("The Office" mockumentary beat)
    let jimStep = 0;
    this.time.addEvent({
      delay: 2800,
      loop: true,
      callback: () => {
        if (this.locked) return;
        jimStep = (jimStep + 1) % 3;
        const nextFacing = jimStep === 0 ? 'right' : 'down';
        if (nextFacing !== this.jim.facing) {
          this.jim.facing = nextFacing;
          idleOffice(this.jim, nextFacing);
        }
      },
    });

    // Live Office dialogue bubbles cycling across all characters
    let turn = 0;
    this.time.addEvent({
      delay: 5500,
      loop: true,
      callback: () => {
        if (this.locked) return;
        const line = LINES[turn % LINES.length];
        turn += 1;
        const speaker = this[line.who];
        if (!speaker) return;
        const words = bubble(this, Math.min(242, Math.max(82, speaker.x)), speaker.y - 46, line.text);
        this.time.delayedCall(3100, () => words.destroy());
      },
    });
  }

  patrolNpc(sprite, plate, minX, maxX, speed, delta, emoteKind) {
    plate.setPosition(Math.round(sprite.x - plate.width / 2), sprite.y + 2);
    const gapX = this.hero.x - sprite.x;
    const gapY = this.hero.y - sprite.y;
    const meeting = Math.abs(gapY) < 28 && Math.abs(gapX) < 34;

    if (meeting !== Boolean(sprite.sign)) {
      sprite.sign?.destroy();
      sprite.sign = meeting ? addEmote(this, 0, 0, emoteKind) : null;
    }
    sprite.sign?.setPosition(Math.round(sprite.x) + 14, sprite.y - 30);

    if (meeting || sprite.rest > 0) {
      if (!meeting) sprite.rest -= delta;
      const nextFacing = meeting ? (gapX < 0 ? 'left' : 'right') : 'down';
      if (sprite.facing !== nextFacing || sprite.walking) {
        sprite.facing = nextFacing;
        sprite.walking = false;
        idleOffice(sprite, nextFacing);
      }
      return;
    }

    sprite.posX = (sprite.posX ?? sprite.x) + (sprite.way * speed * Math.min(delta, 50)) / 1000;
    sprite.x = Math.round(sprite.posX);
    const dir = sprite.way < 0 ? 'left' : 'right';
    if (!sprite.walking || sprite.facing !== dir) {
      sprite.facing = dir;
      sprite.walking = true;
      walkOffice(sprite, dir);
    }
    if (sprite.way < 0 ? sprite.x <= minX : sprite.x >= maxX) {
      sprite.way = -sprite.way;
      sprite.rest = 2200;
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
    if (x < 14 || x > WIDTH - 14 || y < WALL + 14 || y > HEIGHT - 4) return true;
    for (const npc of [this.dwight, this.ryan]) {
      if (npc && Math.abs(y - npc.y) < 10 && Math.abs(x - npc.x) < 16 && Math.abs(x - npc.x) < Math.abs(this.hero.x - npc.x)) return true;
    }
    if (Math.hypot(x - this.jim.x, y - this.jim.y) < 14 || Math.hypot(x - this.pam.x, y - this.pam.y) < 14) return true;
    return SOLID_PROPS.some((s) => x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h);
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
      walkOffice(this.hero, this.facing);
      this.heroWalking = true;
    } else if (this.heroWalking) {
      this.heroWalking = false;
      idleOffice(this.hero, this.facing);
    }
    this.hero.setDepth(this.hero.y);

    this.patrolNpc(this.dwight, this.dwightPlate, 134, 184, 24, delta, 'confused');
    this.patrolNpc(this.ryan, this.ryanPlate, 210, 256, 22, delta, 'warning');
    this.reactStaticNpc(this.jim, 'ok');
    this.reactStaticNpc(this.pam, 'mail');
    this.look();
  }

  reactStaticNpc(sprite, emoteKind) {
    const gapX = this.hero.x - sprite.x;
    const gapY = this.hero.y - sprite.y;
    const near = Math.abs(gapY) < 28 && Math.abs(gapX) < 34;
    if (near !== Boolean(sprite.sign)) {
      sprite.sign?.destroy();
      sprite.sign = near ? addEmote(this, 0, 0, emoteKind) : null;
    }
    sprite.sign?.setPosition(Math.round(sprite.x) + 14, sprite.y - 30);
    if (near) {
      const face = gapX < -8 ? 'left' : gapX > 8 ? 'right' : 'down';
      if (sprite.facing !== face) {
        sprite.facing = face;
        idleOffice(sprite, face);
      }
    }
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
