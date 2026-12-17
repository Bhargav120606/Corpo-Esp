import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { arms, boss, createBossRoom, mug, SHOT, toy } from '../src/story/pixel/bossRoom.js';

import { computerGuide, officeGuide } from '../src/story/guide.js';
import { doorCast } from '../src/story/doorCast.js';
import { CASE_ID, checkPick } from '../src/story/whoDidIt.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const people = JSON.parse(read('../src/story/paperCut.json'));
const logFiles = ['emails', 'logins', 'file_access', 'print_logs'].map((name) => read(`../../data/generated/${name}.csv`)).join('\n');

test('the logs and emails stay small', () => {
  assert.equal(people.length, 4);
  for (const p of people) {
    assert.ok(p.emails.length <= 3, p.name);
    assert.ok(p.logs.length <= 6, p.name);
    assert.deepEqual(p.logs.map((l) => l.time), p.logs.map((l) => l.time).sort(), `${p.name}: logs are in order`);
  }
});

test('every email and log comes from the generated data', () => {
  for (const p of people) for (const row of [...p.emails, ...p.logs]) assert.ok(logFiles.includes(`\n${row.id},${row.time},${p.id},`), row.id);
});

test('the boss fits his frame in every mood and pose', () => {
  const filled = (g) => g.cells.filter(Boolean).length;
  for (const mood of ['calm', 'worried', 'angry']) for (const mouth of [0, 1, 2]) assert.ok(filled(boss({ mood, mouth })) > 5000);
  for (const pose of ['folded', 'up', 'slam']) assert.ok(filled(arms(pose)) > 800);
  for (const g of [mug(), toy()]) { // a free edge means that nothing is cut off
    for (let x = 0; x < g.w; x += 1) assert.equal(g.cells[x], null);
  }
  assert.ok(SHOT.w <= 130 && typeof createBossRoom === 'function');
});

test('only the strongest lead of the case is the right answer', () => {
  const [demo] = JSON.parse(read('../public/mock/cases.json')).filter((c) => c.case_id === CASE_ID);
  assert.deepEqual(people.filter((p) => checkPick(demo, people, p.id).right).map((p) => p.name), ['Ryan Howard']);
  assert.equal(checkPick(demo, people, 'E007').clues.length, 3);
  assert.equal(checkPick(demo, people, 'E003').clues.length, 0);
});

test('the door shows the same four people, with live and with demo data', () => {
  const ids = people.map((p) => p.id);
  for (const path of ['../public/mock/cases.json', '../../output/cases.json']) {
    const c = JSON.parse(read(path)).find((x) => x.case_id === CASE_ID);
    assert.deepEqual(doorCast(c).map((p) => p.employee_id), ids);
  }
});

test('the boss leads from the computer to the door and then to the answer', () => {
  const at = (state) => officeGuide({ total: 4, checked: 0, talked: 0, solved: false, ...state });
  assert.equal(at({}).goal, 'computer');
  assert.equal(at({ checked: 2 }).goal, 'computer');
  assert.equal(at({ checked: 4 }).goal, 'door');
  assert.ok(!at({ checked: 4 }).ask && at({ checked: 4, talked: 1 }).ask && at({ checked: 4, talked: 4 }).ask);
  assert.ok(!at({ checked: 4, talked: 4, solved: true }).ask);
  const pc = (state) => computerGuide({ total: 4, checked: 0, ...state }).point;
  assert.deepEqual([pc({}), pc({ name: 'Jim' }), pc({ name: 'Jim', emailsOpen: true, checked: 1, isChecked: true }), pc({ checked: 4 })], ['people', 'emails', 'people', 'back']);
});
