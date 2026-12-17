import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EMPLOYEE_DIRECTORY, greetingLine, scriptedAnswer } from '../src/demo/suspects.js';
import { doorCast } from '../src/story/doorCast.js';
import { askAboutEmail, askAboutLog, personFile, readMail } from '../src/story/personFile.js';

const cases = JSON.parse(readFileSync(new URL('../public/mock/cases.json', import.meta.url)));
const list = Array.isArray(cases) ? cases : cases.cases;

test('everyone who can come to the door greets the boss', () => {
  for (const id of Object.keys(EMPLOYEE_DIRECTORY)) {
    const hello = greetingLine(id);
    assert.ok(hello.text.length > 10, id);
    assert.ok(['calm', 'nervous', 'angry', 'cooperative'].includes(hello.mood), id);
  }
});

test('problem 1 shows each person their own logs and emails', () => {
  const c = list.find((x) => x.case_id === 'CASE-001');
  for (const p of doorCast(c)) {
    const file = personFile(c, p.employee_id);
    assert.ok(file.logs.length + file.emails.length > 0, p.employee_id);
  }
  const ryan = personFile(c, 'E007');
  assert.ok(ryan.emails.some((m) => m.sent && m.file));
});

test('other cases build the file from the timeline, emails apart from logs', () => {
  for (const c of list.filter((x) => x.case_id !== 'CASE-001')) {
    for (const p of doorCast(c)) {
      const { logs, emails } = personFile(c, p.employee_id);
      const mine = c.timeline.filter((t) => t.employee_id === p.employee_id);
      assert.equal(logs.length + emails.length, mine.length);
      assert.ok(logs.every((l) => l.kind && l.time && l.id));
    }
  }
});

test('asking about an email or a log names it, and the demo answers about that topic', () => {
  const sent = { time: '2026-12-03T02:52:00+05:30', sent: true, address: 'drop@dropcrate.example', subject: 'photos', file: 'photos.zip' };
  const q = askAboutEmail(sent);
  assert.match(q, /Why did you send this email to drop@dropcrate\.example/);
  assert.match(q, /photos\.zip/);
  assert.match(askAboutEmail({ ...sent, sent: false }), /You got an email from drop@dropcrate\.example/);
  assert.match(askAboutLog({ time: '2026-12-03T02:10:05+05:30', kind: 'File', text: 'Downloaded 312 client and price files' }), /at 02:10: "Downloaded 312/);
  assert.equal(scriptedAnswer('E007', q).answer, scriptedAnswer('E007', 'the email photos.zip').answer);
});

test('emails are read from both timeline wordings, and actions stay in the logs', () => {
  const mail = (description) => readMail({ event_id: 'e-1', timestamp: '2026-12-03T09:00:00+05:30', source: 'email', description });
  assert.deepEqual(
    mail('Email (outbound) to ryan.howard99@mailbox.example "Price plan" [attachment: price_plan_2027.xlsx, 980 KB]'),
    { id: 'e-1', time: '2026-12-03T09:00:00+05:30', sent: true, address: 'ryan.howard99@mailbox.example', subject: 'Price plan', text: '', file: 'price_plan_2027.xlsx' },
  );
  const inbound = mail('Email (inbound) to gabe.lewis@dundermifflin.example "Action items"');
  assert.equal(inbound.sent, false);
  assert.equal(inbound.address, ''); // only his own address is named, so the sender is unknown
  assert.equal(inbound.subject, 'Action items');
  assert.deepEqual(
    [mail('Sent "photos" to ryan.h.personal@mail.example with photos.zip (18.4 MB)').file, mail('Received "Verify now" from it-support@dundermifflin-helpdesk.example').address],
    ['photos.zip', 'it-support@dundermifflin-helpdesk.example'],
  );
  assert.equal(mail('Clicked the link in "Verify now". It opened dundermifflin-helpdesk.example'), null);
});
