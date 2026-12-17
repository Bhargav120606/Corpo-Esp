import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { activityOf, checkDecision, culpritOf, NOBODY } from '../src/story/decide.js';
import { doorCast } from '../src/story/doorCast.js';

const cases = JSON.parse(readFileSync(new URL('../public/mock/cases.json', import.meta.url), 'utf8'));
const list = Array.isArray(cases) ? cases : cases.cases ?? Object.values(cases);
const byId = (id) => list.find((c) => c.case_id === id);

test('test_decide_known_cases_have_the_right_culprit', () => {
  assert.equal(culpritOf(byId('CASE-001')), 'E007');
  assert.equal(culpritOf(byId('CASE-002')), 'E011');
  assert.equal(culpritOf(byId('CASE-003')), NOBODY); // a stolen password, not Pam
});

test('test_decide_pick_is_right_only_for_the_culprit', () => {
  const c = byId('CASE-001');
  assert.equal(checkDecision(c, 'E007').right, true);
  assert.equal(checkDecision(c, 'E003').right, false);
  assert.equal(checkDecision(c, NOBODY).right, false);
  assert.match(checkDecision(c, 'E007').why, /Ryan/);
});

test('test_decide_unknown_case_falls_back_to_the_strongest_lead', () => {
  const c = { case_id: 'CASE-999', persons_of_interest: [{ employee_id: 'E010', confidence: 0.2 }, { employee_id: 'E012', confidence: 0.8 }] };
  assert.equal(culpritOf(c), 'E012');
  assert.equal(culpritOf({ case_id: 'CASE-998', persons_of_interest: [] }), NOBODY);
});

test('test_decide_every_seat_has_activity_to_show', () => {
  for (const c of list) {
    for (const p of doorCast(c)) {
      const lines = activityOf(c, p);
      assert.ok(lines.length >= 1 && lines.every((l) => typeof l === 'string' && l.length), `${c.case_id} ${p.employee_id}`);
    }
  }
  const [ryan] = doorCast(byId('CASE-001'));
  assert.match(activityOf(byId('CASE-001'), ryan)[0], /Downloaded/);
});
