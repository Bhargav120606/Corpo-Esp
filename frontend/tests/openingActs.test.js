import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAPTER_1_ACTS, CHAPTER_2_ACTS, FINALE_ACTS } from '../src/story/openingActs.js';
import { SHOTS } from '../src/story/pixel/filmShots.js';

const SETS = { 'Chapter 1': CHAPTER_1_ACTS, 'Chapter 2': CHAPTER_2_ACTS, 'Case Closed': FINALE_ACTS };

for (const [name, acts] of Object.entries(SETS)) {
  test(`${name} opening: every act names a picture that exists`, () => {
    assert.ok(acts.length > 5);
    for (const act of acts) assert.ok(SHOTS[act.shot], `no shot called ${act.shot}`);
  });

  test(`${name} opening: a line has a speaker, a silent moment has a wait`, () => {
    for (const act of acts) {
      if (act.text) assert.ok(act.who, `"${act.text}" has no speaker`);
      else assert.ok(act.wait > 0, `${act.shot} is silent and has no wait`);
    }
  });
}

test('every shot has a camera and a paint function', () => {
  for (const [name, shot] of Object.entries(SHOTS)) {
    assert.ok(Array.isArray(shot.cam) && shot.cam.length > 0, `${name} has no camera`);
    assert.equal(typeof shot.paint, 'function', `${name} has no paint function`);
  }
});

test('the story still says what the script says', () => {
  const lines = CHAPTER_1_ACTS.map((a) => a.text).filter(Boolean);
  assert.ok(lines.includes('My stapler. In a dessert.'));
  assert.ok(lines.includes('Dwight. Stop. Out.'));
  assert.ok(CHAPTER_2_ACTS.map((a) => a.text).includes('NOW, Pam!'));
});
