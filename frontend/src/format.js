// Labels and formatting shared by every screen.
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const severityRank = (severity) => {
  const i = SEVERITIES.indexOf(severity);
  return i === -1 ? SEVERITIES.length : i;
};

export const DETECTORS = {
  rule: 'Rule',
  isolation_forest: 'Isolation forest',
  autoencoder: 'Autoencoder',
  email_shield: 'Email shield',
};
export const detectorLabel = (type) => DETECTORS[type] ?? type;

export const SOURCES = {
  file_access: 'File',
  email: 'Email',
  usb: 'USB',
  print: 'Print',
  login: 'Login',
  network: 'Network',
};
export const sourceLabel = (source) => SOURCES[source] ?? source;

export const percent = (value) =>
  Number.isFinite(value) ? `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` : 'n/a';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Times are shown exactly as the logs recorded them. Converting to the viewer's
// time zone would make evidence read differently on different machines.
function parts(timestamp) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})(:\d{2})?/.exec(timestamp ?? '');
  return m && { day: `${Number(m[3])} ${MONTHS[m[2] - 1]}`, year: m[1], minute: m[4], second: m[4] + (m[5] ?? '') };
}
export const formatDay = (t) => { const p = parts(t); return p ? `${p.day} ${p.year}` : 'Unknown date'; };
export const formatTime = (t) => parts(t)?.second ?? '--:--';
export const formatMoment = (t) => { const p = parts(t); return p ? `${p.day}, ${p.minute}` : 'Unknown time'; };
export function formatRange(from, to) {
  const a = parts(from);
  const b = parts(to);
  if (!a || !b) return formatMoment(from);
  if (a.day !== b.day || a.year !== b.year) return `${formatMoment(from)} to ${formatMoment(to)}`;
  return a.minute === b.minute ? formatMoment(from) : `${a.day}, ${a.minute} to ${b.minute}`;
}

export const byTime = (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const CASE_TYPES = {
  insider_exfiltration: 'INSIDER LEAK',
  possible_account_takeover: 'POSSIBLE ACCOUNT TAKEOVER',
};
/** The story headline when there is one. Older or partial data has only `title`. */
export const headline = (c) => c.chapter_title || c.title;
