// Checks that every face in the start page group stays visible.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GROUP, HEAD, MIN_WIDTH, places, THROWS } from '../src/story/pixel/brawl.js';

test('no one in the group hides the face of someone else, even on a narrow screen', () => {
  for (const width of [MIN_WIDTH, 226, 400]) {
    const all = places(width, 200);
    const back = all.filter((p) => p.back);
    const front = all.filter((p) => !p.back);
    for (const line of [back, front]) line.slice(1).forEach((p, i) => assert.ok(p.x - line[i].x >= HEAD.half * 2 + 8));
    assert.ok(back[0].y + HEAD.bottom <= front[0].y + HEAD.top);
    assert.ok(front[0].x >= 14);
  }
});

test('everyone in the group throws paper and gets hit once', () => {
  const everyone = GROUP.map((_, i) => i);
  for (const side of [0, 1]) assert.deepEqual(THROWS.map((t) => t[side]).sort((a, b) => a - b), everyone);
});
