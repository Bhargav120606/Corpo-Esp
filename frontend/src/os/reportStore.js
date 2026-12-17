import db from '../localDb.js';

// Reports made by the person reading the mail, in the local database (table "reports", one row per email).
export function loadReports() {
  db.adopt('reports', '__old', 'shieldos.mailReports');
  const old = db.get('reports', '__old');
  if (old) { // the older build kept every report in one entry
    for (const [id, r] of Object.entries(old)) db.set('reports', id, r);
    db.remove('reports', '__old');
  }
  return db.all('reports');
}

/** Saves one report (keyed by event_id) and returns all of them. */
export function saveReport(report) {
  loadReports();
  db.set('reports', report.event_id, report);
  return db.all('reports');
}

/** Offsets of the selection inside the element that holds it. */
export function offsetsIn(el, range) {
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
}

/** Splits text into plain and underlined pieces. Marks are {start, end}, already sorted and not overlapping. */
export function pieces(text, marks) {
  const out = [];
  let at = 0;
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    if (m.start > at) out.push({ text: text.slice(at, m.start) });
    out.push({ text: text.slice(m.start, m.end), mark: m });
    at = m.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

export const overlaps = (marks, a) => marks.some((m) => a.start < m.end && m.start < a.end);
