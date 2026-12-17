// The only file that talks to the backend.
// probeApi() picks the mode once; createClient(mode) then gives every screen the same methods,
// so live and demo data are never mixed on one screen.
import { buildReport } from './report.js';

const BASE = (import.meta.env?.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
const PROBE_TIMEOUT = 2_000;
const READ_TIMEOUT = 15_000;
const RUN_TIMEOUT = 300_000; // detection trains models, so a run can take minutes

export class ApiError extends Error {
  /** @param {'network'|'timeout'|'http'|'format'} kind */
  constructor(message, kind) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
  }
}

async function request(url, { timeout = READ_TIMEOUT, as = 'json', method = 'GET' } = {}) {
  let response;
  let body;
  try {
    response = await fetch(url, { method, signal: AbortSignal.timeout(timeout) });
    body = await response.text();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new ApiError('The server took too long to answer.', 'timeout');
    throw new ApiError('The server could not be reached.', 'network');
  }
  if (!response.ok) {
    throw new ApiError(
      response.status === 404 ? 'The server has no data for this request.' : `The server answered with an error (${response.status}).`,
      'http',
    );
  }
  if (as === 'text') return body;
  try {
    return JSON.parse(body);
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

const liveClient = {
  alerts: () => request(`${BASE}/api/alerts`),
  cases: () => request(`${BASE}/api/cases`),
  caseById: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}`),
  report: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/report`, { as: 'text' }),
  verify: (id) => request(`${BASE}/api/cases/${encodeURIComponent(id)}/verify`),
  evaluation: () => request(`${BASE}/api/eval`),
  run: () => request(`${BASE}/api/run`, { method: 'POST', timeout: RUN_TIMEOUT }),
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

const demoClient = {
  alerts: () => mock('alerts'),
  cases: async () => (await mock('cases')).map(summariseCase),
  caseById: mockCase,
  report: async (id) => buildReport(await mockCase(id), await mock('alerts')),
  verify: async (id) => checkLinks(await mockCase(id)),
  evaluation: () => mock('eval'),
  run: () => Promise.reject(new ApiError('Run analysis needs the live API.', 'http')),
};

export const createClient = (mode) => (mode === 'live' ? liveClient : demoClient);
