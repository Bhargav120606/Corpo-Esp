// Checks the demo scoring, the scripted suspects and the corkboard layout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createClient } from '../src/api.js';
import { scoreCall } from '../src/demo/scoring.js';
import { demoOfficeThoughts, EMPLOYEE_DIRECTORY, getEmployeeBadge, inferAnswerCheck, OFFICE_COWORKERS, scriptedAnswer } from '../src/demo/suspects.js';
import { doorCast } from '../src/story/doorCast.js';
import { CARD, clampTo, freeSpot, toggleString } from '../src/story/boardLayout.js';
import { OFFICE_FACINGS, OFFICE_FRAME, officeActorFrame } from '../src/story/pixel/officeActors.js';
import { detailedPortrait, portrait } from '../src/story/pixel/people.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/mock/${name}.json`, import.meta.url)));
const cases = read('cases');
const keysOf = (c) => c.evidence.filter((e) => e.key).map((e) => e.evidence_id);
const call = (c, over) => scoreCall(c, { employee_id: c.persons_of_interest[0].employee_id, verdict: 'accuse', evidence_ids: keysOf(c), verified_chain: true, interviewed: true, ...over });

test('careful work scores 100, and the account owner in case 3 should be cleared', () => {
  assert.deepEqual([call(cases[0]).score, call(cases[0]).outcome], [100, 'case_solved']);
  assert.equal(call(cases[1]).outcome, 'case_solved');
  assert.equal(call(cases[2]).outcome, 'wrong_call');
  assert.equal(call(cases[2], { verdict: 'clear' }).score, 100);
});

test('weak work scores less', () => {
  assert.equal(call(cases[0], { evidence_ids: [], verified_chain: false, interviewed: false }).outcome, 'partly_solved');
  assert.equal(call(cases[0], { employee_id: 'E008' }).outcome, 'wrong_call');
  assert.equal(call(cases[0], { verdict: 'need_more' }).outcome, 'partly_solved');
  assert.ok(call(cases[0], { evidence_ids: cases[0].evidence.map((e) => e.evidence_id) }).score < 100);
});

test('every mock person of interest answers, with a known mood', () => {
  for (const p of cases.flatMap((c) => c.persons_of_interest)) {
    for (const q of ['Where were you at 02:10?', 'Why the USB drive?', 'Was that login really you?', 'asdf']) {
      const a = scriptedAnswer(p.employee_id, q);
      assert.ok(a.answer && ['calm', 'nervous', 'angry', 'cooperative'].includes(a.mood) && a.source === 'scripted');
    }
  }
});

test('the story file holds no secrets', () => {
  assert.ok(read('story').characters.length >= 8);
  assert.ok(!/"(stance|secret)"/.test(JSON.stringify(read('story'))));
});

test('cards fill free places and stay on the board', () => {
  const size = { w: 740, h: 520 };
  const pins = [];
  for (let i = 0; i < 12; i += 1) pins.push(freeSpot(size, pins));
  const clash = pins.some((a, i) => pins.some((b, j) => j > i && Math.abs(a.x - b.x) < CARD.w && Math.abs(a.y - b.y) < CARD.h));
  assert.equal(clash, false);
  assert.ok(clampTo(size, { x: 9999, y: -50 }).x + CARD.w <= size.w);
  assert.deepEqual(toggleString(toggleString([], 'a', 'b'), 'b', 'a'), []);
});

test('office coworkers answer at the door with answer_check and confessional thoughts', async () => {
  const validChecks = new Set(['Consistent', 'Nervous partial', 'Evasive', 'Defensive']);
  const validMoods = new Set(['calm', 'nervous', 'angry', 'cooperative']);
  for (const coworker of OFFICE_COWORKERS) {
    for (const q of ['What happened with PaperPlex?', 'Did you see the email?', 'Hello']) {
      const reply = scriptedAnswer(coworker.employee_id, q);
      assert.ok(reply.answer);
      assert.ok(validMoods.has(reply.mood));
      assert.ok(validChecks.has(reply.answer_check));
      assert.ok(reply.thought);
    }
  }
  assert.equal(OFFICE_COWORKERS.length, 4);
  assert.ok(!OFFICE_COWORKERS.some((w) => w.employee_id === 'E001'));
  const thoughts = demoOfficeThoughts('CASE-001');
  assert.equal(thoughts.length, 4);
  assert.ok(!thoughts.some((t) => t.employee_id === 'E001'));
  assert.ok(thoughts.every((t) => t.employee_id && t.name && t.thought && t.tag));
  assert.equal(
    inferAnswerCheck('nervous', "Why? Look, I'm just trying to hit my numbers. Ask me something specific."),
    'Evasive',
  );
  const badge = getEmployeeBadge('E007', { isLead: true });
  assert.deepEqual(
    { id: badge.employee_id, dept: badge.department, dev: badge.device_id, resigned: badge.resigned, left: badge.resignation_date },
    { id: 'E007', dept: 'Sales', dev: 'D007', resigned: true, left: '2026-12-06' },
  );

  const api = createClient('demo');
  const viaApi = await api.officeThoughts('CASE-002');
  assert.ok(viaApi.some((t) => t.employee_id === 'E002'));
  assert.equal(portrait('E002', 'nervous').cells.length, 32 * 32);
  assert.equal(detailedPortrait('E002', 'nervous').cells.length, 72 * 92);
  for (const eid of ['E001', 'E002', 'E003', 'E007', 'E016']) {
    for (const facing of OFFICE_FACINGS) {
      for (const step of [0, 1, 2, 3]) {
        const frame = officeActorFrame(eid, facing, step);
        assert.equal(frame.cells.length, OFFICE_FRAME.w * OFFICE_FRAME.h);
      }
    }
  }
});

test('door ID card shows the real record for every employee, not made-up fields', () => {
  // Arrange: the employee records the data generator wrote
  const rows = readFileSync(new URL('../../data/generated/employees.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1);

  // Act and assert: each card matches its row (Oscar used to get "Case Lead, Scranton Branch")
  assert.equal(Object.keys(EMPLOYEE_DIRECTORY).length, rows.length);
  for (const row of rows) {
    const [id, name, department, role, device, personal, status, left] = row.split(',');
    const badge = getEmployeeBadge(id, { isLead: true, role: 'Case Lead' });
    assert.deepEqual(
      [badge.name, badge.department, badge.role, badge.device_id, badge.personal_email, badge.resigned, badge.resignation_date],
      [name, department, role, device, personal, status === 'resigned', left],
    );
    const [first, last] = name.toLowerCase().split(' ');
    assert.equal(badge.email, `${first}.${last}@dundermifflin.example`);
  }

  // The door lineup gives a person of interest their real job title
  const cast = doorCast({ persons_of_interest: [{ employee_id: 'E009', name: 'Oscar Martinez' }] });
  assert.equal(cast[0].role, 'Senior Accountant');
  assert.equal(cast.length, 4);
});
