// Checks that the people behind the Operation Paper Cut memo do not stand on each other.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CAST, seats, STEP } from '../src/story/pixel/poster.js';

test('the five people behind the memo have room for their heads, even on a phone', () => {
  const all = seats(0, CAST.length * STEP.min);
  all.slice(1).forEach((x, i) => assert.ok(x - all[i] >= 34));
});
