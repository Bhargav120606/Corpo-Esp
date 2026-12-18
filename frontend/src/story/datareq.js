// Offline (demo mode) port of agents/datareq.py. Same PRNG and same draw order, so a seed gives the same task
// in the browser and on the server. Pure logic, no React, so `node --test` can run it.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const MAX_STRIKES = 3;
export const BRANCHES = ['Pune', 'Chennai', 'Frankfurt', 'Singapore', 'Toronto', 'Dublin', 'Austin', 'Nairobi'];
export const DATASETS = ['Q3 vendor payment ledger', 'branch cash-reserve report', 'loan-approval audit trail',
  'client onboarding log', 'ATM maintenance schedule', 'wire-transfer exceptions list'];
export const PURPOSES = ['quarterly audit', 'compliance review', 'fraud investigation', 'regulator query'];
export const CHANNELS = ['codebook', 'phone', 'card'];
const STEP_KINDS = ['branch', 'dataset', 'auth', 'purpose'];
const COMPANY_DOMAIN = 'dundermifflin.example';
const CHANNEL_HINT = {
  codebook: 'I have posted the key in the red codebook, check the desk drawer in your office.',
  phone: 'For safety I will read you the key by phone, pick up the desk phone and call me.',
  card: 'The key is on a printed card in the sealed envelope that came with the courier.',
};
const PROMPTS = {
  branch: 'Which branch holds this data?',
  dataset: 'Which dataset are you requesting?',
  auth: 'Which authorisation ID goes on the request?',
  purpose: 'What purpose do you state?',
};

/** mulberry32, identical to the Python Rng. */
export class Rng {
  constructor(seed) { this.a = seed >>> 0; }

  next() {
    this.a = (this.a + 0x6D2B79F5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  below(n) { return Math.floor(this.next() * n); }

  shuffle(items) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = this.below(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

export function makeCipher(rng) {
  for (;;) {
    const shuffled = rng.shuffle([...ALPHABET]);
    if ([...ALPHABET].every((a, i) => a !== shuffled[i])) {
      return Object.fromEntries([...ALPHABET].map((a, i) => [a, shuffled[i]]));
    }
  }
}

export const applyCipher = (text, cipher) => [...text.toUpperCase()].map((c) => cipher[c] ?? c).join('');
export const invertCipher = (cipher) => Object.fromEntries(Object.entries(cipher).map(([k, v]) => [v, k]));

const authId = (rng) => `AUTH-${rng.below(9000) + 1000}-${ALPHABET[rng.below(26)]}`;

function pickOptions(rng, correct, pool, n = 4) {
  const decoys = rng.shuffle(pool.filter((p) => p !== correct)).slice(0, n - 1);
  return rng.shuffle([correct, ...decoys]);
}

export function buildTask(seed) {
  const rng = new Rng(seed);
  const branch = BRANCHES[rng.below(BRANCHES.length)];
  const dataset = DATASETS[rng.below(DATASETS.length)];
  const purpose = PURPOSES[rng.below(PURPOSES.length)];
  const auth = authId(rng);
  const channel = CHANNELS[rng.below(CHANNELS.length)];
  const cipher = makeCipher(rng);
  const plain = Array.from({ length: 4 }, () => ALPHABET[rng.below(26)]).join('');
  const steps = rng.shuffle([...STEP_KINDS]).slice(0, 3);
  const authPool = [auth, ...Array.from({ length: 5 }, () => authId(rng))];
  const pools = { branch: [...BRANCHES], dataset: [...DATASETS], auth: authPool, purpose: [...PURPOSES] };
  const correct = { branch, dataset, auth, purpose };
  const options = Object.fromEntries(steps.map((k) => [k, pickOptions(rng, correct[k], pools[k])]));
  return { seed, branch, dataset, purpose, auth, channel, cipher, plain, steps, options, done: [], strikes: 0, mails: [], solved: false };
}

const sid = (task) => `dr-${task.seed.toString(16).padStart(8, '0')}`;
const encoded = (task) => applyCipher(task.plain, task.cipher);
const unlocked = (task) => task.done.length === task.steps.length;
const failed = (task) => task.strikes >= MAX_STRIKES;
const correctFor = (task, kind) => ({ branch: task.branch, dataset: task.dataset, auth: task.auth, purpose: task.purpose })[kind];

function addMail(task, direction, subject, body) {
  const addr = `data.desk.${task.branch.toLowerCase()}@${COMPANY_DOMAIN}`;
  const me = `you@${COMPANY_DOMAIN}`;
  const inbound = direction === 'inbound';
  task.mails.push({
    event_id: `m-dr-${String(task.mails.length + 1).padStart(3, '0')}`,
    timestamp: `2026-12-18T10:${String(task.mails.length + 1).padStart(2, '0')}:00`,
    employee_id: 'E001',
    direction,
    from_address: inbound ? addr : me,
    display_name: inbound ? `${task.branch} Branch Data Desk` : 'You',
    to_address: inbound ? me : addr,
    subject,
    body_snippet: body,
    attachment_name: '', attachment_size: 0, reply_to: '', link_text: '', link_url: '',
    spf: 'pass', dkim: 'pass', risk: 0, verdict: 'safe', signals: [],
  });
}

/** Public view: never includes the cipher, plain code or the right answers. */
export function brief(task) {
  const next = task.steps.find((s) => !task.done.includes(s));
  return {
    session_id: sid(task),
    seed: task.seed,
    memo: `Manager: we need the ${task.dataset} from the ${task.branch} branch for the ${task.purpose}. `
      + `Use authorisation ${task.auth}. Contact them by mail and bring back the access code they send.`,
    steps: task.steps.map((s) => ({ id: s, prompt: PROMPTS[s] })),
    done: [...task.done],
    current: next && !failed(task) ? { id: next, prompt: PROMPTS[next], options: task.options[next] } : null,
    strikes: task.strikes,
    max_strikes: MAX_STRIKES,
    unlocked: unlocked(task),
    failed: failed(task),
    solved: task.solved,
  };
}

const sessions = new Map();

export function start(seed) {
  const s = seed == null ? Math.floor(Math.random() * 2 ** 31) : seed & 0x7fffffff;
  const task = buildTask(s);
  sessions.set(sid(task), task);
  return brief(task);
}

export function sendStep(sessionId, stepId, choice) {
  const task = sessions.get(sessionId);
  if (!task) return null;
  const expected = task.steps.find((s) => !task.done.includes(s));
  if (failed(task) || task.solved || task.done.includes(stepId) || !task.steps.includes(stepId)) {
    return { ...brief(task), ok: false, message: 'That step is not available.' };
  }
  if (stepId !== expected || choice !== correctFor(task, stepId)) {
    task.strikes += 1;
    addMail(task, 'inbound', 'Request bounced',
      `Your request could not be processed (${PROMPTS[stepId].toLowerCase()} did not match our records).`);
    return { ...brief(task), ok: false, message: 'The branch bounced your request.' };
  }
  task.done.push(stepId);
  if (unlocked(task)) {
    addMail(task, 'outbound', `Data request: ${task.dataset}`,
      `Please send the ${task.dataset} under ${task.auth} for the ${task.purpose}.`);
    addMail(task, 'inbound', `Re: Data request: ${task.dataset}`,
      `Approved. Your access code is ${encoded(task)}. It is encoded for transit. ${CHANNEL_HINT[task.channel]}`);
  }
  return { ...brief(task), ok: true, message: 'Step accepted.' };
}

export const inbox = (sessionId) => sessions.get(sessionId)?.mails.map((m) => ({ ...m })) ?? null;

export function chart(sessionId, channel) {
  const task = sessions.get(sessionId);
  if (!task || !unlocked(task) || channel !== task.channel) return null;
  return { channel: task.channel, chart: invertCipher(task.cipher) };
}

export function answer(sessionId, letters) {
  const task = sessions.get(sessionId);
  if (!task) return null;
  if (!unlocked(task) || failed(task) || task.solved) return { ...brief(task), ok: false, message: 'Nothing to decode right now.' };
  if (String(letters).trim().toUpperCase() === task.plain) {
    task.solved = true;
    return { ...brief(task), ok: true, message: 'Code accepted. The branch released the data.', plain: task.plain };
  }
  task.strikes += 1;
  return { ...brief(task), ok: false, message: 'That code was rejected.' };
}

/** Test helper: the secret parts of a session. Not used by the UI. */
export const peek = (sessionId) => sessions.get(sessionId);
