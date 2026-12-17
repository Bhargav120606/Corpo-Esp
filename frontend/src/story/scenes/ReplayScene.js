import { Scene } from 'phaser';
import * as items from '../pixel/items.js';
import { P } from '../pixel/palette.js';
import { castSpec, firstName, makeSprite, stand, walk } from '../pixel/cast.js';
import { formatMb, gapLabel, sceneFor } from '../steps.js';
import { addEmote, addTexture, bubble, HEIGHT, hex, label, WIDTH } from './kit.js';

// Where things stand. Nothing overlaps, so labels and moving items always have free space.
const DOOR = { x: 10, y: 26 };
const CABINET = { x: 58, y: 44 };
const CABINET_FRONT = { x: 72, y: 62 };
const DESK = { x: 112, y: 84 };
const MONITOR = { x: 133, y: 60 };
const SCREEN = { x: 148, y: 70 };
const BIN = { x: 100, y: 96 };
const PRINTER = { x: 206, y: 78 };
const WINDOW = { x: 196, y: 8, w: 114, h: 52 };
const CLOUD = { x: 276, y: 26 };
const SKY = { x: 298, y: 24 };
const SEAT = { x: 148, y: 138 };
const DOORSTEP = { x: 46, y: 103 };
const EMOTE = { x: 166, y: 121 };
const EXIT = { x: 26, y: 56 };
const ENTRY = { x: 26, y: 100 };

const TOTAL = { fill: P.yellow, colour: P.ink };
const DANGER = { fill: P.red };
const short = (text, max = 17) => (text.length > max ? `${text.slice(0, max - 2)}..` : text);

/**
 * Acts out replay steps one at a time.
 * Control it with play(), pause(), setSpeed() and seek(). It emits 'step' (index) and 'end'.
 */
export default class ReplayScene extends Scene {
  init({ steps }) {
    this.steps = steps;
    this.acts = sceneFor(steps);
    this.index = -1;
    this.playing = false;
    this.speed = 1;
    this.actors = [];
    this.run = 0;
  }

  create() {
    const add = (key, grid, { x, y }, depth) => this.add.image(x, y, addTexture(this, key, grid)).setOrigin(0).setDepth(depth);
    add('room', items.room(WIDTH, HEIGHT, 78), { x: 0, y: 0 }, 0);
    for (const time of ['day', 'dusk', 'night']) addTexture(this, `window-${time}`, items.windowView(WINDOW.w, WINDOW.h, time));
    this.view = this.add.image(WINDOW.x, WINDOW.y, 'window-day').setOrigin(0).setDepth(1);
    this.cloud = this.add.image(CLOUD.x, CLOUD.y, addTexture(this, 'cloud', items.cloud())).setDepth(2);
    this.door = add('door', items.door(), DOOR, 2);
    this.cabinet = add('cabinet', items.cabinet(), CABINET, 3);
    add('desk', items.desk(), DESK, 4);
    add('monitor', items.monitor(), MONITOR, 5);
    this.printer = add('printer', items.printer(), PRINTER, 4);
    add('plant', items.plant(), { x: 284, y: 84 }, 4);
    this.night = this.add.rectangle(0, 0, WIDTH, HEIGHT, hex(P.ink), 0).setOrigin(0).setDepth(20);

    addTexture(this, 'paper', items.paper());
    addTexture(this, 'envelope', items.envelope());
    addTexture(this, 'envelope-bad', items.badEnvelope());
    addTexture(this, 'packet', items.packet());
    addTexture(this, 'usb-ok', items.usbStick(false));
    addTexture(this, 'usb-bad', items.usbStick(true));
    this.people = new Map([...new Set(this.acts.map((a) => a.actor))].map((id) => [id, makeSprite(this, castSpec(id)).setDepth(10).setVisible(false)]));
    this.person = this.people.get(this.acts[0].actor);
    this.frame = this.add.rectangle(2, 2, WIDTH - 4, HEIGHT - 4).setOrigin(0).setStrokeStyle(4, hex(P.yellow)).setDepth(70).setVisible(false);
    this.setScenery(this.steps[0]);
    this.whenReady?.();
  }

  // ---- controls ----

  play() {
    if (this.playing) return;
    this.playing = true;
    this.setFrozen(false);
    if (this.busy) return; // it was paused in the middle of a step
    this.show(this.index >= this.steps.length - 1 ? 0 : this.index + 1);
  }

  pause() {
    this.playing = false;
    this.setFrozen(true);
  }

  setSpeed(speed) {
    this.speed = speed;
    this.tweens.timeScale = speed;
    this.time.timeScale = speed;
  }

  /** Jump to a step. When paused, that one step still plays so the picture matches the text. */
  seek(index) {
    this.setFrozen(false);
    this.show(index);
  }

  setFrozen(frozen) {
    this.time.paused = frozen;
    if (frozen) this.tweens.pauseAll();
    else this.tweens.resumeAll();
  }

  // ---- one step ----

  show(index) {
    this.clear();
    const step = this.steps[index];
    this.run += 1;
    const { run } = this;
    this.index = index;
    this.busy = true;
    this.events.emit('step', index);

    const act = () => {
      this.setScenery(step);
      this.frame.setVisible(step.key);
      if (step.key) this.note(WIDTH / 2, 160, 'KEY EVIDENCE', TOTAL);
      this.perform(step);
      this.time.delayedCall(step.source === 'login' ? 2300 : 2000, () => run === this.run && this.finish());
    };

    // Skip quiet hours with a short card. At high speed it would flicker, so it is left out.
    const gap = index > 0 && this.speed <= 4 ? gapLabel(step.gapMs) : '';
    if (!gap) {
      act();
      return;
    }
    const curtain = this.keep(this.add.rectangle(0, 0, WIDTH, HEIGHT, hex(P.ink)).setOrigin(0).setDepth(80));
    const text = this.note(WIDTH / 2, 78, gap, { colour: P.yellow, scale: 2 }).setDepth(81);
    this.time.delayedCall(800, () => {
      if (run !== this.run) return;
      curtain.destroy();
      text.destroy();
      act();
    });
  }

  finish() {
    this.busy = false;
    if (!this.playing) return;
    if (this.index < this.steps.length - 1) {
      this.show(this.index + 1);
    } else {
      this.playing = false;
      this.events.emit('end');
    }
  }

  clear() {
    this.time.removeAllEvents();
    this.time.addEvent({ delay: 520, loop: true, callback: () => this.bob() });
    this.tweens.killAll();
    this.actors.forEach((a) => a.destroy());
    this.actors = [];
    this.frame.setVisible(false);
    this.printer.setX(PRINTER.x);
    this.cabinet.setX(CABINET.x);
    this.door.setX(DOOR.x);
    this.cloud.setScale(1);
  }

  /** Remember an object so it is removed when the step changes. */
  keep(object) {
    this.actors.push(object);
    return object;
  }

  note(x, y, text, style) {
    return this.keep(label(this, x, y, text, style));
  }

  setScenery(step) {
    const [, hh, mm] = /T(\d{2}):(\d{2})/.exec(step.timestamp);
    const time = items.timeOfDay(Number(hh));
    this.view.setTexture(`window-${time}`);
    this.night.setFillStyle(hex(P.ink), { day: 0, dusk: 0.15, night: 0.4 }[time]);
    this.plate?.destroy();
    this.plate = label(this, 262, 144, this.actor === 'intruder' ? 'UNKNOWN' : firstName(this.actor).toUpperCase());
    this.clock?.destroy();
    this.clock = label(this, 141, 27, `${hh}:${mm}`, { colour: time === 'night' ? P.yellow : P.cream, scale: 2 });
    this.place(SEAT, 'up');
  }

  get actor() {
    return this.acts[Math.max(0, this.index)].actor;
  }

  /** Puts the person of this step somewhere, and hides everyone else. */
  place({ x, y }, facing) {
    this.person = this.people.get(this.actor);
    this.people.forEach((sprite) => sprite.setVisible(sprite === this.person));
    this.restY = y;
    stand(this.person, facing).setPosition(x, y);
  }

  bob() {
    if (this.person.anims.isPlaying) return;
    this.person.y = this.person.y === this.restY ? this.restY - 1 : this.restY;
  }

  emote(kind, { x, y } = EMOTE) {
    const sign = this.keep(addEmote(this, x, y + 5, kind));
    this.tweens.add({ targets: sign, y, duration: 180, ease: 'Back.easeOut' });
  }

  say(text) {
    this.keep(bubble(this, 232, 122, text));
  }

  perform(step) {
    const { emote, say } = this.acts[this.index];
    if (emote) this.emote(emote, step.verb === 'fail' ? DOORSTEP : EMOTE);
    if (say) this.say(say);
    const actions = {
      'file_access:take': () => this.files(step, CABINET_FRONT, SCREEN),
      'file_access:open': () => this.files(step, CABINET_FRONT, SCREEN),
      'file_access:delete': () => this.files(step, SCREEN, BIN),
      'email:out': () => this.email(step, SCREEN, SKY),
      'email:in': () => this.email(step, SKY, SCREEN),
      'email:phish': () => this.phish(),
      'email:click': () => this.clickLink(),
      'email:report': () => this.report(),
      'usb:insert': () => this.usb(step),
      'usb:copy': () => this.usb(step),
      'print:print': () => this.print(step),
      'login:enter': () => this.login(step),
      'login:fail': () => this.failedLogin(step),
      'network:send': () => this.network(step),
    };
    actions[`${step.source}:${step.verb}`]?.(); // an unknown log type still shows its caption
  }

  /** Move a sprite from a to b along a small arc, then remove it. */
  fly(texture, a, b, { delay = 0, duration = 900, arc = 18 } = {}) {
    const sprite = this.keep(this.add.image(a.x, a.y, texture).setDepth(50).setVisible(false));
    const path = { t: 0 };
    this.tweens.add({
      targets: path,
      t: 1,
      delay,
      duration,
      ease: 'Sine.easeInOut',
      onStart: () => sprite.setVisible(true),
      onUpdate: () => sprite.setPosition(
        Math.round(a.x + (b.x - a.x) * path.t),
        Math.round(a.y + (b.y - a.y) * path.t - Math.sin(path.t * Math.PI) * arc),
      ),
      onComplete: () => sprite.destroy(),
    });
  }

  shake(object, x) {
    this.tweens.add({ targets: object, x: x + 1, duration: 60, yoyo: true, repeat: 8, onComplete: () => object.setX(x) });
  }

  files(step, from, to) {
    for (let i = 0; i < Math.min(8, step.count); i += 1) this.fly('paper', from, to, { delay: i * 130, duration: 750 });
    if (from === CABINET_FRONT) this.shake(this.cabinet, CABINET.x);
    const verb = { take: 'COPIED', open: 'OPENED', delete: 'DELETED' }[step.verb];
    this.note(64, 118, `${step.count > 1 ? `${step.count} FILES` : 'FILE'} ${verb}`, step.verb === 'delete' ? DANGER : undefined);
    if (step.mb) this.note(64, 102, formatMb(step.mb), TOTAL);
  }

  email(step, from, to) {
    for (let i = 0; i < Math.min(4, step.events.length); i += 1) this.fly('envelope', from, to, { delay: i * 220, duration: 1300, arc: 8 });
    this.note(252, 63, short(step.target || 'mail'));
    if (step.mb) this.note(222, 118, formatMb(step.mb), TOTAL);
  }

  phish() {
    this.fly('envelope-bad', SKY, SCREEN, { duration: 1400, arc: 8 });
    this.note(252, 63, 'FAKE HELPDESK', DANGER);
    this.note(62, 144, 'PHISHING EMAIL', DANGER);
  }

  clickLink() {
    this.note(62, 144, 'LINK CLICKED', DANGER);
    this.note(252, 63, 'FAKE HELPDESK', DANGER);
    for (let i = 0; i < 5; i += 1) this.fly('packet', SCREEN, SKY, { delay: 200 + i * 160, duration: 800, arc: 8 });
  }

  report() {
    this.fly('envelope-bad', SCREEN, BIN, { duration: 1100 });
    this.note(62, 144, 'REPORTED', { fill: P.green });
  }

  usb(step) {
    const stick = this.keep(this.add.image(80, 130, step.risky ? 'usb-bad' : 'usb-ok').setDepth(50));
    this.tweens.add({ targets: stick, x: 104, y: 102, duration: 500, ease: 'Sine.easeOut' });
    this.note(62, 144, step.risky ? 'UNKNOWN USB' : 'COMPANY USB', step.risky ? DANGER : undefined);
    if (step.verb !== 'copy' || !step.mb) return;
    let counter = null;
    for (let i = 1; i <= 8; i += 1) { // count up in whole steps
      this.time.delayedCall(450 + i * 100, () => {
        counter?.destroy();
        counter = this.note(44, 118, formatMb((step.mb * i) / 8), TOTAL);
      });
    }
  }

  print(step) {
    this.shake(this.printer, PRINTER.x);
    const tray = { x: PRINTER.x + 16, y: PRINTER.y + 2 };
    for (let i = 0; i < Math.min(4, step.pages || 1); i += 1) {
      this.fly('paper', tray, { x: PRINTER.x + 44 + i * 5, y: PRINTER.y + 28 }, { delay: 200 + i * 260, duration: 600, arc: 12 });
    }
    this.note(222, 120, `${step.pages} PAGES`, TOTAL);
  }

  badge(step, text) {
    const style = { fill: step.risky ? P.red : P.green };
    this.note(56, 8, step.target || 'unknown', style);
    this.note(62, 144, text, style);
  }

  login(step) {
    this.badge(step, step.risky ? 'OUTSIDE LOGIN' : 'LOGGED IN');
    this.place(ENTRY, 'down');
    const trip = { t: 0 };
    this.tweens.add({
      targets: trip,
      t: 1,
      delay: 350,
      duration: 1400,
      onUpdate: () => {
        // down from the door first, then across to the desk
        const down = Math.min(1, trip.t / 0.25);
        const across = Math.max(0, (trip.t - 0.25) / 0.75);
        walk(this.person, across ? 'right' : 'down')
          .setPosition(Math.round(ENTRY.x + (SEAT.x - ENTRY.x) * across), Math.round(ENTRY.y + (SEAT.y - ENTRY.y) * down));
      },
      onComplete: () => this.place(SEAT, 'up'),
    });
  }

  failedLogin(step) {
    const n = step.events.length;
    this.badge(step, n > 1 ? `${n} FAILED TRIES` : 'FAILED LOGIN');
    this.place(ENTRY, 'up');
    this.shake(this.door, DOOR.x);
  }

  network(step) {
    if (this.actor === 'intruder') { // stolen files walk out of the door
      for (let i = 0; i < 12; i += 1) this.fly('paper', SCREEN, EXIT, { delay: i * 95, duration: 800, arc: 14 });
      this.shake(this.door, DOOR.x);
    } else {
      for (let i = 0; i < 14; i += 1) this.fly('packet', SCREEN, CLOUD, { delay: i * 85, duration: 700, arc: 10 });
      this.tweens.add({ targets: this.cloud, scale: 1.12, duration: 300, yoyo: true, repeat: 2 });
    }
    this.note(252, 63, short(step.target || 'network'));
    this.note(222, 118, formatMb(step.mb), TOTAL);
  }
}
