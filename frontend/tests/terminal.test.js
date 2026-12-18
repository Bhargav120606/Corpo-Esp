// Checks the terminal commands with a small fake desktop.
import assert from 'node:assert/strict';
import test from 'node:test';
import { simClock } from '../src/os/clock.js';
import { parseCommand, runCommand, toId } from '../src/os/terminal.js';
import { breakdownRows } from '../src/story/breakdown.js';

function fakeEnv() {
  const list = [{ campaign_id: 'CAMP-001', quarantined: false, sender: 'a@b.example', sender_domain: 'b.example', stats: { sent: 8, clicked: 2 } }];
  const opened = [];
  return {
    opened, mode: 'demo', campaigns: () => list, scan: async () => null, onVerified: () => {}, open: (id) => opened.push(id),
    quarantine: async () => { list[0].quarantined = true; },
    client: {
      cases: async () => [{ case_id: 'CASE-001', severity: 'high', title: 'A leak' }],
      verify: async (id) => { if (id !== 'CASE-002') throw new Error(`There is no case called ${id}.`); return { chain_valid: true, checked: 6 }; },
    },
  };
}

test('reads a command line', () => {
  assert.deepEqual(parseCommand('  VERIFY   case-2 '), { name: 'verify', args: ['case-2'] });
  assert.deepEqual(['CASE-002', 'case-2', '2', 'x', undefined].map((t) => toId('CASE', t)), ['CASE-002', 'CASE-002', 'CASE-002', '', '']);
});

test('runs the commands', async () => {
  const env = fakeEnv();
  const say = async (line) => (await runCommand(line, env)).lines.join('\n');
  assert.match(await say('help'), /quarantine CAMP-001/);
  assert.match(await say('cases'), /CASE-001 {2}high/);
  assert.match(await say('scan'), /Scan complete/);
  assert.match(await say('verify CASE-002'), /CHAIN VALID, 6 items/);
  assert.match(await say('quarantine camp-1'), /in quarantine/);
  assert.match(await say('quarantine CAMP-001'), /already/);
  assert.match(await say('campaigns'), /quarantined/);
  await say('open mail');
  assert.deepEqual(env.opened, ['mail']);
});

test('mistakes get a friendly answer', async () => {
  const env = fakeEnv();
  for (const line of ['dance', 'verify', 'verify CASE-999', 'quarantine', 'quarantine CAMP-9', 'open paint']) {
    const result = await runCommand(line, env);
    assert.ok(result.bad && result.lines.length, line);
  }
  assert.match((await runCommand('dance', env)).lines[0], /Type help/);
  assert.deepEqual((await runCommand('', env)).lines, []);
});

test('the desktop clock starts in the story', () => {
  assert.equal(simClock(0), 'Fri 4 Dec, 09:00');
  assert.equal(simClock(3661), 'Fri 4 Dec, 10:01');
});

test('the score breakdown reads the names the API may use', () => {
  const rows = breakdownRows({ verdict: 40, evidence: 10, verified: 10, interview: 0, contained: 15 });
  assert.deepEqual(rows.map((r) => r.points), [40, 10, 10, 0, 15]);
  assert.deepEqual(breakdownRows(undefined), []);
});

test('fix needs a scan first, then fixes the threat step by step', async () => {
  const env = fakeEnv();
  const state = { found: [], fixed: {} };
  env.scanos = { found: () => state.found, fixed: () => state.fixed, markFixed: (id) => { state.fixed[id] = true; } };
  const shown = [];
  env.say = (text, replace) => shown.push({ text, replace });
  const say = async (line) => (await runCommand(line, env)).lines.join('\n');

  assert.match(await say('fix THR-101'), /run a scan first/);
  state.found = ['THR-101', 'THR-102'];
  assert.match(await say('fix nope'), /Which threat/);
  assert.match(await say('fix THR-103'), /was not found by a scan/);
  const out = await say('fix thr-101');
  assert.match(out, /Stopping process kbd_helper\.exe/);
  assert.match(out, /THR-101 is fixed/);
  assert.equal(state.fixed['THR-101'], true);
  assert.ok(shown.some((s) => s.replace && /100%/.test(s.text)), 'shows progress while it works');
  assert.match(await say('fix THR-101'), /already fixed/);
  assert.match(await say('fix all'), /1 threat fixed/);
  assert.match(await say('fix all'), /already fixed/);
  assert.match(await say('help'), /fix THR-101/);
});
