// Window manager rules and the links that open apps.
import assert from 'node:assert/strict';
import test from 'node:test';
import { APPS } from '../src/os/apps/registry.js';
import { buildHtmlDocument, escapeHtml, HTML_TABS } from '../src/os/htmlModel.js';
import { appForHash } from '../src/os/links.js';
import * as m from '../src/os/windowModel.js';

const area = { w: 1366, h: 600 };
const app = (id) => ({ id, size: { w: 800, h: 500 } });
const open = (...ids) => ids.reduce((d, id) => m.openWindow(d, app(id), undefined, area), m.emptyDesk);

test('opening an app twice keeps one window and focuses it', () => {
  let d = open('mail', 'cases');
  assert.equal(m.focusedId(d), 'cases');
  d = m.openWindow(d, app('mail'), { id: 'e-00001' }, area);
  assert.equal(d.windows.length, 2);
  assert.equal(m.focusedId(d), 'mail');
  assert.deepEqual(d.windows[0].params, { id: 'e-00001' });
  assert.deepEqual(m.openWindow(d, app('mail'), undefined, area).windows[0].params, { id: 'e-00001' });
});

test('minimise hands the focus on, and the taskbar brings a window back', () => {
  let d = m.minimizeWindow(open('mail', 'cases'), 'cases');
  assert.equal(m.focusedId(d), 'mail');
  d = m.taskbarClick(d, 'cases');
  assert.equal(m.focusedId(d), 'cases');
  d = m.taskbarClick(d, 'cases');
  assert.equal(d.windows.find((w) => w.id === 'cases').minimized, true);
});

test('close remembers the place, and dragging keeps the title bar reachable', () => {
  let d = m.moveWindow(open('mail'), 'mail', { x: 300, y: 80 }, area);
  d = m.openWindow(m.closeWindow(d, 'mail'), app('mail'), undefined, area);
  assert.deepEqual([d.windows[0].x, d.windows[0].y], [300, 80]);
  d = m.moveWindow(d, 'mail', { x: 9999, y: -400 }, area);
  assert.deepEqual([d.windows[0].x, d.windows[0].y], [area.w - 120, 0]);
  assert.equal(m.closeWindow(d, 'nothing'), d);
});

test('narrow screens open windows maximised', () => {
  assert.equal(m.openWindow(m.emptyDesk, app('mail'), undefined, { w: 400, h: 700 }).windows[0].maximized, true);
  assert.equal(open('mail').windows[0].maximized, false);
});

test('old links open the matching app', () => {
  assert.deepEqual(appForHash('#/cases/CASE-001'), { app: 'cases', params: { id: 'CASE-001' } });
  assert.deepEqual(appForHash('#/interview/CASE-002/E016').params, { id: 'CASE-002', person: 'E016' });
  assert.deepEqual(appForHash('#/alerts?detector=rule').params, { view: 'alerts', query: 'detector=rule' });
  assert.deepEqual(appForHash('#/os/campaigns/CAMP-001'), { app: 'campaigns', params: { id: 'CAMP-001' } });
  assert.deepEqual(appForHash('#/os/html'), { app: 'html', params: undefined });
  assert.deepEqual(appForHash('#/os/html/CASE-002'), { app: 'html', params: { id: 'CASE-002' } });
  assert.equal(appForHash('#/intro'), null);
});

test('HTML Viewer app is registered and builds escaped HTML for all tabs', () => {
  const htmlApp = APPS.find((a) => a.id === 'html');
  assert.ok(htmlApp && htmlApp.file === 'case-dossier.html');
  assert.equal(HTML_TABS.length, 3);

  const sampleCase = {
    case_id: 'CASE-001',
    title: 'Test <script>alert(1)</script>',
    severity: 'critical',
    narrative: 'Leak test & audit',
    persons_of_interest: [{ employee_id: 'E007', name: 'Ryan Howard', confidence: 0.91 }],
    timeline: [{ event_id: 'f-00001', timestamp: '2026-12-03T02:10:00+05:30', source: 'file_access', description: 'Downloaded file' }],
    evidence: [{ evidence_id: 'EV-1', source: 'file_access', summary: 'Log item', sha256: 'a'.repeat(64), prev_hash: '0'.repeat(64) }],
  };
  for (const tab of HTML_TABS) {
    const html = buildHtmlDocument(tab.id, { c: sampleCase, mails: [], campaigns: [], chainValid: true });
    assert.ok(html.startsWith('<!DOCTYPE html>'));
    assert.ok(!html.includes('<script>'));
  }
  assert.equal(escapeHtml('<a>"x"&\'y\''), '&lt;a&gt;&quot;x&quot;&amp;&#39;y&#39;');
});
