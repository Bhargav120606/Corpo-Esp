// Checkpoint 3 opening: Pam sends an encrypted message to another branch, plays a maze, then decodes the reply.
// Pure logic (message check, maze, cipher) plus a tiny saved state. The story text is all in this file.
import db from '../localDb.js';
import { ALPHABET, applyCipher, invertCipher, makeCipher, Rng } from './datareq.js';

// ---- Story text: change these lines to change what Michael asks for and how the branch answers ----
export const MESSAGE = 'Please confirm the access code for the Q3 price plan.';
export const FROM_BRANCH = { name: 'Dunder Mifflin Scranton', short: 'Scranton office' };
export const TO_BRANCH = { name: 'Dunder Mifflin Harlow Branch', short: 'Harlow branch' };
export const REPLY_SUBJECT = 'Re: Q3 price plan';
export const REPLY_LEAD = 'Message received. Our encrypted access code is';

export const CUTSCENE = [
  { who: 'michael', text: 'Pam! Come over here, quick.' },
  { who: 'pam', text: 'Michael, it is already late...' },
  { who: 'michael', text: 'I know, I know. We have to send an encrypted message to our other branch.' },
  { who: 'michael', text: `This is what you write: "${MESSAGE}"` },
  { who: 'pam', text: 'But how do I even talk to them? They must have their own way of speaking.' },
  { who: 'michael', text: 'Please, Pam. Look it up online, see how they write and how our two branches connect.' },
  { who: 'pam', text: 'Okay, fine. I will do it.' },
];

export const GUIDE_LINES = {
  guide: 'I really think I should go and send that message. Let me open Send Message.',
  sent: 'Finally, the work is done.',
  arrived: 'Oh, a message came back. I should really check it out.',
  done: 'Got it! The code checks out, and the branch even sent a joke.',
};

// ---- Stages, in order ----
export const STAGES = ['webcam', 'cutscene', 'guide', 'compose', 'maze', 'sent', 'arrived', 'decode', 'done'];
const KEY = 'pamMission';

/** Loose match: ignores case, punctuation and extra spaces, so a small typo in a comma does not block Pam. */
export const normalise = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const messageMatches = (typed, expected = MESSAGE) => normalise(typed) === normalise(expected);

/** The coded reply: four random letters (the real code) and the same four letters after the cipher. */
export function buildReply(seed) {
  const rng = new Rng((seed ^ 0x5bd1e995) >>> 0);
  const cipher = makeCipher(rng);
  const plain = Array.from({ length: 4 }, () => ALPHABET[rng.below(26)]).join('');
  return { plain, encoded: applyCipher(plain, cipher), chart: invertCipher(cipher) };
}

export const checkCode = (seed, typed) => String(typed ?? '').trim().toUpperCase() === buildReply(seed).plain;

// ---- The maze: from the office (top left) to the other branch (bottom right) ----
export const DIRS = { up: [0, -1, 1, 4], right: [1, 0, 2, 8], down: [0, 1, 4, 1], left: [-1, 0, 8, 2] };

/**
 * open[i] holds the passages out of cell i: 1 up, 2 right, 4 down, 8 left.
 * Every run differs a little: the size, which corner the office is in, a few loops (so there is more than one route),
 * 2x2 "rooms" like the ship's rooms, and three relay stations to pass through. Depth-first carving keeps every cell reachable.
 */
export function makeMaze(seed, cols, rows) {
  const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
  const w = cols ?? [11, 13, 15][rng.below(3)];
  const h = rows ?? [7, 8, 9][rng.below(3)];
  const open = new Array(w * h).fill(0);
  const seen = new Array(w * h).fill(false);
  const start = [rng.below(2) ? w - 1 : 0, rng.below(2) ? h - 1 : 0];
  const goal = [w - 1 - start[0], h - 1 - start[1]];
  const join = (x, y, [dx, dy, here, there]) => { open[y * w + x] |= here; open[(y + dy) * w + x + dx] |= there; };
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const stack = [start];
  seen[start[1] * w + start[0]] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = rng.shuffle(Object.values(DIRS)).filter(([dx, dy]) => inside(x + dx, y + dy) && !seen[(y + dy) * w + x + dx]);
    if (!options.length) { stack.pop(); continue; }
    join(x, y, options[0]);
    seen[(y + options[0][1]) * w + x + options[0][0]] = true;
    stack.push([x + options[0][0], y + options[0][1]]);
  }
  const apart = ([x, y], [bx, by]) => Math.abs(x - bx) + Math.abs(y - by);
  const rooms = [];
  for (let tries = 0; tries < 40 && rooms.length < 3; tries += 1) {
    const room = [rng.below(w - 1), rng.below(h - 1)];
    const clear = [start, goal].every(([sx, sy]) => sx < room[0] - 1 || sx > room[0] + 2 || sy < room[1] - 1 || sy > room[1] + 2);
    if (clear && rooms.every((r) => apart(r, room) > 4)) rooms.push(room);
  }
  rooms.forEach(([x, y]) => {
    join(x, y, DIRS.right); join(x, y, DIRS.down);
    join(x + 1, y + 1, DIRS.left); join(x + 1, y + 1, DIRS.up);
  });
  for (let i = 0; i < Math.round((w * h) / 12); i += 1) { // knock out a few walls: loops, so there is more than one way
    const x = rng.below(w);
    const y = rng.below(h);
    const dir = Object.values(DIRS)[rng.below(4)];
    if (inside(x + dir[0], y + dir[1])) join(x, y, dir);
  }
  const taken = new Set([start.join(','), goal.join(',')]);
  const relays = [];
  for (let tries = 0; tries < 80 && relays.length < 3; tries += 1) {
    const cell = [rng.below(w), rng.below(h)];
    if (!taken.has(cell.join(',')) && relays.every((r) => apart(r, cell) > 4)) { relays.push(cell); taken.add(cell.join(',')); }
  }
  return { cols: w, rows: h, open, start, goal, rooms, relays };
}

/** One step in a direction; a wall means the player stays where they are. */
export function step(maze, [x, y], dir) {
  const [dx, dy, bit] = DIRS[dir];
  return maze.open[y * maze.cols + x] & bit ? [x + dx, y + dy] : [x, y];
}

export const atGoal = (maze, [x, y]) => x === maze.goal[0] && y === maze.goal[1];

/** Breadth-first shortest path length, used by tests to prove the maze can be finished. */
export function shortestPath(maze) {
  const dist = new Map([[maze.start.join(','), 0]]);
  const queue = [maze.start];
  while (queue.length) {
    const here = queue.shift();
    for (const dir of Object.keys(DIRS)) {
      const next = step(maze, here, dir);
      const k = next.join(',');
      if (!dist.has(k)) { dist.set(k, dist.get(here.join(',')) + 1); queue.push(next); }
    }
  }
  return dist.get(maze.goal.join(',')) ?? -1;
}

// ---- Saved state (local database, so "Start over" wipes it and a reload keeps the place) ----
const listeners = new Set();
let lastRaw;
let lastValue = null;

// The same object comes back until the stored text changes, which React needs from a store snapshot.
function read() {
  const raw = db.get('game', KEY) ?? null;
  if (raw !== lastRaw) {
    lastRaw = raw;
    try { lastValue = raw ? JSON.parse(raw) : null; } catch { lastValue = null; }
  }
  return lastValue;
}

function write(next) {
  db.set('game', KEY, JSON.stringify(next));
  listeners.forEach((fn) => fn());
}

export const getMission = () => read();
export const subscribeMission = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** A new run: a new seed, so the maze and the code differ every time. */
export function startMission(seed = Math.floor(Math.random() * 2 ** 31)) {
  write({ stage: 'webcam', seed });
  return read();
}

export function setStage(stage) {
  const now = read() ?? startMission();
  if (STAGES.indexOf(stage) < 0 || now.stage === stage) return now;
  write({ ...now, stage });
  return read();
}

export const stageAtLeast = (mission, stage) => !!mission && STAGES.indexOf(mission.stage) >= STAGES.indexOf(stage);
