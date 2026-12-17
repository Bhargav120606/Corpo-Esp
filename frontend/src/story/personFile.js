import { formatMoment, formatTime } from '../format.js';
import PAPER_CUT from './paperCut.json' with { type: 'json' };

const KINDS = { file_access: 'File', login: 'Login', network: 'Network', usb: 'USB', print: 'Print', email: 'Email' };

/**
 * One person's logs and emails for the case, so the manager can check them at the door.
 * Problem 1 (CASE-001) has a written file per person; other cases use the case timeline.
 * Returns { logs: [{ id, time, kind, text }], emails: [{ id, time, sent, address, subject, text, file }] }.
 */
export function personFile(c, employeeId) {
  const written = c.case_id === 'CASE-001' && PAPER_CUT.find((p) => p.id === employeeId);
  if (written) return { logs: written.logs, emails: written.emails };

  const mine = (c.timeline ?? []).filter((t) => t.employee_id === employeeId);
  const asMail = (t) => (t.source === 'email' ? readMail(t) : null);
  const emails = mine.map(asMail).filter(Boolean);
  const logs = mine.filter((t) => !asMail(t)).map((t) => ({
    id: t.event_id,
    time: t.timestamp,
    kind: KINDS[t.source] ?? t.source,
    text: t.description ?? '',
  }));
  return { logs, emails };
}

/**
 * Reads a mail out of a timeline line. Both wordings are used:
 *   Email (outbound) to x@y.example "Subject" [attachment: file.xlsx, 2.1 MB]   (generated data)
 *   Sent "Subject" to x@y.example with file.zip (18.4 MB) / Received "Subject" from x@y.example   (mock data)
 * Anything else, such as clicking a link in a mail, is not a mail but a log line: returns null.
 */
export function readMail(t) {
  const d = t.description ?? '';
  const sent = /^Email \(outbound\)|^Sent "/i.test(d);
  const received = /^Email \(inbound\)|^Received "/i.test(d);
  if (!sent && !received) return null;
  const subject = d.match(/"([^"]*)"/)?.[1] ?? d;
  // Inbound lines of the generated data only name the person's own address, so the sender is unknown.
  const address = d.match(sent ? /\bto ([\w.+-]+@[\w.-]+\w)/ : /\bfrom ([\w.+-]+@[\w.-]+\w)/)?.[1] ?? '';
  const file = d.match(/\[attachment: ([^,\]]+)/)?.[1] ?? d.match(/\bwith ([\w.-]+\.\w+)/)?.[1] ?? null;
  return { id: t.event_id, time: t.timestamp, sent, address, subject, text: '', file };
}

const clock = (time) => formatTime(time).slice(0, 5);

/** The question the manager asks about one email. */
export function askAboutEmail(m) {
  const when = formatMoment(m.time);
  if (m.sent) {
    const to = m.address ? ` to ${m.address}` : '';
    const file = m.file ? `, with ${m.file} attached` : '';
    return `Why did you send this email${to} on ${when}${file}? Subject: "${m.subject}".`;
  }
  return `You got an email from ${m.address || 'someone'} on ${when}, subject "${m.subject}". What was that about, and did you reply?`;
}

/** The question the manager asks about one log line. */
export function askAboutLog(l) {
  return `The ${l.kind.toLowerCase()} log says at ${clock(l.time)}: "${l.text}". Why did you do that?`;
}
