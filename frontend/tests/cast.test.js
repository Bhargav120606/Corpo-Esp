// Checks which look each job gets, and who is on stage in each replay step.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { castFrame, castSpec, FACINGS, firstName, roleLook } from '../src/story/pixel/cast.js';
import { buildSteps, sceneFor } from '../src/story/steps.js';

const cases = JSON.parse(readFileSync(new URL('../public/mock/cases.json', import.meta.url)));
const csv = readFileSync(new URL('../../data/generated/employees.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));

test('jobs map to looks', () => {
  const looks = [['Sales Manager', 'Sales'], ['Sales Representative', 'Sales'], ['Receptionist', 'HR'], ['Senior Accountant', 'Finance'], ['IT Administrator', 'IT'], ['Recruiter', 'HR'], ['Warehouse Lead', 'Operations'], ['Pilot', 'Sky']];
  assert.deepEqual(looks.map(([r, d]) => roleLook(r, d)), ['sales_manager', 'sales_rep', 'reception', 'finance', 'it', 'hr', 'operations', null]);
  assert.deepEqual([castSpec('E001').outfit, castSpec('E001').item], ['blazer', 'mug']);
  assert.deepEqual([castSpec('E016').outfit, castSpec('E016').item], ['hoodie', 'headset']);
  assert.equal(castSpec('intruder').outfit, 'hood');
});

test('every employee in the data has a sprite and the right name', () => {
  for (const [id, name, department, role] of csv) {
    assert.equal(firstName(id), name.split(' ')[0]);
    assert.ok(roleLook(role, department), role);
    for (const facing of FACINGS) for (const step of [0, 1, 2]) assert.equal(castFrame(castSpec(id), facing, step).cells.length, 16 * 24);
  }
  assert.ok(castSpec('E999').skin); // someone new still gets a plain look
});

test('phishing steps get their signs, then the intruder arrives and leaves', () => {
  const steps = buildSteps(cases[2].timeline, { everything: true });
  const acts = sceneFor(steps);
  const act = (verb) => acts[steps.findIndex((s) => s.verb === verb)];
  assert.deepEqual([act('phish').emote, act('click').emote, act('report').emote], ['mail', 'warning', 'ok']);
  assert.equal(act('phish').actor, 'E016');
  assert.equal(act('send').actor, 'intruder');
  steps.forEach((s, i) => { if (s.verb === 'enter' && !s.risky) assert.equal(acts[i].actor, 'E016'); });
  // No phishing email means no intruder, even when a login came from outside.
  assert.ok(sceneFor(buildSteps(cases[0].timeline)).every((a) => a.actor !== 'intruder'));
});
