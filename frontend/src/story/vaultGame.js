// Checkpoint 4: The Insider Threat & Corporate Vault.
// Round 1 (Detect): read the night's badge log and flag the real leaks, not the look-alikes.
// Round 2 (Secure): fix the vault's who-can-open-what table, then Dwight's pen-test tries to break in.
// Pure logic only, seeded like the maze in checkpoint 3, so every run differs and tests can replay one. All the story text is here.
import { Rng } from './datareq.js';

export const LIVES = 3;      // wrong flags allowed before Michael loses patience
export const THREATS = 3;    // real leaks hidden in every night's log
export const DECOYS = 3;     // scary-looking but harmless entries

export const OFFICE_RULES = [
  'Work hours are 9:00 to 18:00. Late work needs a ticket.',
  'A normal day is about 12 files. Over 100 is a red flag.',
  'You open only what your own department needs.',
  'USB drives must be registered with IT first.',
  'Approved jobs (backups, boss reviews) are fine.',
];

export const BRIEF = {
  michael: 'Pam got the access code for the Q3 price plan. But PaperPlex still has people inside, and that plan cannot leak like the last one. Dwight put badge readers on everything. Read tonight\'s log and flag the three real leaks.',
  warning: 'Careful: some odd-looking entries are innocent. A wrong flag costs you a stapler.',
  vault: 'Good work. Now lock the Q3 price plan in the vault. Someone left the permissions a mess. Set who may open each file, then Dwight tries to break in.',
};

const P = {
  ryan: { name: 'Ryan Howard', dept: 'Sales' },
  creed: { name: 'Creed Bratton', dept: 'Finance' },
  pam: { name: 'Pam Beesly', dept: 'IT' },
  michael: { name: 'Michael Scott', dept: 'Manager' },
  hank: { name: 'Hank Tate', dept: 'IT' },
  angela: { name: 'Angela Martin', dept: 'Finance' },
  jim: { name: 'Jim Halpert', dept: 'Sales' },
  dwight: { name: 'Dwight Schrute', dept: 'Sales' },
  kevin: { name: 'Kevin Malone', dept: 'Finance' },
  oscar: { name: 'Oscar Martinez', dept: 'Finance' },
  stanley: { name: 'Stanley Hudson', dept: 'Sales' },
  phyllis: { name: 'Phyllis Vance', dept: 'Sales' },
  kelly: { name: 'Kelly Kapoor', dept: 'Temp' },
  toby: { name: 'Toby Flenderson', dept: 'Manager' },
};
const person = (key) => ({ who: P[key].name, dept: P[key].dept });

const pick = (rng, list) => list[rng.below(list.length)];
const clock = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const at = (rng, from, to) => clock(from + rng.below(to - from), rng.below(60));

// Real leaks. Each returns what the log line shows plus why it is a leak.
const LEAKS = [
  (rng) => {
    const n = 200 + rng.below(200);
    return { ...person(pick(rng, ['ryan', 'jim', 'stanley'])), time: at(rng, 1, 5), what: `Downloaded ${n} files`, where: '/sales/client-list/', size: `${n} files`,
      title: 'Midnight bulk download', why: `${n} files at night, when a normal day is about 12. Classic data hoarding before quitting.` };
  },
  (rng) => ({ ...person(pick(rng, ['creed', 'kevin'])), time: at(rng, 18, 23), what: 'Copied to USB-DRIVE (not registered)', where: '/finance/bid-2026/', size: '1.2 GB',
    title: 'Unregistered USB copy', why: 'The bid folder went onto a USB drive nobody registered with IT.' }),
  (rng) => ({ ...person(pick(rng, ['dwight', 'phyllis'])), time: at(rng, 10, 16), what: 'Opened 40 payroll files', where: '/hr/payroll/', size: '40 files',
    title: 'Sales reading payroll', why: 'Sales has no need to know payroll. This is out of their department.' }),
  (rng) => ({ ...person('pam'), time: at(rng, 3, 6), what: 'Login from Bucharest after 6 failed tries', where: 'VPN 185.220.101.47', size: '885 MB out',
    title: 'Hijacked login', why: 'Six failures then a login from Romania, then 885 MB out. The account was taken over, so Pam is a victim to support, not a culprit.' }),
  (rng) => ({ ...person(pick(rng, ['kelly', 'ryan'])), time: at(rng, 19, 23), what: 'Uploaded to paper-share-drop.example', where: 'External website', size: '640 MB',
    title: 'Upload to an outside site', why: 'A big upload to an unknown outside site. Company data should never go there.' }),
];

// Look-alikes that are fine. Flagging one costs a stapler.
const DECOYS_POOL = [
  () => ({ ...person('hank'), time: '02:00', what: 'Nightly backup, 1.5 GB', where: '/backups/', size: '1.5 GB',
    title: 'Approved backup', why: 'Hank runs this backup every night. It has an approved ticket.' }),
  () => ({ ...person('michael'), time: '10:30', what: 'Downloaded Q3 price plan, 60 files', where: '/sales/q3/', size: '60 files',
    title: 'Boss reviewing the plan', why: 'Michael reviews the quarterly plan in business hours. It is his job.' }),
  () => ({ ...person('angela'), time: '20:15', what: 'Opened finance sheets (ticket QC-114)', where: '/finance/q3/', size: '35 files',
    title: 'Quarter close overtime', why: 'Late, but it has a ticket and it is her own department.' }),
  () => ({ ...person('jim'), time: '21:10', what: 'Login from Philadelphia hotel', where: 'VPN (approved trip)', size: '2 files',
    title: 'Approved business trip', why: 'Jim is on an approved trip. The login matches his travel booking.' }),
];

// Everyday lines: nothing wrong at all.
const NORMAL_POOL = [
  ['oscar', 'Opened 6 files', '/finance/q3/'], ['phyllis', 'Printed 3 pages', 'Printer 2'], ['stanley', 'Opened 4 files', '/sales/leads/'],
  ['toby', 'Opened 8 files', '/hr/policies/'], ['kevin', 'Opened 5 files', '/finance/ledger/'], ['jim', 'Badge in, front door', 'Reception'],
  ['dwight', 'Opened 9 files', '/sales/leads/'], ['kelly', 'Printed 2 pages', 'Printer 1'], ['oscar', 'Badge in, front door', 'Reception'],
  ['angela', 'Opened 7 files', '/finance/ledger/'], ['michael', 'Opened 3 files', '/management/'], ['pam', 'Opened 10 files', '/it/tickets/'],
];

/**
 * One night's log: 3 real leaks, 3 look-alikes, 8 normal lines, sorted by time.
 * Each row: { id, time, who, dept, what, where, size, kind: 'leak' | 'decoy' | 'normal', title, why }.
 */
export function buildLog(seed) {
  const rng = new Rng((seed ^ 0x7f4a7c15) >>> 0);
  const leaks = rng.shuffle(LEAKS).slice(0, THREATS).map((make) => ({ ...make(rng), kind: 'leak' }));
  const decoys = rng.shuffle(DECOYS_POOL).slice(0, DECOYS).map((make) => ({ ...make(rng), kind: 'decoy' }));
  const normal = rng.shuffle(NORMAL_POOL).slice(0, 8).map(([key, what, where]) => ({
    ...person(key), time: at(rng, 9, 18), what, where, size: what.match(/\d+/)?.[0] ? `${what.match(/\d+/)[0]} ${what.includes('page') ? 'pages' : 'files'}` : '-',
    kind: 'normal', title: 'Normal work', why: 'Ordinary work for this person, in office hours.',
  }));
  const rows = [...leaks, ...decoys, ...normal].sort((a, b) => a.time.localeCompare(b.time)).map((row, i) => ({ ...row, id: `r${i}` }));
  return { rows, threats: THREATS };
}

export const startAudit = () => ({ found: [], wrong: [], lives: LIVES });
export const auditWon = (state, log) => state.found.length >= log.threats;
export const auditLost = (state) => state.lives <= 0;

/** Flag one row. Returns the new state and the row, so the screen can explain the verdict. */
export function flagRow(state, log, id) {
  const row = log.rows.find((r) => r.id === id);
  if (!row || state.found.includes(id) || state.wrong.includes(id) || auditWon(state, log) || auditLost(state)) return { state, row: null };
  if (row.kind === 'leak') return { state: { ...state, found: [...state.found, id] }, row };
  return { state: { ...state, wrong: [...state.wrong, id], lives: state.lives - 1 }, row };
}

// ---- Round 2: the vault ----
export const ROLES = ['Manager', 'Sales', 'Finance', 'IT', 'Temp'];
export const DOCS = [
  { id: 'price', name: 'Q3 Price Plan', allow: ['Manager', 'Sales'] },
  { id: 'clients', name: 'Client List', allow: ['Manager', 'Sales'] },
  { id: 'payroll', name: 'Payroll', allow: ['Manager', 'Finance'] },
  { id: 'bid', name: 'Bid 2026', allow: ['Manager', 'Finance'] },
  { id: 'backups', name: 'Server Backups', allow: ['IT'] },
];
const WHO_FOR_ROLE = { Manager: 'Michael Scott', Sales: 'Jim Halpert', Finance: 'Angela Martin', IT: 'Hank Tate', Temp: 'Kelly Kapoor' };

/** The right answer: matrix[docId][role] is true when that role may open the file. */
export const policyMatrix = () => Object.fromEntries(DOCS.map((d) => [d.id, Object.fromEntries(ROLES.map((r) => [r, d.allow.includes(r)]))]));

/** The messy table the player starts with: four cells flipped (two too open, two too strict), different every run. */
export function makeVault(seed) {
  const rng = new Rng((seed ^ 0x2545f491) >>> 0);
  const matrix = policyMatrix();
  const open = rng.shuffle(DOCS.flatMap((d) => ROLES.filter((r) => !matrix[d.id][r]).map((r) => [d.id, r]))).slice(0, 2);
  const strict = rng.shuffle(DOCS.flatMap((d) => ROLES.filter((r) => matrix[d.id][r]).map((r) => [d.id, r]))).slice(0, 2);
  [...open, ...strict].forEach(([d, r]) => { matrix[d][r] = !matrix[d][r]; });
  return matrix;
}

export const toggleCell = (matrix, docId, role) => ({ ...matrix, [docId]: { ...matrix[docId], [role]: !matrix[docId][role] } });

/** Every cell that differs from the policy. */
export function wrongCells(matrix) {
  const right = policyMatrix();
  return DOCS.flatMap((d) => ROLES.filter((r) => matrix[d.id][r] !== right[d.id][r]).map((r) => ({ docId: d.id, role: r })));
}

/**
 * Dwight's pen-test: he tries to open files as different people. Up to 3 broken cells show up as failures
 * (too open: he gets in; too strict: the right person is locked out), mixed with a few that work.
 */
export function penTest(matrix, seed) {
  const rng = new Rng((seed ^ 0x51ed270b) >>> 0);
  const right = policyMatrix();
  const name = (id) => DOCS.find((d) => d.id === id).name;
  const asResult = ({ docId, role }) => ({ docId, role, who: WHO_FOR_ROLE[role], doc: name(docId), shouldAllow: right[docId][role], granted: matrix[docId][role], ok: matrix[docId][role] === right[docId][role] });
  const broken = rng.shuffle(wrongCells(matrix)).slice(0, 3).map(asResult);
  const fine = rng.shuffle(DOCS.flatMap((d) => ROLES.map((r) => ({ docId: d.id, role: r }))).filter(({ docId, role }) => matrix[docId][role] === right[docId][role])).slice(0, 6 - broken.length).map(asResult);
  return { passed: wrongCells(matrix).length === 0, results: rng.shuffle([...broken, ...fine]), wrong: wrongCells(matrix).length };
}

/** Points, out of 1000: a stapler lost costs 150 and a failed pen-test costs 100. */
export const score = ({ lives, failedLocks }) => Math.max(100, 1000 - (LIVES - lives) * 150 - failedLocks * 100);

export function rank(points) {
  if (points >= 900) return 'Head of Security';
  if (points >= 700) return 'Assistant to the Regional Manager';
  if (points >= 500) return 'Night Watchman';
  return 'Intern with a Flashlight';
}
