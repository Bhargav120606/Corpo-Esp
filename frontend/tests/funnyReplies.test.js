import test from 'node:test';
import assert from 'node:assert/strict';
import { funnyReply } from '../src/story/funnyReplies.js';

test('funnyReply always contains the decoded code and is stable per seed', () => {
  assert.equal(funnyReply(7, 'ABCD'), funnyReply(7, 'ABCD'));
  for (let s = 0; s < 30; s += 1) assert.ok(funnyReply(s, 'WXYZ').includes('WXYZ'));
});

test('funnyReply differs between runs', () => {
  const all = new Set(Array.from({ length: 40 }, (_, s) => funnyReply(s, 'ABCD')));
  assert.ok(all.size > 10);
});
