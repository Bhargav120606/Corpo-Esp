// The only file that talks to the backend.
// probeApi() picks the mode once; createClient(mode) then gives every screen the same methods,
// so live and demo data are never mixed on one screen.
import { scoreCall } from './demo/scoring.js';
import { demoOfficeThoughts, scriptedAnswer } from './demo/suspects.js';
import { normaliseInspect } from './os/mailModel.js';
import { buildReport } from './report.js';
import * as datareq from './story/datareq.js';
import { Rng } from './story/datareq.js';

/** The offline Data Request returns null for a session it has never seen (e.g. after a reload). */
function demoSession(result) {
  if (result == null) throw new ApiError('That data request session is gone. Start a new one.', 'http', 404);
  return result;
}

const BASE = (import.meta.env?.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
const PROBE_TIMEOUT = 2_000;
const READ_TIMEOUT = 15_000;
const ANSWER_TIMEOUT = 40_000; // an AI suspect may need time to think
const RUN_TIMEOUT = 300_000; // detection trains models, so a run can take minutes

export class ApiError extends Error {
  /** @param {'network'|'timeout'|'http'|'format'} kind */
  constructor(message, kind, status) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status; // HTTP status, when there was one
  }
}

async function request(url, { timeout = READ_TIMEOUT, as = 'json', method = 'GET', body, token } = {}) {
  let response;
  let text;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    text = await response.text();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new ApiError('The server took too long to answer.', 'timeout');
    throw new ApiError('The server could not be reached.', 'network');
  }
  if (!response.ok) {
    let detail = '';
    try {
      detail = JSON.parse(text)?.detail ?? '';
    } catch {
      detail = '';
    }
    throw new ApiError(
      detail || (response.status === 404 ? 'The server has no data for this request.' : `The server answered with an error (${response.status}).`),
      'http',
      response.status,
    );
  }
  if (as === 'text') return text;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError('The server sent data that is not valid JSON.', 'format');
  }
}

/** Is the real API up? Checks the body too, in case another app is using the port. */
export async function probeApi() {
  try {
    const health = await request(`${BASE}/api/health`, { timeout: PROBE_TIMEOUT });
    return health?.status === 'ok' ? 'live' : 'demo';
  } catch {
    return 'demo';
  }
}

/** CP2 endpoints may not be there yet. Then the screen shows an empty list, not an error. */
const offlineDatareq = new Set(); // Data Request sessions that run in the browser because the API lacks the endpoints
const isMissing = (error) => error.kind === 'http' && [404, 405, 501].includes(error.status);
const listOrEmpty = (url) => request(url).then((data) => (Array.isArray(data) ? data : []), (error) => {
  if (isMissing(error)) return [];
  throw error;
});

const liveClient = {
  alerts: () => request(`${BASE}/api/alerts`),
  cases: async () => {
    const list = await request(`${BASE}/api/cases`);
    if (!list.length || list.some((c) => c.chapter_title)) return list;
    // The summaries may not carry the story headline, so take it from the full cases.
    const full = await Promise.allSettled(list.map((c) => liveClient.caseById(c.case_id)));
    return list.map((c, i) => ({ ...c, chapter_title: full[i].value?.chapter_title, case_type: full[i].value?.case_type }));
  },
  caseById: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}`),
  report: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/report`, { as: 'text' }),
  verify: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/verify`),
  evaluation: () => request(`${BASE}/api/eval`),
  run: () => request(`${BASE}/api/run`, { method: 'POST', timeout: RUN_TIMEOUT }),
  submitters: () => request(`${BASE}/api/auth/submitters`),
  login: (username, password) => request(`${BASE}/api/auth/login`, { method: 'POST', body: { username, password } }),
  register: (username, display_name, role, password) =>
    request(`${BASE}/api/auth/register`, { method: 'POST', body: { username, display_name, role, password } }),
  logout: (token) => request(`${BASE}/api/auth/logout`, { method: 'POST', token }),
  me: (token) => request(`${BASE}/api/auth/me`, { token }),
  comments: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/comments`),
  addComment: (id, body, token) =>
    request(`${BASE}/api/cases/${encodeURIComponent(id)}/comments`, { method: 'POST', body: { body }, token }),
  deleteComment: (id, commentId, token) =>
    request(`${BASE}/api/cases/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE', token }),
  story: () => request(`${BASE}/api/story`),
  interrogate: async (id, body) => {
    try {
      return await request(`${BASE}/api/cases/${encodeURIComponent(id)}/interrogate`, { method: 'POST', body, timeout: ANSWER_TIMEOUT });
    } catch (error) {
      if (isMissing(error)) return scriptedAnswer(body.employee_id, body.question, body.history);
      throw error;
    }
  },
  officeThoughts: async (id) => {
    try {
      const data = await request(`${BASE}/api/agents/thoughts?case_id=${encodeURIComponent(id)}`);
      return Array.isArray(data) ? data : (data?.thoughts ?? []);
    } catch (error) {
      if (isMissing(error)) return demoOfficeThoughts(id);
      throw error;
    }
  },
  agentProfile: (employeeId, caseId = 'default') =>
    request(`${BASE}/api/agents/${encodeURIComponent(employeeId)}/profile?case_id=${encodeURIComponent(caseId)}`),
  agentConversations: (caseId = 'default', employeeId = '') =>
    listOrEmpty(`${BASE}/api/agents/conversations?case_id=${encodeURIComponent(caseId)}&employee_id=${encodeURIComponent(employeeId)}`),
  converseAgents: (body = {}) =>
    request(`${BASE}/api/agents/converse`, { method: 'POST', body, timeout: ANSWER_TIMEOUT }),
  mysteryCase: () => request(`${BASE}/api/mystery`),
  reshuffleMystery: () => request(`${BASE}/api/mystery/reshuffle`, { method: 'POST' }),
  accuse: (id, body) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/accuse`, { method: 'POST', body }),
  // An API started before these endpoints existed answers 404/405/501 to start. Then the request runs offline in the browser.
  datareqStart: async (seed) => {
    try {
      return await request(`${BASE}/api/mystery/datareq/start${seed == null ? '' : `?seed=${encodeURIComponent(seed)}`}`, { method: 'POST' });
    } catch (error) {
      if (!isMissing(error)) throw error;
      const offline = datareq.start(seed);
      offlineDatareq.add(offline.session_id);
      return offline;
    }
  },
  datareqSend: (session_id, step_id, choice) => (offlineDatareq.has(session_id)
    ? demoClient.datareqSend(session_id, step_id, choice)
    : request(`${BASE}/api/mystery/datareq/send`, { method: 'POST', body: { session_id, step_id, choice } })),
  datareqInbox: (sessionId) => (offlineDatareq.has(sessionId)
    ? demoClient.datareqInbox(sessionId)
    : request(`${BASE}/api/mystery/datareq/inbox?session_id=${encodeURIComponent(sessionId)}`)),
  datareqChart: async (sessionId, channel) => {
    if (offlineDatareq.has(sessionId)) return demoClient.datareqChart(sessionId, channel);
    try {
      return await request(`${BASE}/api/mystery/datareq/chart?session_id=${encodeURIComponent(sessionId)}&channel=${encodeURIComponent(channel)}`);
    } catch (error) {
      if (error.kind === 'http' && error.status === 404) return null; // nothing there
      throw error;
    }
  },
  datareqAnswer: (session_id, letters) => (offlineDatareq.has(session_id)
    ? demoClient.datareqAnswer(session_id, letters)
    : request(`${BASE}/api/mystery/datareq/answer`, { method: 'POST', body: { session_id, letters } })),
  // The AI-written security note. No model, an old server or any error all mean "use the built-in note": text is null.
  branchReply: (body) => request(`${BASE}/api/mystery/branch-reply`, { method: 'POST', body, timeout: ANSWER_TIMEOUT })
    .then((r) => ({ text: r?.text ?? null, source: r?.source ?? 'library' }), () => ({ text: null, source: 'library' })),
  mail: () => listOrEmpty(`${BASE}/api/mail`),
  mysteryMail: () => listOrEmpty(`${BASE}/api/mystery/mail`),
  inspect: async (id) => {
    const path = String(id).startsWith('m-mail-') ? 'mystery/mail' : 'mail';
    return normaliseInspect(await request(`${BASE}/api/${path}/${encodeURIComponent(id)}/inspect`));
  },
  campaigns: () => listOrEmpty(`${BASE}/api/campaigns`),
  quarantine: (id) => request(`${BASE}/api/campaigns/${encodeURIComponent(id)}/quarantine`, { method: 'POST' }),
  warn: (id, employee_ids) => request(`${BASE}/api/campaigns/${encodeURIComponent(id)}/warn`, { method: 'POST', body: { employee_ids } }),
};

const mock = (name) => request(`${import.meta.env?.BASE_URL ?? '/'}mock/${name}.json`);

const DEMO_MYSTERY_POOL = [
  { employee_id: 'E007', name: 'Ryan Howard', dept: 'Sales', role: 'Sales Representative' },
  { employee_id: 'E003', name: 'Jim Halpert', dept: 'Sales', role: 'Sales Representative' },
  { employee_id: 'E009', name: 'Oscar Martinez', dept: 'Finance', role: 'Senior Accountant' },
  { employee_id: 'E017', name: 'Kelly Kapoor', dept: 'IT', role: 'Systems Engineer' },
];
const DEMO_REASONS = [
  'Active on the floor during the alert window',
  'Badge swipe near the file room that evening',
  'Opened several shared spreadsheets this week',
  'Seen near the printer after hours',
  'Brief remote session outside normal hours',
  'Pricing sheet appears in their recent file history',
];
const newDemoSeed = () => 1000 + Math.floor(Math.random() * 999000);
let demoMysterySeed = newDemoSeed(); // a new spy every time the page opens

/** The spy of this demo run. The seed decides it, so every call agrees until the next reshuffle. */
const demoCulprit = () => DEMO_MYSTERY_POOL[new Rng(demoMysterySeed).below(DEMO_MYSTERY_POOL.length)];

function buildDemoMysteryCase() {
  const culprit = demoCulprit();
  const rng = new Rng(demoMysterySeed ^ 0x2545f491);
  // Seat order, scores and reasons are drawn apart from guilt, so neither the first seat nor the top score gives the spy away.
  const cast = rng.shuffle(DEMO_MYSTERY_POOL);
  const confidences = rng.shuffle([0.79, 0.74, 0.69, 0.64]);
  const h0 = '0'.repeat(64);
  const h1 = 'a'.repeat(64);
  const h2 = 'b'.repeat(64);
  return {
    case_id: 'CASE-MYSTERY',
    title: 'Mystery Spy: Undercover pricing leak inside Scranton',
    chapter_title: 'Mystery Spy: Catch the Undercover Mole',
    case_type: 'insider_exfiltration',
    narrative: `An encrypted pricing alert fired inside Scranton just after midnight. Four employees were active near the bid folder: ${cast.map((p) => p.name).join(', ')}. One exported confidential sheets to an unregistered USB.`,
    severity: 'critical',
    status: 'open',
    summary: 'Offline Mystery Spy demo simulation.',
    first_seen: '2026-12-12T01:42:18+05:30',
    last_seen: '2026-12-12T02:08:41+05:30',
    persons_of_interest: cast.map((p, idx) => ({
      employee_id: p.employee_id,
      name: p.name,
      confidence: confidences[idx],
      reasons: rng.shuffle(DEMO_REASONS).slice(0, 2),
      note: 'Lead for human review, not a verdict.',
    })),
    alert_ids: [],
    campaign_ids: [],
    timeline: [
      { timestamp: '2026-12-12T01:42:18+05:30', source: 'file_access', event_id: 'm-90004', employee_id: culprit.employee_id, description: 'Downloaded /sales/bids/scranton_pricing_matrix_v2.xlsx (confidential, 1980 KB)' },
      { timestamp: '2026-12-12T01:55:04+05:30', source: 'usb', event_id: 'm-90005', employee_id: culprit.employee_id, description: 'USB copy on unregistered device USB-MYST-409 (3 files, 4.2 MB)' },
    ],
    evidence: [
      { evidence_id: 'EV-M01', event_id: 'm-90004', source: 'file_access', sha256: h1, prev_hash: h0, summary: 'Downloaded confidential file at 01:42', key: true },
      { evidence_id: 'EV-M02', event_id: 'm-90005', source: 'usb', sha256: h2, prev_hash: h1, summary: 'Copied bundle to unregistered USB-MYST-409', key: true },
    ],
    is_mystery: true,
    mystery_seed: demoMysterySeed,
  };
}

const mockCase = async (id) => {
  if (id === 'CASE-MYSTERY') return buildDemoMysteryCase();
  const found = (await mock('cases')).find((c) => c.case_id === id);
  if (!found) throw new ApiError(`There is no case called ${id}.`, 'http');
  return found;
};

/** Same shape as GET /api/cases. */
export function summariseCase(c) {
  const [top] = [...(c.persons_of_interest ?? [])].sort((a, b) => b.confidence - a.confidence);
  return {
    case_id: c.case_id,
    title: c.title,
    chapter_title: c.chapter_title,
    case_type: c.case_type,
    severity: c.severity,
    status: c.status,
    top_person: top ? { employee_id: top.employee_id, name: top.name, confidence: top.confidence } : null,
    alert_count: c.alert_ids.length,
    first_seen: c.first_seen,
    last_seen: c.last_seen,
  };
}

/** Demo-mode check: does each item point at the hash before it? Raw logs are not re-hashed. */
export function checkLinks(c) {
  let expected = '0'.repeat(64);
  const valid = c.evidence.every((item) => {
    const linked = item.prev_hash === expected;
    expected = item.sha256;
    return linked;
  });
  return { case_id: c.case_id, chain_valid: valid, checked: c.evidence.length };
}

const demoSubmitters = [
  { username: 'alton', display_name: 'Alton', role: 'Lead Forensic Analyst' },
  { username: 'surya', display_name: 'Surya', role: 'Detection Engineer' },
  { username: 'bhargav', display_name: 'Bhargav', role: 'Case Investigator' },
  { username: 'advait', display_name: 'Advait', role: 'Triage Analyst' },
];
const demoComments = new Map();

const demoUserFromToken = (token) => {
  if (!token?.startsWith('demo:')) return null;
  const username = token.slice(5);
  return demoSubmitters.find((s) => s.username === username) ?? null;
};

// Quarantine lasts until the page is reloaded.
const demoQuarantined = new Set();
const demoCampaigns = async () => (await mock('campaigns')).map((c) => ({ ...c, quarantined: demoQuarantined.has(c.campaign_id) }));
const demoCampaign = async (id) => {
  const found = (await demoCampaigns()).find((c) => c.campaign_id === id);
  if (!found) throw new ApiError(`There is no campaign called ${id}.`, 'http', 404);
  return found;
};

const demoClient = {
  alerts: () => mock('alerts'),
  cases: async () => (await mock('cases')).map(summariseCase),
  caseById: mockCase,
  report: async (id) => buildReport(await mockCase(id), await mock('alerts')),
  verify: async (id) => checkLinks(await mockCase(id)),
  evaluation: () => mock('eval'),
  run: () => Promise.reject(new ApiError('Run analysis needs the live API.', 'http')),
  submitters: async () => [...demoSubmitters],
  login: async (username, password) => {
    const clean = username.trim().toLowerCase();
    const user = demoSubmitters.find((s) => s.username === clean);
    if (!user || !password) throw new ApiError('Invalid username or password', 'http');
    return { token: `demo:${user.username}`, user };
  },
  register: async (username, display_name, role, password) => {
    const clean = username.trim().toLowerCase();
    if (!clean || password.length < 4) throw new ApiError('Invalid username or password', 'http');
    if (demoSubmitters.some((s) => s.username === clean)) throw new ApiError('Submitter already exists', 'http');
    const user = { username: clean, display_name: display_name || clean, role: role || 'Investigator' };
    demoSubmitters.push(user);
    return { token: `demo:${user.username}`, user };
  },
  logout: async () => ({ status: 'signed_out' }),
  me: async (token) => {
    const user = demoUserFromToken(token);
    if (!user) throw new ApiError('Authentication required', 'http');
    return user;
  },
  comments: async (id) => [...(demoComments.get(id) ?? [])],
  addComment: async (id, body, token) => {
    const user = demoUserFromToken(token);
    if (!user) throw new ApiError('Authentication required', 'http');
    const text = body.trim();
    if (!text) throw new ApiError('Comment body cannot be empty', 'http');
    const entry = {
      comment_id: `CMT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
      case_id: id,
      author_username: user.username,
      author_name: user.display_name,
      author_role: user.role,
      body: text,
      created_at: new Date().toISOString(),
    };
    demoComments.set(id, [...(demoComments.get(id) ?? []), entry]);
    return entry;
  },
  deleteComment: async (id, commentId, token) => {
    const user = demoUserFromToken(token);
    if (!user) throw new ApiError('Authentication required', 'http');
    const list = demoComments.get(id) ?? [];
    const target = list.find((c) => c.comment_id === commentId);
    if (!target) throw new ApiError('Comment not found', 'http');
    if (target.author_username !== user.username) throw new ApiError('You can only delete your own comments', 'http');
    demoComments.set(id, list.filter((c) => c.comment_id !== commentId));
    return { status: 'deleted', comment_id: commentId };
  },
  story: () => mock('story'),
  interrogate: async (id, { employee_id, question, history }) => {
    await new Promise((resolve) => { setTimeout(resolve, 500); }); // a short pause feels like a person
    return scriptedAnswer(employee_id, question, history);
  },
  officeThoughts: async (id) => demoOfficeThoughts(id),
  agentProfile: async (employeeId) => {
    const story = await mock('story');
    const char = (story.characters ?? []).find((c) => c.employee_id === employeeId) ?? {};
    const entry = DEMO_MYSTERY_POOL.find((p) => p.employee_id === employeeId);
    const name = char.name || entry?.name || `Employee ${employeeId}`;
    return {
      employee_id: employeeId,
      name,
      department: entry?.dept || 'Sales',
      role: entry?.role || 'Staff Member',
      device_id: `D${employeeId.slice(1)}`,
      company_email: `${name.toLowerCase().replace(' ', '.')}@dundermifflin.example`,
      personal_email: `${name.toLowerCase().replace(' ', '.')}@mailbox.example`,
      status: employeeId === 'E007' ? 'resigned' : 'active',
      resignation_date: employeeId === 'E007' ? '2026-12-06' : '',
      bio: char.bio || `${name} works at the Scranton branch of Dunder Mifflin.`,
      speaking_style: char.speaking_style || 'Natural Scranton workplace cadence.',
      typical_day: char.typical_day || 'Handles branch accounts and daily operations.',
      mission: 'Protect quarterly targets and survive Michael Scott hallway check-ins.',
      traits: ['observant', 'scranton-vet', 'deadline-focused'],
      allies: ['Dwight Schrute (E002)', 'Pam Beesly (E016)'],
      rivals: ['PaperPlex'],
      office_quirk: 'Glances toward the conference room whenever the shredder starts.',
      mood: 'calm',
      pressure: 10,
      turns_seen: 0,
      thought: 'Just trying to finish my real work while half the office whispers near the coffee pot.',
      heard_rumors: ['Michael Scott praised the Sales team hustle after Scranton City Schools.', 'IT posted a Helpdesk link reminder.'],
      admitted_facts: [],
      events: [],
      event_count: 0,
      conversations: [
        { speaker_id: 'E002', speaker_name: 'Dwight Schrute', listener_id: employeeId, listener_name: name, topic: 'after-hours server logs', line: 'I logged every badge swipe since 6 AM and that off-hours export looks suspicious.', mood: 'angry', source: 'scripted' },
        { speaker_id: employeeId, speaker_name: name, listener_id: 'E002', listener_name: 'Dwight Schrute', topic: 'after-hours server logs', line: 'Relax Dwight, everyone on this floor stays late before a big Scranton bid.', mood: 'calm', source: 'scripted' },
      ],
    };
  },
  agentConversations: async () => [],
  converseAgents: async ({ speaker_id = 'E002', listener_id = 'E007' } = {}) => ({
    turns: [
      { speaker_id, speaker_name: 'Dwight Schrute', listener_id, listener_name: listener_id, topic: 'branch audit', line: 'Tell me where your workstation backup went last night.', mood: 'angry', source: 'scripted' },
      { speaker_id: listener_id, speaker_name: listener_id, listener_id: speaker_id, listener_name: 'Dwight Schrute', topic: 'branch audit', line: 'Check the shared drive before throwing binder clips at my desk, Dwight.', mood: 'calm', source: 'scripted' },
    ],
    conversations: [],
  }),
  mysteryCase: async () => buildDemoMysteryCase(),
  reshuffleMystery: async () => {
    const before = demoCulprit().employee_id;
    do demoMysterySeed = newDemoSeed(); while (demoCulprit().employee_id === before); // always a different spy
    return buildDemoMysteryCase();
  },
  accuse: async (id, call) => {
    const c = await mockCase(id);
    if (id === 'CASE-MYSTERY') {
      const culprit = demoCulprit();
      const right = call.employee_id === culprit.employee_id && call.verdict === 'accuse';
      return {
        score: right ? 100 : 35,
        outcome: right ? 'case_solved' : 'wrong_call',
        correct_verdict: 'accuse',
        contained: false,
        feedback: [`Offline demo culprit was ${culprit.name} (${culprit.employee_id}).`],
        mystery_culprit: culprit,
      };
    }
    return scoreCall(c, call, (c.campaign_ids ?? []).every((x) => demoQuarantined.has(x)));
  },
  datareqStart: async (seed) => datareq.start(seed),
  datareqSend: async (sessionId, stepId, choice) => demoSession(datareq.sendStep(sessionId, stepId, choice)),
  datareqInbox: async (sessionId) => demoSession(datareq.inbox(sessionId)),
  datareqChart: async (sessionId, channel) => datareq.chart(sessionId, channel),
  datareqAnswer: async (sessionId, letters) => demoSession(datareq.answer(sessionId, letters)),
  branchReply: async () => ({ text: null, source: 'library' }),
  mail: () => mock('mail'),
  mysteryMail: async () => [],
  inspect: async (id) => {
    const found = (await mock('mail-inspect'))[id];
    if (!found) throw new ApiError(`There is no email called ${id}.`, 'http', 404);
    return normaliseInspect(found);
  },
  campaigns: demoCampaigns,
  quarantine: async (id) => {
    await demoCampaign(id);
    demoQuarantined.add(id);
    return demoCampaign(id);
  },
  warn: async (id, employee_ids) => {
    await demoCampaign(id);
    return { campaign_id: id, warned: employee_ids.length };
  },
};

export const createClient = (mode) => (mode === 'live' ? liveClient : demoClient);
