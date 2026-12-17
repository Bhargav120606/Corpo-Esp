// The "Likely suspect" meter. It starts at 0% and only the player's own work fills it:
// pointing out an email or a log line, and shaky answers at the door.
// Pointing out a real red flag counts a lot. Pointing out something ordinary counts a little,
// so pointing at everything does not frame an innocent person.

export const POINTS = {
  redFlag: 20, // pointed out a real red flag
  ordinary: 5, // pointed out something normal
  confession: 40, // they admitted it
};
// What an answer at the door adds, by its check. A straight answer adds nothing.
const ANSWER = { evasive: 10, nervous_partial: 10, nervous: 10, defensive: 5, inconsistent: 20, contradiction: 20 };
const ANSWER_WHY = {
  evasive: 'dodged the question', nervous_partial: 'nervous, half an answer', nervous: 'nervous answer',
  defensive: 'got defensive', inconsistent: 'answer does not match the logs', contradiction: 'answer does not match the logs',
};

const PERSONAL = /@[\w.-]*\b(mailbox|gmail|yahoo|hotmail|outlook|proton|icloud)\./i;
const RIVAL = /paperplex/i;
const CONFESSED = /\b(you got me|it was me|i did it|i confess)\b/i;

/** The hour on the office clock, from "2026-12-03T02:10:05+05:30". */
const hourOf = (time) => Number((time ?? '').slice(11, 13));

/**
 * Why an email or a log line is a red flag, or null when it is ordinary.
 * item is an email { sent, address, subject, file } or a log { kind, text, time }.
 */
export function redFlag(item) {
  const isMail = 'sent' in item;
  const text = isMail ? `${item.address ?? ''} ${item.subject ?? ''}` : item.text ?? '';
  if (RIVAL.test(text)) return 'Talks to the rival company, PaperPlex';
  const sentOut = isMail ? item.sent : /^sent/i.test(text);
  if (sentOut && PERSONAL.test(text)) return 'Sends company data to a personal address';
  if (!isMail) {
    const hour = hourOf(item.time);
    if (hour < 6 || hour >= 22) return 'Done in the middle of the night';
    if (/downloaded \d{2,}|bulk/i.test(text)) return 'A bulk download';
    if (/usb/i.test(text) || /print/i.test(text) && /client|price|bid|cost/i.test(text)) return 'Copied or printed private files';
  }
  return null;
}

/** What pointing out this item adds to the meter. */
export function pointOut(item) {
  const why = redFlag(item);
  return why ? { points: POINTS.redFlag, why } : { points: POINTS.ordinary, why: 'Looks ordinary' };
}

/** What one answer at the door adds: { points, why }, or null when it adds nothing. */
export function answerPoints(line) {
  if (line.role !== 'suspect') return null;
  if (CONFESSED.test(line.text ?? '')) return { points: POINTS.confession, why: 'admitted it' };
  const check = (line.answer_check ?? '').toLowerCase().replace(/\s+/g, '_');
  return ANSWER[check] ? { points: ANSWER[check], why: ANSWER_WHY[check] } : null;
}

/**
 * The meter for one person: { score: 0..100, parts: [{ points, why }] }.
 * progress is the case progress: flags[employeeId] = { itemId: { points, why } }, chats[employeeId] = lines.
 */
export function suspicion(progress, employeeId) {
  const flags = Object.values(progress?.flags?.[employeeId] ?? {});
  const answers = (progress?.chats?.[employeeId] ?? []).map(answerPoints).filter(Boolean);
  const parts = [...flags, ...answers];
  const score = Math.min(100, parts.reduce((sum, p) => sum + p.points, 0));
  return { score, parts };
}

/** A progress patch that points an item out, or takes it back if it was already pointed out. */
export function toggleFlag(employeeId, item) {
  return (old) => {
    const mine = { ...(old.flags?.[employeeId] ?? {}) };
    if (mine[item.id]) delete mine[item.id];
    else mine[item.id] = pointOut(item);
    return { flags: { ...old.flags, [employeeId]: mine } };
  };
}
