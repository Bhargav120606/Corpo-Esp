// The local database keeps the game in localStorage, one entry per table.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    raw: m,
  };
}
const local = fakeStorage();
const session = fakeStorage();
Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: session, configurable: true });
const db = (await import('../src/localDb.js')).default;

test('test_local_db_rows_save_to_one_localstorage_entry_per_table', () => {
  db.set('story', 'games', { demo: { currentCase: 'CASE-001' } });
  db.update('game', 'briefed', (old) => [...(old ?? []), 'CASE-001']);
  assert.deepEqual(db.get('story', 'games'), { demo: { currentCase: 'CASE-001' } });
  assert.deepEqual(JSON.parse(local.getItem('corpoesp:v1:game')), { briefed: ['CASE-001'] });
  assert.deepEqual(db.tables(), ['game', 'story']);
  db.remove('game', 'briefed');
  assert.equal(db.get('game', 'briefed', 'none'), 'none');
});

test('test_local_db_old_session_save_is_adopted_once', () => {
  session.setItem('branch_shield_problem', 'helpdesk');
  db.adopt('game', 'problem', 'branch_shield_problem', String);
  assert.equal(db.get('game', 'problem'), 'helpdesk');
  assert.equal(session.getItem('branch_shield_problem'), null);
});

test('test_local_db_damaged_table_is_empty_and_reset_clears_all', () => {
  local.setItem('corpoesp:v1:broken', '{not json');
  assert.deepEqual(db.all('broken'), {});
  db.reset();
  assert.deepEqual(db.tables(), []);
  assert.equal([...local.raw.keys()].filter((k) => k.startsWith('corpoesp:')).length, 0);
});
