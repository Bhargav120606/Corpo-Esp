// Checks that the Door and the Corkboard show the same people.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { doorCast } from '../src/story/doorCast.js';

const person = (employee_id) => ({ employee_id, name: employee_id, confidence: 0.5 });

test('the cast is the persons of interest first, then coworkers, four people and nobody twice', () => {
  const cast = doorCast({ persons_of_interest: [person('E007'), person('E008')] });
  assert.deepEqual(cast.map((p) => p.employee_id), ['E007', 'E008', 'E002', 'E003']);
  assert.deepEqual(cast.map((p) => p.isLead), [true, true, false, false]);
  assert.ok(doorCast({ persons_of_interest: [person('E001'), person('E016')] }).every((p) => p.employee_id !== 'E001'));
});

test('both screens use the shared cast', () => {
  for (const view of ['Board', 'Interview']) {
    assert.match(readFileSync(new URL(`../src/views/story/${view}.jsx`, import.meta.url), 'utf8'), /doorCast\(c(urrent)?\)/);
  }
});
