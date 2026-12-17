// Checks the story of the man who reads his mail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EACH, MAILS, moment, ROUND } from '../src/story/pixel/helpdesk.js';

test('every mail is read in order, then he boils over and it starts again', () => {
  MAILS.forEach((mail, i) => assert.equal(moment(i * EACH).say, mail.subject));
  const acts = [...new Set(Array.from({ length: ROUND }, (_, t) => moment(t).act))];
  assert.deepEqual(acts, ['read', 'boil', 'sigh']);
  assert.deepEqual(moment(ROUND), moment(0));
});

test('the numbers on the page match the campaign in the demo data', () => {
  const campaigns = JSON.parse(readFileSync(new URL('../public/mock/campaigns.json', import.meta.url), 'utf8'));
  const { subject, stats } = campaigns.find((c) => c.kind === 'phishing_campaign');
  const page = readFileSync(new URL('../src/views/story/Helpdesk.jsx', import.meta.url), 'utf8');
  assert.equal(MAILS.at(-1).subject, subject);
  assert.deepEqual([...page.matchAll(/<strong[^>]*>(\d+)</g)].map((m) => Number(m[1])), [stats.sent, stats.clicked, stats.reported]);
});
