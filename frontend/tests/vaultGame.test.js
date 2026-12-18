// Checkpoint 4: the badge-log audit at the vault.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditLost, auditWon, buildLog, DECOYS, flagRow, LIVES, rank, score, startAudit, THREATS,
} from '../src/story/vaultGame.js';

test('vaultGame log has the right mix of leaks, look-alikes and normal lines, sorted by time', () => {
  for (let seed = 0; seed < 60; seed += 1) {
    const { rows } = buildLog(seed);
    assert.equal(rows.filter((r) => r.kind === 'leak').length, THREATS);
    assert.equal(rows.filter((r) => r.kind === 'decoy').length, DECOYS);
    assert.equal(rows.filter((r) => r.kind === 'normal').length, 8);
    assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
    assert.deepEqual(rows.map((r) => r.time), [...rows.map((r) => r.time)].sort());
    rows.forEach((r) => assert.ok(r.who && r.what && r.why && /^\d\d:\d\d$/.test(r.time)));
  }
});

test('vaultGame log is the same for a seed and differs across seeds', () => {
  assert.deepEqual(buildLog(9), buildLog(9));
  const sets = new Set(Array.from({ length: 40 }, (_, s) => buildLog(s).rows.filter((r) => r.kind === 'leak').map((r) => r.title).sort().join('|')));
  assert.ok(sets.size > 4);
});

test('vaultGame flagging every leak wins without losing a stapler', () => {
  const log = buildLog(5);
  let state = startAudit();
  log.rows.filter((r) => r.kind === 'leak').forEach((r) => { ({ state } = flagRow(state, log, r.id)); });
  assert.equal(auditWon(state, log), true);
  assert.equal(state.lives, LIVES);
});

test('vaultGame a wrong flag costs a stapler and the same row cannot be flagged twice', () => {
  const log = buildLog(5);
  const decoy = log.rows.find((r) => r.kind === 'decoy');
  const once = flagRow(startAudit(), log, decoy.id);
  assert.equal(once.state.lives, LIVES - 1);
  assert.equal(once.row.id, decoy.id);
  const twice = flagRow(once.state, log, decoy.id);
  assert.equal(twice.row, null);
  assert.equal(twice.state.lives, LIVES - 1);
});

test('vaultGame losing every stapler ends the audit and further flags do nothing', () => {
  const log = buildLog(2);
  let state = startAudit();
  log.rows.filter((r) => r.kind !== 'leak').slice(0, LIVES).forEach((r) => { ({ state } = flagRow(state, log, r.id)); });
  assert.equal(auditLost(state), true);
  const leak = log.rows.find((r) => r.kind === 'leak');
  assert.equal(flagRow(state, log, leak.id).row, null);
});

test('vaultGame the hijacked login explains that Pam is a victim', () => {
  const hijack = Array.from({ length: 80 }, (_, s) => buildLog(s).rows).flat().find((r) => r.title === 'Hijacked login');
  assert.match(hijack.why, /victim/);
});

test('vaultGame score falls 300 for each wrong flag and never goes below 100', () => {
  // Arrange / Act / Assert: no wrong flags, one, two, and more than the game allows
  assert.equal(score({ lives: 3 }), 1000);
  assert.equal(score({ lives: 2 }), 700);
  assert.equal(score({ lives: 1 }), 400);
  assert.equal(score({ lives: -5 }), 100);
  assert.equal(rank(1000), 'Head of Security');
  assert.equal(rank(100), 'Intern with a Flashlight');
});
