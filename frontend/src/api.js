// The only file that talks to the backend.
// probeApi() picks the mode once; createClient(mode) then gives every screen the same methods,
// so live and demo data are never mixed on one screen.
import { scoreCall } from './demo/scoring.js';
import { demoOfficeThoughts, scriptedAnswer } from './demo/suspects.js';
import { normaliseInspect } from './os/mailModel.js';
import { buildReport } from './report.js';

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
  accuse: (id, body) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/accuse`, { method: 'POST', body }),
  mail: () => listOrEmpty(`${BASE}/api/mail`),
  inspect: async (id) => normaliseInspect(await request(`${BASE}/api/mail/${encodeURIComponent(id)}/inspect`)),
  campaigns: () => listOrEmpty(`${BASE}/api/campaigns`),
  quarantine: (id) => request(`${BASE}/api/campaigns/${encodeURIComponent(id)}/quarantine`, { method: 'POST' }),
  warn: (id, employee_ids) => request(`${BASE}/api/campaigns/${encodeURIComponent(id)}/warn`, { method: 'POST', body: { employee_ids } }),
};

const mock = (name) => request(`${import.meta.env?.BASE_URL ?? '/'}mock/${name}.json`);

const mockCase = async (id) => {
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
  accuse: async (id, call) => {
    const c = await mockCase(id);
    return scoreCall(c, call, (c.campaign_ids ?? []).every((x) => demoQuarantined.has(x)));
  },
  mail: () => mock('mail'),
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
