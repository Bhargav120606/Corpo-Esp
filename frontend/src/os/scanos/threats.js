// ScanOS: the threats it can find. Pure data and helpers, so they can be tested.
// These are part of the game's own pretend computer. Nothing here touches the real machine.
import db from '../../localDb.js';

export const SEVERITY = {
  critical: { label: 'CRITICAL', color: '#b91c1c', rank: 0 },
  high: { label: 'HIGH', color: '#d4450c', rank: 1 },
  medium: { label: 'MEDIUM', color: '#a16207', rank: 2 },
  low: { label: 'LOW', color: '#475569', rank: 3 },
};

/** The pretend system threats. `steps` is what the Terminal shows while it fixes one. */
export const SYSTEM_THREATS = [
  {
    id: 'THR-101', severity: 'critical', where: 'Startup items',
    title: 'Hidden keylogger "kbd_helper.exe"',
    why: 'A program starts with the computer and records every key typed, including passwords. It sends the log to an outside server.',
    steps: ['Stopping process kbd_helper.exe (PID 4412)', 'Removing the startup entry that relaunches it', 'Deleting kbd_helper.exe from C:\Users\Public', 'Wiping the captured key log (2.1 MB)', 'Re-checking all startup items'],
  },
  {
    id: 'THR-102', severity: 'high', where: 'Network ports',
    title: 'Unapproved remote-access tool "AnyDeskLite"',
    why: 'Port 7070 is open and a remote-control tool is listening. Anyone with the code could watch the screen and copy files.',
    steps: ['Closing port 7070', 'Stopping the AnyDeskLite service', 'Uninstalling AnyDeskLite', 'Blocking its relay servers in the firewall', 'Re-scanning open ports'],
  },
  {
    id: 'THR-103', severity: 'medium', where: 'Accounts',
    title: 'Old account "intern.temp" is still active',
    why: 'The intern left months ago. The account still works and its password was never changed, so a stranger could use it.',
    steps: ['Disabling the account intern.temp', 'Signing out its open sessions', 'Revoking its file-share access', 'Recording the change in the audit log'],
  },
  {
    id: 'THR-104', severity: 'low', where: 'Device settings',
    title: 'USB autorun is switched on',
    why: 'A USB stick can start a program the moment it is plugged in. This is how many infected sticks spread.',
    steps: ['Turning off USB autorun', 'Applying the office device policy', 'Checking the policy was saved'],
  },
];

/** Every threat ScanOS could report right now: the system ones plus any phishing campaign not yet quarantined. */
export function buildThreats(campaigns = []) {
  const mail = campaigns.filter((c) => !c.quarantined).map((c) => ({
    id: c.campaign_id, kind: 'campaign', severity: 'high', where: 'Mail gateway',
    title: `Phishing campaign from ${c.sender_domain}`,
    why: `${c.stats?.sent ?? 0} staff were sent fake mail from ${c.sender}${c.stats?.clicked ? `, and ${c.stats.clicked} clicked` : ''}. It is still allowed through.`,
    command: `quarantine ${c.campaign_id}`,
    comments: [`blocks ${c.sender_domain}`, 'its mail can no longer reach staff'],
  }));
  const system = SYSTEM_THREATS.map((t) => ({ ...t, kind: 'system', command: `fix ${t.id}`, comments: t.steps.slice(0, 3).map((x) => x.replace(/^./, (c) => c.toLowerCase())) }));
  return [...system, ...mail].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank);
}

export const findThreat = (id, campaigns) => buildThreats(campaigns).find((t) => t.id.toLowerCase() === String(id).toLowerCase());

// ---- The saved scan: in the local database, table "scanos" ----
const TABLE = 'scanos';
const KEY = 'state';
const empty = () => ({ scannedAt: null, found: [], fixed: {} });

export const loadScan = () => ({ ...empty(), ...db.get(TABLE, KEY, {}) });

/** Remembers a finished scan. The system threats are always found. Campaign ids are the ones still active. */
export function saveScan(campaigns = []) {
  const prev = loadScan();
  return db.set(TABLE, KEY, { scannedAt: new Date().toISOString(), found: buildThreats(campaigns).map((t) => t.id), fixed: prev.fixed });
}

export function markFixed(id) {
  const s = loadScan();
  return db.set(TABLE, KEY, { ...s, fixed: { ...s.fixed, [id]: new Date().toISOString() } });
}

export const clearScan = () => db.remove(TABLE, KEY);
export const onScanChange = (fn) => db.onChange(TABLE, fn);
