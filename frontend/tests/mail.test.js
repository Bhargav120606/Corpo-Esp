// Checks the email helpers, the email mock files and the demo quarantine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createClient } from '../src/api.js';
import { scoreCall } from '../src/demo/scoring.js';
import * as m from '../src/os/mailModel.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/mock/${name}.json`, import.meta.url)));
const mails = read('mail');
const inspections = read('mail-inspect');
const campaigns = read('campaigns');
const cases = read('cases');

// The demo client reads its files with fetch. Serve them from disk here.
globalThis.fetch = async (url) => {
  const body = readFileSync(new URL(`../public/mock/${url.split('/mock/')[1]}`, import.meta.url), 'utf8');
  return { ok: true, status: 200, text: async () => body };
};

test('each verdict has its own chip', () => {
  assert.deepEqual(['safe', 'suspicious', 'phishing', 'impersonation'].map((v) => m.riskChip(v).tone), ['safe', 'suspicious', 'phishing', 'impersonation']);
  assert.equal(m.riskChip(undefined).label, 'Not scored');
});

test('finds links that go somewhere else', () => {
  assert.equal(m.linkMismatch('https://dundermifflin.example/password', 'https://dundermifflin-helpdesk.example/verify'), true);
  assert.equal(m.linkMismatch('dundermifflin.example', 'https://dundermifflin.example.evil.example/'), true);
  assert.equal(m.linkMismatch('dundermifflin.example', 'https://portal.dundermifflin.example/login'), false);
  assert.equal(m.linkMismatch('See the offer', 'https://staplerco.example/offers'), false);
  assert.equal(m.linkMismatch('', ''), false);
});

test('reads names, domains and the age of a domain', () => {
  assert.equal(m.nameFromAddress('pam.beesly@dundermifflin.example'), 'Pam Beesly');
  assert.equal(m.domainOf('IT Support <it@a-b.example>'), 'a-b.example');
  assert.equal(m.domainAge({ registered_date: '2026-12-01' }, '2026-12-04T09:00:00+05:30'), 'Registered 3 days before this email');
  assert.equal(m.domainAge({ registered_date: '2026-12-07' }, '2026-12-04T09:00:00+05:30'), '');
  assert.equal(m.domainAge(null, '2026-12-04'), '');
});

test('the inspector accepts flat and nested answers', () => {
  const nested = m.normaliseInspect({ headers: { from: 'a@b.example', spf: 'fail' }, link: { text: 'x', url: 'y' }, linked_case_ids: ['CASE-002'], linked_campaign_id: 'CAMP-001', signals: [] });
  const flat = m.normaliseInspect({ from_address: 'a@b.example', spf: 'fail', link_text: 'x', link_url: 'y', case_ids: ['CASE-002'], campaign_id: 'CAMP-001' });
  for (const key of ['from', 'spf', 'link_text', 'link_url', 'campaign_id', 'case_ids', 'signals']) assert.deepEqual(nested[key], flat[key]);
});

test('the plain summary uses the strongest signals but not the text model', () => {
  const text = m.explain({ verdict: 'phishing', signals: [{ name: 'a', detail: 'Text classifier probability 0.78' }, { name: 'b', detail: 'The link goes elsewhere' }] });
  assert.match(text, /^This email looks like phishing.*The link goes elsewhere\.$/);
  assert.equal(m.explain({ explanation: 'From the API.', signals: [] }), 'From the API.');
});

test('mock emails match contract v3', () => {
  const byId = new Map(mails.map((x) => [x.event_id, x]));
  assert.equal(byId.size, mails.length);
  for (const x of mails) {
    assert.ok(x.verdict in m.VERDICTS && x.risk >= 0 && x.risk <= 1);
    const sum = inspections[x.event_id].signals.reduce((n, s) => n + s.weight, 0);
    assert.ok(Math.abs(sum - x.risk) < 0.05, `${x.subject}: ${sum} and ${x.risk}`);
    assert.match(x.from_address, /\.example$/);
  }
  const [helpdesk, ceo] = campaigns;
  assert.deepEqual(helpdesk.stats, { sent: 8, clicked: 2, reported: 1 });
  assert.equal(ceo.kind, 'impersonation');
  for (const c of campaigns) assert.ok(c.recipients.every((r) => byId.has(r.event_id)));
  const pamCase = cases.find((c) => helpdesk.linked_case_ids.includes(c.case_id));
  assert.equal(pamCase.persons_of_interest[0].employee_id, 'E016');
  assert.deepEqual(pamCase.timeline.map((t) => t.kind).filter(Boolean), ['phishing_email', 'phishing_click', 'report']);
  // The harmless look-alikes are not flagged.
  for (const address of ['it-support@dundermifflin.example', 'news@staplerco.example', 'michael.scott@dundermifflin.example']) {
    assert.ok(mails.filter((x) => x.from_address === address).every((x) => x.verdict === 'safe'));
  }
});

test('quarantine moves mail, lowers the threat count and earns the contained points', async () => {
  const api = createClient('demo');
  const before = await api.campaigns();
  assert.equal(m.activeThreats(before), 2);
  const c = cases.find((x) => x.campaign_ids.includes('CAMP-001'));
  const call = { employee_id: 'E016', verdict: 'clear', evidence_ids: c.evidence.filter((e) => e.key).map((e) => e.evidence_id), verified_chain: true, interviewed: true };
  assert.equal((await api.accuse(c.case_id, call)).score, 85);

  assert.equal((await api.quarantine('CAMP-001')).quarantined, true);
  await api.quarantine('CAMP-001'); // doing it twice is fine
  const after = await api.campaigns();
  assert.equal(m.activeThreats(after), 1);
  assert.equal(m.mailInFolder(mails, 'quarantine', m.folderSets(after)).length, 8);
  assert.equal(m.mailInFolder(mails, 'inbox', m.folderSets(after)).length, mails.length - 8);
  const scored = await api.accuse(c.case_id, call);
  assert.deepEqual([scored.score, scored.contained, scored.breakdown.contained], [100, true, 15]);
  assert.equal(m.toWarn(after[0]).length, 7);
  await assert.rejects(() => api.quarantine('CAMP-999'), /no campaign/);
  // No campaign means nothing to contain, so the evidence is worth 40.
  const other = scoreCall(cases[0], { ...call, employee_id: 'E007', verdict: 'accuse', evidence_ids: cases[0].evidence.filter((e) => e.key).map((e) => e.evidence_id) });
  assert.deepEqual([other.score, other.breakdown.evidence, other.breakdown.contained], [100, 40, 0]);
});
