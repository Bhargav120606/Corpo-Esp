// Turns a case timeline into steps the replay can act out.
// The API gives each event as text, so the numbers and names are read from the description.
import { byTime } from '../format.js';

const MB = { B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024 };
const BURST_MS = 10 * 60_000; // similar events closer than this become one step
const FAILED_MEMORY_MS = 30 * 60_000;

const sizeInMb = (text) => {
  const m = /([\d.]+)\s?(GB|MB|KB|B)\b/.exec(text);
  return m ? Number(m[1]) * MB[m[2]] : 0;
};
const numberBefore = (text, word) => Number(new RegExp(`(\\d+) ${word}`).exec(text)?.[1] ?? 0);
const isPrivateIp = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(ip);

/** Steps of a phishing attack. The timeline marks them with `kind`. They always belong in the replay. */
const PHISHING_KINDS = { phishing_email: 'phish', phishing_click: 'click', report: 'report' };

/** What the scene needs to know about one event. */
export function parseEvent(event) {
  const text = event.description ?? '';
  const info = { source: event.source, verb: 'other', mb: 0, count: 1, target: '' };
  switch (event.source) {
    case 'file_access':
      info.verb = /^delet/i.test(text) ? 'delete' : /^(download|cop)/i.test(text) ? 'take' : 'open';
      info.target = /\/[^\s(]+/.exec(text)?.[0] ?? '';
      info.mb = sizeInMb(text);
      break;
    case 'email':
      if (PHISHING_KINDS[event.kind]) {
        info.verb = PHISHING_KINDS[event.kind];
        break;
      }
      info.verb = /\(inbound\)|^received/i.test(text) ? 'in' : 'out';
      info.target = /to [^\s@]+@([^\s"]+)/i.exec(text)?.[1] ?? '';
      info.mb = sizeInMb(text);
      break;
    case 'usb':
      info.verb = /^copied/i.test(text) ? 'copy' : 'insert';
      info.risky = /unregistered/i.test(text);
      info.count = info.verb === 'copy' ? numberBefore(text, 'files') : 1;
      info.mb = sizeInMb(text);
      break;
    case 'print':
      info.verb = 'print';
      info.pages = numberBefore(text, 'pages');
      break;
    case 'login':
      info.verb = /^failed/i.test(text) ? 'fail' : 'enter';
      info.target = /\d+\.\d+\.\d+\.\d+/.exec(text)?.[0] ?? '';
      info.risky = info.verb === 'fail' || (info.target !== '' && !isPrivateIp(info.target));
      break;
    case 'network':
      info.verb = 'send';
      info.target = /(?:to|:\d+ to) ([a-z0-9.-]+\.[a-z0-9-]+)/i.exec(text)?.[1] ?? '';
      info.mb = sizeInMb(text);
      break;
    default:
  }
  return info;
}

/**
 * @param {object[]} timeline events from the case
 * @param {{ flagged?: {has: Function}, keyIds?: Set<string>, everything?: boolean }} options
 *   By default only logins and events that matter are shown: key evidence and events in an alert.
 */
export function buildSteps(timeline, { flagged = new Set(), keyIds = new Set(), everything = false } = {}) {
  const matters = (e) => keyIds.has(e.event_id) || flagged.has(e.event_id) || e.kind in PHISHING_KINDS;
  const steps = [];
  const open = new Map(); // burst key -> its step
  const lastFail = new Map(); // employee -> time

  for (const event of [...timeline].sort(byTime)) {
    if (!everything && !matters(event) && event.source !== 'login') continue;
    const at = Date.parse(event.timestamp);
    const info = parseEvent(event);
    if (info.verb === 'fail') lastFail.set(event.employee_id, at);
    if (info.verb === 'enter' && at - (lastFail.get(event.employee_id) ?? -Infinity) < FAILED_MEMORY_MS) info.risky = true;
    const key = keyIds.has(event.event_id);

    const burst = [event.employee_id, info.source, info.verb, info.source === 'file_access' ? '' : info.target].join('|');
    const last = open.get(burst);
    if (last && at - last.endsAt <= BURST_MS) {
      last.events.push(event);
      last.endsAt = at;
      last.count += info.count;
      last.mb += info.mb;
      last.pages = (last.pages ?? 0) + (info.pages ?? 0);
      last.risky ||= info.risky;
      last.key ||= key;
    } else {
      const step = { ...info, key, employee_id: event.employee_id, timestamp: event.timestamp, startsAt: at, endsAt: at, events: [event] };
      steps.push(step);
      open.set(burst, step);
    }
  }
  return steps.map((step, i) => ({ ...step, index: i, gapMs: i ? Math.max(0, step.startsAt - steps[i - 1].endsAt) : 0, caption: caption(step) }));
}

export const formatMb = (mb) => (mb >= 10 ? `${Math.round(mb)} MB` : mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(mb * 1024))} KB`);

/** One event keeps its own words. A burst gets a short total. */
function caption(step) {
  const n = step.events.length;
  if (n === 1) return step.events[0].description;
  const size = step.mb ? `, ${formatMb(step.mb)} in total` : '';
  switch (step.source) {
    case 'file_access':
      return `${{ take: 'Took copies of', delete: 'Deleted', open: 'Opened' }[step.verb]} ${n} files${size}`;
    case 'email':
      if (step.verb === 'phish') return `Received ${n} fake helpdesk emails`;
      if (step.verb === 'click') return `Clicked the fake link ${n} times`;
      if (step.verb === 'report') return `Reported ${n} emails`;
      return `${step.verb === 'in' ? 'Received' : 'Sent'} ${n} emails ${step.target ? `${step.verb === 'in' ? 'at' : 'to'} ${step.target}` : ''}${size}`;
    case 'usb': return step.verb === 'copy' ? `Copied ${step.count} files to ${step.risky ? 'an unregistered' : 'a company'} USB drive${size}` : `Plugged in a USB drive ${n} times`;
    case 'print': return `Printed ${step.pages} pages in ${n} jobs`;
    case 'login': return step.verb === 'fail' ? `${n} failed logins in a row from ${step.target}` : `Logged in ${n} times from ${step.target}`;
    case 'network': return `Sent ${n} uploads to ${step.target}${size}`;
    default: return `${n} events`;
  }
}

export function gapLabel(ms) {
  const hours = ms / 3_600_000;
  if (hours < 1) return '';
  return hours < 24 ? `${Math.round(hours)} h later` : `${Math.round(hours / 24)} d later`;
}

/** Running totals up to and including step `index`. */
export function totalsAt(steps, index) {
  const totals = { files: 0, out: 0, usb: 0, pages: 0, fails: 0 };
  for (const s of steps.slice(0, index + 1)) {
    if (s.source === 'file_access' && s.verb === 'take') totals.files += s.count;
    if (s.source === 'email' && s.verb === 'out') totals.out += s.mb;
    if (s.source === 'network') totals.out += s.mb;
    if (s.source === 'usb') totals.usb += s.mb;
    if (s.source === 'print') totals.pages += s.pages;
    if (s.verb === 'fail') totals.fails += s.events.length;
  }
  return totals;
}

const ACTS = {
  'email:phish': { emote: 'mail', say: 'VERIFY NOW?' },
  'email:click': { emote: 'warning', say: 'OH NO..' },
  'email:report': { emote: 'ok', say: 'I TOLD IT.' },
  'login:fail': { emote: 'confused' },
};
/**
 * Who is on stage in each step, with their sign and words.
 * After a fake email, an outside login is drawn as a hooded intruder until the owner logs in from the office again.
 */
export function sceneFor(steps) {
  let phished = false;
  let inside = false;
  return steps.map((step) => {
    const verb = `${step.source}:${step.verb}`;
    if (verb === 'email:phish' || verb === 'email:click') phished = true;
    if (verb === 'login:enter') inside = phished && Boolean(step.risky);
    const outside = inside && step.source !== 'email';
    const intruder = outside || (verb === 'login:fail' && phished && step.risky);
    const act = { actor: intruder ? 'intruder' : step.employee_id, ...ACTS[verb] };
    if (intruder && verb === 'login:enter') act.emote = 'alert';
    return act;
  });
}
