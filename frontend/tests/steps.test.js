// Checks that timelines from both the mock files and the live API become sensible replay steps.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildSteps, gapLabel, parseEvent, totalsAt } from '../src/story/steps.js';

const cases = JSON.parse(readFileSync(new URL('../public/mock/cases.json', import.meta.url)));
const parse = (source, description) => parseEvent({ source, description });

test('reads the wording used by the live API', () => {
  assert.equal(parse('network', 'Network HTTPS:443 to paper-share-drop.example (340.0 MB out)').target, 'paper-share-drop.example');
  assert.equal(parse('network', 'Network HTTPS:443 to paper-share-drop.example (340.0 MB out)').mb, 340);
  const mail = parse('email', 'Email (outbound) to a.b99@mailbox.example "Client list" [attachment: x.xlsx, 2.1 MB]');
  assert.deepEqual([mail.verb, mail.target, mail.mb], ['out', 'mailbox.example', 2.1]);
  const usb = parse('usb', 'Copied 150 files (400 MB) to unregistered USB USB-UNK-7F3A9C21');
  assert.deepEqual([usb.verb, usb.count, usb.mb, usb.risky], ['copy', 150, 400, true]);
  assert.equal(parse('login', 'Failed login from 185.220.101.47 (Bucharest, RO)').verb, 'fail');
  assert.equal(parse('login', 'Successful login from 10.20.1.17 (Bengaluru Office)').risky, false);
  assert.equal(parse('print', 'Printed Meeting agenda.pdf (2 pages, internal)').pages, 2);
});

test('reads the wording used by the mock files', () => {
  const c = cases[0];
  const steps = buildSteps(c.timeline, { everything: true });
  assert.equal(steps.reduce((n, s) => n + s.events.length, 0), c.timeline.length);
  assert.ok(steps.every((s) => s.verb !== 'other' && s.caption));
  assert.equal(steps.find((s) => s.count === 6)?.caption, 'Took copies of 6 files, 20 MB in total');
  assert.ok(steps.some((s) => s.verb === 'enter' && s.risky));
});

test('bundles a burst even when other events are mixed in', () => {
  const t0 = Date.parse('2026-12-03T02:10:00+05:30');
  const timeline = Array.from({ length: 300 }, (_, i) => ({
    event_id: `x${i}`, employee_id: 'E007', timestamp: new Date(t0 + i * 6000).toISOString(),
    ...(i % 50 === 25
      ? { source: 'network', description: 'Network HTTPS:443 to a.example (1.0 MB out)' }
      : { source: 'file_access', description: 'Downloaded /a/b.xlsx (confidential, 512 KB)' }),
  }));
  const steps = buildSteps(timeline, { everything: true });
  assert.equal(steps.length, 2);
  assert.equal(steps[0].count, 294);
  assert.equal(totalsAt(steps, 0).files, 294);
});

test('marks key evidence and names long gaps', () => {
  const c = cases[2];
  const keyIds = new Set(c.evidence.filter((e) => e.key).map((e) => e.event_id));
  const steps = buildSteps(c.timeline, { keyIds });
  assert.ok(steps.filter((s) => s.key).length >= 3);
  assert.equal(gapLabel(3 * 3_600_000), '3 h later');
  assert.equal(gapLabel(60_000), '');
});

test('a phishing case shows the fake email, the click and the report', () => {
  const steps = buildSteps(cases[2].timeline);
  assert.deepEqual(steps.filter((s) => s.source === 'email').map((s) => s.verb).slice(0, 3), ['phish', 'click', 'report']);
  assert.equal(steps.find((s) => s.verb === 'phish').index < steps.find((s) => s.verb === 'fail').index, true);
});
