// Checks that the mock files keep to the shared contract and that the demo-mode logic works.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkLinks, createClient, summariseCase } from '../src/api.js';
import { formatRange, percent } from '../src/format.js';
import { buildReport } from '../src/report.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/mock/${name}.json`, import.meta.url)));
const alerts = read('alerts');
const cases = read('cases');
const evaluation = read('eval');

test('mock alerts match contract 5.2 and the counts in eval.json', () => {
  for (const a of alerts) {
    assert.match(a.alert_id, /^A-\d{4}$/);
    assert.ok(['rule', 'isolation_forest', 'autoencoder', 'email_shield'].includes(a.detector_type));
    assert.ok(['low', 'medium', 'high', 'critical'].includes(a.severity));
    assert.ok(a.score >= 0 && a.score <= 1 && a.employee_id);
    a.event_ids.forEach((id) => assert.match(id, /^[feupln]-\d{5}$/));
    assert.ok(a.first_seen <= a.last_seen);
  }
  for (const [type, { alerts: n }] of Object.entries(evaluation.by_detector)) {
    assert.equal(alerts.filter((a) => a.detector_type === type).length, n);
  }
});

test('mock cases match contract 5.4', () => {
  const ids = cases.flatMap((c) => c.timeline.map((t) => t.event_id));
  assert.equal(new Set(ids).size, ids.length);
  for (const c of cases) {
    const events = new Set(c.timeline.map((t) => t.event_id));
    assert.deepEqual(c.timeline.map((t) => t.timestamp), c.timeline.map((t) => t.timestamp).sort());
    assert.ok(c.evidence.every((e) => events.has(e.event_id) && /^[0-9a-f]{64}$/.test(e.sha256)));
    const related = alerts.filter((a) => c.alert_ids.includes(a.alert_id));
    assert.equal(related.length, c.alert_ids.length);
    assert.ok(related.every((a) => a.event_ids.every((id) => events.has(id))));
  }
});

test('checkLinks accepts a good chain and rejects an edited one', () => {
  assert.deepEqual(checkLinks(cases[0]), { case_id: cases[0].case_id, chain_valid: true, checked: cases[0].evidence.length });
  const edited = structuredClone(cases[0]);
  edited.evidence[2].sha256 = 'f'.repeat(64);
  assert.equal(checkLinks(edited).chain_valid, false);
});

test('summary, report and formatting', () => {
  const s = summariseCase(cases[0]);
  assert.equal(s.top_person.employee_id, cases[0].persons_of_interest[0].employee_id);
  assert.equal(s.alert_count, cases[0].alert_ids.length);
  const report = buildReport(cases[0], alerts);
  assert.ok(report.includes(cases[0].evidence[0].sha256) && report.includes('not verdicts'));
  assert.equal(percent(0.914), '91%');
  assert.equal(percent(undefined), 'n/a');
  assert.equal(formatRange('2026-12-03T02:10:00+05:30', '2026-12-03T09:20:00+05:30'), '3 Dec, 02:10 to 09:20');
});

test('demo client supports multi-submitter auth and authenticated comments', async () => {
  const api = createClient('demo');
  const submitters = await api.submitters();
  assert.ok(submitters.length >= 4);

  await assert.rejects(() => api.addComment('CASE-001', 'No auth', null), /Authentication required/);

  const alton = await api.login('alton', 'shield-alton');
  const pam = await api.register('pam', 'Pam Beesly', 'Reviewer', 'pass1234');
  await api.addComment('CASE-001', 'First review note', alton.token);
  const c2 = await api.addComment('CASE-001', 'Second review note', pam.token);

  const list = await api.comments('CASE-001');
  assert.deepEqual(list.map((c) => c.author_username), ['alton', 'pam']);

  await assert.rejects(() => api.deleteComment('CASE-001', c2.comment_id, alton.token), /own comments/);
  await api.deleteComment('CASE-001', c2.comment_id, pam.token);
  assert.equal((await api.comments('CASE-001')).length, 1);
});
