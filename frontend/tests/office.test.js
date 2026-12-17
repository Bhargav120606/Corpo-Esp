import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

// Phaser needs a browser. The layout of the office does not need Phaser.
// module.register also works on Node 20 (registerHooks needs Node 22 or newer).
const loader = `export async function resolve(name, context, next) {
  if (name === 'phaser') return { url: 'data:text/javascript,export class Scene {} export default {}', shortCircuit: true };
  return next(name, context);
}`;
register(`data:text/javascript,${encodeURIComponent(loader)}`, import.meta.url);
const { isBlocked, placeOf, PLACES, START, WORKERS } = await import('../src/story/scenes/OfficeScene.js');
const { officeActorFrame } = await import('../src/story/pixel/officeActors.js');

test('Michael can walk from his start to the board, the door and the computer', () => {
  const key = (x, y) => `${x},${y}`;
  const seen = new Set([key(START.x, START.y)]);
  const queue = [[START.x, START.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const [nx, ny] = [x + dx, y + dy];
      if (seen.has(key(nx, ny)) || isBlocked(nx, ny)) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  const reached = [...seen].map((k) => k.split(',').map(Number));
  for (const { id, spot } of PLACES) assert.ok(reached.some(([x, y]) => Math.hypot(x - spot.x, y - spot.y) < 4), id);
});

test('workers sit apart from each other and each has an own look', () => {
  const places = WORKERS.map(placeOf);
  places.forEach((a, i) => places.slice(i + 1).forEach((b) => {
    assert.ok(Math.abs(a.x - b.x) >= 26 || Math.abs(a.y - b.y) >= 36, `${WORKERS[i].name} overlaps someone`);
  }));
  const looks = WORKERS.map(({ id }) => officeActorFrame(id, 'down', 0).cells.join());
  assert.equal(new Set(looks).size, WORKERS.length);
});
