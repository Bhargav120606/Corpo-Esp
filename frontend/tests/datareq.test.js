// Data Request stage: the JS port must match agents/datareq.py exactly, and keep the key secret.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as dr from '../src/story/datareq.js';

// Vectors printed by agents/datareq.py (build_task).
const VECTORS = [
  { seed: 1, branch: 'Dublin', dataset: 'Q3 vendor payment ledger', purpose: 'fraud investigation', auth: 'AUTH-9829-Z', channel: 'codebook', plain: 'GZYW', encoded: 'MNZS', steps: ['dataset', 'auth', 'purpose'] },
  { seed: 1234, branch: 'Pune', dataset: 'ATM maintenance schedule', purpose: 'regulator query', auth: 'AUTH-9734-B', channel: 'codebook', plain: 'SZIZ', encoded: 'RMSM', steps: ['purpose', 'auth', 'branch'] },
  { seed: 2024, branch: 'Austin', dataset: 'ATM maintenance schedule', purpose: 'fraud investigation', auth: 'AUTH-7167-N', channel: 'phone', plain: 'QRTI', encoded: 'HIZR', steps: ['dataset', 'auth', 'purpose'] },
];

function solveSteps(sessionId) {
  const task = dr.peek(sessionId);
  task.steps.forEach((s) => dr.sendStep(sessionId, s, task[s]));
  return task;
}

test('datareq rng matches the Python known vector', () => {
  const rng = new dr.Rng(1);
  assert.deepEqual([rng.below(1000), rng.below(1000), rng.below(1000)], [627, 2, 527]);
});

test('datareq buildTask matches the Python port for pinned seeds', () => {
  for (const v of VECTORS) {
    const t = dr.buildTask(v.seed);
    assert.deepEqual(
      { branch: t.branch, dataset: t.dataset, purpose: t.purpose, auth: t.auth, channel: t.channel, plain: t.plain, encoded: dr.applyCipher(t.plain, t.cipher), steps: t.steps },
      { branch: v.branch, dataset: v.dataset, purpose: v.purpose, auth: v.auth, channel: v.channel, plain: v.plain, encoded: v.encoded, steps: v.steps },
    );
  }
});

test('datareq cipher is a derangement that round-trips', () => {
  for (let seed = 0; seed < 50; seed += 1) {
    const { cipher } = dr.buildTask(seed);
    assert.deepEqual(Object.values(cipher).sort().join(''), dr.ALPHABET);
    assert.ok(Object.entries(cipher).every(([k, v]) => k !== v));
    assert.equal(dr.applyCipher(dr.applyCipher('HELLO', cipher), dr.invertCipher(cipher)), 'HELLO');
  }
});

test('datareq start public payload hides the code and the key', () => {
  const brief = dr.start(99);
  const task = dr.peek(brief.session_id);
  const blob = JSON.stringify(brief);
  assert.ok(!blob.includes(`"${task.plain}"`) && !blob.includes(`"${dr.applyCipher(task.plain, task.cipher)}"`));
  assert.ok(!/cipher|plain|correct/.test(blob));
  assert.equal(brief.current.options.length, 4);
});

test('datareq wrong choice bounces and the third strike fails the run', () => {
  const brief = dr.start(5);
  const task = dr.peek(brief.session_id);
  const step = task.steps[0];
  const wrong = task.options[step].find((o) => o !== task[step]);
  let result;
  for (let i = 0; i < dr.MAX_STRIKES; i += 1) result = dr.sendStep(brief.session_id, step, wrong);
  assert.equal(result.failed, true);
  assert.equal(result.current, null);
  assert.equal(dr.inbox(brief.session_id)[0].subject, 'Request bounced');
});

test('datareq chart needs the unlock and the right channel, then decodes the reply', () => {
  const brief = dr.start(31);
  const sessionId = brief.session_id;
  const task = dr.peek(sessionId);
  assert.equal(dr.chart(sessionId, task.channel), null);
  solveSteps(sessionId);
  const wrong = dr.CHANNELS.find((c) => c !== task.channel);
  assert.equal(dr.chart(sessionId, wrong), null);
  const { chart } = dr.chart(sessionId, task.channel);
  const encoded = dr.applyCipher(task.plain, task.cipher);
  assert.ok(dr.inbox(sessionId).at(-1).body_snippet.includes(encoded));
  const result = dr.answer(sessionId, [...encoded].map((c) => chart[c]).join('').toLowerCase());
  assert.equal(result.solved, true);
});

test('datareq live client falls back to the offline task when the API has no such endpoints', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404, headers: { 'content-type': 'application/json' } });
  try {
    const { createClient } = await import('../src/api.js');
    const client = createClient('live');
    const brief = await client.datareqStart(77);
    assert.equal(brief.session_id, dr.start(77).session_id);
    const task = dr.peek(brief.session_id);
    for (const step of task.steps) await client.datareqSend(brief.session_id, step, task[step]);
    const inbox = await client.datareqInbox(brief.session_id);
    assert.ok(inbox.at(-1).body_snippet.includes(dr.applyCipher(task.plain, task.cipher)));
    assert.equal((await client.datareqChart(brief.session_id, task.channel)).channel, task.channel);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('datareq wrong answer costs a strike and unknown sessions return null', () => {
  const brief = dr.start(41);
  const task = solveSteps(brief.session_id);
  const result = dr.answer(brief.session_id, task.plain === 'ZZZZ' ? 'AAAA' : 'ZZZZ');
  assert.equal(result.ok, false);
  assert.equal(result.strikes, 1);
  assert.equal(dr.sendStep('nope', 'branch', 'x'), null);
  assert.equal(dr.inbox('nope'), null);
});
