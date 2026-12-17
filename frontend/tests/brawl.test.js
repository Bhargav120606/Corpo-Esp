// Checks that nobody in the start page fight stands on someone else.
import assert from 'node:assert/strict';
import test from 'node:test';
import { homes, MIN_WIDTH, PAIRS } from '../src/story/pixel/brawl.js';

test('all fighters have their own place, even on a narrow screen', () => {
  for (const width of [MIN_WIDTH, 278, 400]) {
    const all = homes(width, 200).flatMap((p) => [{ x: p.left, y: p.y }, { x: p.right, y: p.y }]);
    assert.equal(all.length, PAIRS.length * 2);
    for (const a of all) {
      assert.ok(a.x >= 9 && a.x <= width - 9);
      assert.ok(all.every((b) => a === b || Math.abs(a.x - b.x) >= 18 || Math.abs(a.y - b.y) >= 26));
    }
  }
});
