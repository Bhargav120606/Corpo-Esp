// Window manager rules and the links that open apps.
import assert from 'node:assert/strict';
import test from 'node:test';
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
  assert.equal(appForHash('#/intro'), null);
});
