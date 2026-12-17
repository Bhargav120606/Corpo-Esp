// Reports made by the person reading the mail. Kept in the browser only, for now.
const KEY = 'shieldos.mailReports';

export function loadReports() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
}

/** Saves one report (keyed by event_id) and returns all of them. */
export function saveReport(report) {
  const all = { ...loadReports(), [report.event_id]: report };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full or blocked: keep it in memory */ }
  return all;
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
