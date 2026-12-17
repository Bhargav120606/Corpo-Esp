// The likely-suspect meter: 0% until the player points things out or gets shaky answers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import PEOPLE from '../src/story/paperCut.json' with { type: 'json' };
import { POINTS, pointOut, redFlag, suspicion, toggleFlag } from '../src/story/suspicion.js';

const person = (id) => PEOPLE.find((p) => p.id === id);
const flagAll = (id) => [...person(id).logs, ...person(id).emails]
  .reduce((progress, item) => ({ ...progress, ...toggleFlag(id, item)(progress) }), {});

test('test_suspicion_meter_starts_at_zero_for_everyone', () => {
  for (const p of PEOPLE) assert.equal(suspicion({}, p.id).score, 0);
});

test('test_suspicion_ryans_real_evidence_is_red_flags', () => {
  const ryan = person('E007');
  const byText = (t) => ryan.logs.find((l) => l.text.includes(t));
  assert.equal(redFlag(byText('312 client')), 'Done in the middle of the night');
  assert.equal(redFlag(byText('"Price plan"')), 'Sends company data to a personal address');
  assert.equal(redFlag(byText('Printed Client List')), 'Copied or printed private files');
  assert.match(redFlag(ryan.emails[0]), /PaperPlex/);
  assert.equal(redFlag(byText('Logged in')), null);
});

test('test_suspicion_innocent_files_are_all_ordinary', () => {
  for (const id of ['E008', 'E002', 'E003']) {
    for (const item of [...person(id).logs, ...person(id).emails]) assert.equal(redFlag(item), null, `${id} ${item.id}`);
  }
});

test('test_suspicion_pointing_out_everything_fills_the_culprit_and_barely_moves_innocents', () => {
  assert.equal(suspicion(flagAll('E007'), 'E007').score, 100);
  for (const id of ['E008', 'E002', 'E003']) {
    const items = person(id).logs.length + person(id).emails.length;
    assert.ok(suspicion(flagAll(id), id).score <= items * POINTS.ordinary, id);
    assert.ok(suspicion(flagAll(id), id).score < 50, id);
  }
});

test('test_suspicion_point_out_twice_takes_it_back', () => {
  const item = person('E007').emails[2];
  const once = toggleFlag('E007', item)({});
  assert.equal(suspicion(once, 'E007').score, POINTS.redFlag);
  assert.deepEqual(pointOut(item), once.flags.E007[item.id]);
  const twice = toggleFlag('E007', item)(once);
  assert.equal(suspicion(twice, 'E007').score, 0);
});

test('test_suspicion_shaky_answers_and_confessions_add_straight_answers_do_not', () => {
  const chats = { E007: [
    { role: 'investigator', text: 'Where were you?' },
    { role: 'suspect', text: 'Home asleep.', answer_check: 'Evasive' },
    { role: 'suspect', text: 'I was at my desk.', answer_check: 'Consistent' },
    { role: 'suspect', text: 'Uh, mostly.', answer_check: 'nervous_partial' },
    { role: 'suspect', text: 'Okay, okay. You got me, Michael.', answer_check: 'Consistent' },
  ] };
  assert.equal(suspicion({ chats }, 'E007').score, 10 + 10 + POINTS.confession);
});
