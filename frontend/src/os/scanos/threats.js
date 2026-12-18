// ScanOS: the threats it can find. Pure data and helpers, so they can be tested.
// These are part of the game's own pretend computer. Nothing here touches the real machine.
import db from '../../localDb.js';

export const quarantineCmd = (id) => `shield quarantine --campaign ${id} --block-sender --notify-staff --confirm`;
export const FIX_ALL_CMD = 'shield fix --all --confirm';

export const SEVERITY = {
  critical: { label: 'CRITICAL', color: '#b91c1c', rank: 0 },
  high: { label: 'HIGH', color: '#d4450c', rank: 1 },
  medium: { label: 'MEDIUM', color: '#a16207', rank: 2 },
  low: { label: 'LOW', color: '#475569', rank: 3 },
};

/**
 * The pool of pretend system threats. Each scan picks a few of them at random (see pickSystemThreats).
 * `severities` are the levels it may show, `flags` are different ways its fix command can be written,
 * and `steps` is what the Terminal shows while it fixes one.
 */
export const THREAT_POOL = [
  { id: 'THR-101', severities: ['critical', 'high'], where: 'Startup items', title: 'Hidden keylogger "kbd_helper.exe"',
    why: 'A program starts with the computer and records every key typed, including passwords. It sends the log to an outside server.',
    flags: ['--kill-process kbd_helper.exe --remove-startup --purge-keylog', '--terminate kbd_helper.exe --pid 4412 --delete-binary --wipe-log', '--kill-process kbd_helper.exe --unregister-run-key --shred-capture'],
    steps: ['Stopping process kbd_helper.exe (PID 4412)', 'Removing the startup entry that relaunches it', 'Deleting kbd_helper.exe from C:\\Users\\Public', 'Wiping the captured key log (2.1 MB)', 'Re-checking all startup items'] },
  { id: 'THR-102', severities: ['high', 'critical'], where: 'Network ports', title: 'Unapproved remote-access tool "AnyDeskLite"',
    why: 'Port 7070 is open and a remote-control tool is listening. Anyone with the code could watch the screen and copy files.',
    flags: ['--close-port 7070 --uninstall AnyDeskLite --block-relays', '--port 7070 --action close --stop-service AnyDeskLite --firewall-deny', '--close-port 7070 --remove-package AnyDeskLite --flush-sessions'],
    steps: ['Closing port 7070', 'Stopping the AnyDeskLite service', 'Uninstalling AnyDeskLite', 'Blocking its relay servers in the firewall', 'Re-scanning open ports'] },
  { id: 'THR-103', severities: ['medium', 'high'], where: 'Accounts', title: 'Old account "intern.temp" is still active',
    why: 'The intern left months ago. The account still works and its password was never changed, so a stranger could use it.',
    flags: ['--disable-account intern.temp --revoke-sessions --audit-log', '--user intern.temp --lock --reset-password --revoke-shares', '--disable-account intern.temp --kick-sessions --log-change'],
    steps: ['Disabling the account intern.temp', 'Signing out its open sessions', 'Revoking its file-share access', 'Recording the change in the audit log'] },
  { id: 'THR-104', severities: ['low', 'medium'], where: 'Device settings', title: 'USB autorun is switched on',
    why: 'A USB stick can start a program the moment it is plugged in. This is how many infected sticks spread.',
    flags: ['--disable-usb-autorun --apply-policy', '--setting usb.autorun=off --enforce-policy', '--disable-autorun --policy office-devices --verify'],
    steps: ['Turning off USB autorun', 'Applying the office device policy', 'Checking the policy was saved'] },
  { id: 'THR-105', severities: ['high', 'medium'], where: 'Scheduled tasks', title: 'Hidden task "UpdateCheck" runs a script at night',
    why: 'A scheduled task runs a script every night at 02:00 and sends a file list to an outside address. It is not part of any real update.',
    flags: ['--remove-task UpdateCheck --delete-script --block-host 203.0.113.45', '--task UpdateCheck --disable --quarantine-script --deny-egress', '--remove-task UpdateCheck --purge-script --log-evidence'],
    steps: ['Disabling the scheduled task UpdateCheck', 'Moving its script to quarantine', 'Blocking the outside address it calls', 'Saving the script as evidence'] },
  { id: 'THR-106', severities: ['critical', 'high'], where: 'Browser', title: 'Rogue browser extension "PDF Helper Pro"',
    why: 'An extension reads every page you open, including webmail, and copies form fields to a server it does not name.',
    flags: ['--remove-extension "PDF Helper Pro" --clear-cookies --reset-browser', '--extension pdf-helper-pro --uninstall --revoke-tokens', '--remove-extension pdf-helper-pro --flush-cache --force-signout'],
    steps: ['Disabling the extension PDF Helper Pro', 'Removing it from every browser profile', 'Clearing stolen-session cookies', 'Signing out of open web sessions'] },
  { id: 'THR-107', severities: ['medium', 'high'], where: 'Network settings', title: 'Hosts file redirects the payroll site',
    why: 'Someone added lines to the hosts file, so the payroll site name points to a fake server that collects logins.',
    flags: ['--restore-hosts --remove-entry payroll.dunder-mifflin.test --flush-dns', '--hosts --repair --block-ip 198.51.100.23 --flush-dns', '--restore-hosts --backup --flush-dns'],
    steps: ['Backing up the hosts file', 'Removing the false payroll entries', 'Flushing the DNS cache', 'Checking the payroll site resolves correctly'] },
  { id: 'THR-108', severities: ['low', 'medium'], where: 'Device settings', title: 'Firewall is off on the guest network',
    why: 'The guest Wi-Fi profile has the firewall switched off, so any visitor device could reach office computers.',
    flags: ['--enable-firewall --profile guest --apply-policy', '--setting firewall.guest=on --enforce-policy', '--firewall on --scope guest --verify'],
    steps: ['Turning the firewall on for the guest profile', 'Applying the default block rules', 'Checking the rules were saved'] },
  { id: 'THR-109', severities: ['high', 'critical'], where: 'Processes', title: 'Credential stealer "svchost32.exe" is running',
    why: 'A fake system program with a look-alike name reads saved passwords from the browser and uploads them.',
    flags: ['--kill-process svchost32.exe --delete-binary --reset-saved-passwords', '--terminate svchost32.exe --pid 5120 --quarantine-binary --force-password-reset', '--kill-process svchost32.exe --remove-service --wipe-cache'],
    steps: ['Stopping process svchost32.exe (PID 5120)', 'Deleting the fake system file', 'Clearing the saved password cache', 'Forcing a password reset at next sign-in'] },
  { id: 'THR-110', severities: ['medium', 'low'], where: 'Accounts', title: 'Shared admin password has not changed in 400 days',
    why: 'Several staff know the shared admin password and it was never rotated, so a former employee may still have it.',
    flags: ['--rotate-password it.admin --expire-sessions --notify-owner', '--user it.admin --reset-password --require-mfa', '--rotate-password it.admin --audit-log --notify-owner'],
    steps: ['Rotating the it.admin password', 'Requiring a second sign-in step', 'Signing out old sessions', 'Recording the change in the audit log'] },
];

export const rand = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(([, x]) => x);
const lower = (x) => x.replace(/^./, (c) => c.toLowerCase());

/** Builds one threat for a scan: a random severity and a random way of writing its fix command. */
function instantiate(t) {
  return { ...t, severity: rand(t.severities), command: `shield fix --threat ${t.id} ${rand(t.flags)} --confirm`, comments: t.steps.slice(0, 3).map(lower) };
}

/** A random set of 3 to 5 system threats from the pool, in no fixed order. */
export function pickSystemThreats() {
  const count = 3 + Math.floor(Math.random() * 3);
  return shuffle(THREAT_POOL).slice(0, count).map(instantiate);
}

export const SYSTEM_THREATS = THREAT_POOL; // the terminal looks fixes up here when no scan has saved its own set

/** Every threat in this scan: its system threats plus any phishing campaign not yet quarantined. */
export function buildThreats(campaigns = [], systemThreats = []) {
  const mail = campaigns.filter((c) => !c.quarantined).map((c) => ({
    id: c.campaign_id, kind: 'campaign', severity: 'high', where: 'Mail gateway',
    title: `Phishing campaign from ${c.sender_domain}`,
    why: `${c.stats?.sent ?? 0} staff were sent fake mail from ${c.sender}${c.stats?.clicked ? `, and ${c.stats.clicked} clicked` : ''}. It is still allowed through.`,
    command: quarantineCmd(c.campaign_id),
    comments: [`blocks ${c.sender_domain}`, 'its mail can no longer reach staff'],
  }));
  const system = systemThreats.map((t) => ({ ...t, kind: 'system' }));
  return [...system, ...mail].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank);
}

// ---- The saved scan: in the local database, table "scanos" ----
const TABLE = 'scanos';
const KEY = 'state';
const empty = () => ({ scannedAt: null, found: [], fixed: {}, threats: [] });

export const loadScan = () => ({ ...empty(), ...db.get(TABLE, KEY, {}) });

/** Decides what a scan will find, before it runs, so the scan screen and the results agree. With 4 or more system threats, one was already handled. */
export function planScan() {
  const threats = pickSystemThreats();
  const fixed = {};
  if (threats.length >= 4) fixed[rand(threats).id] = new Date().toISOString();
  return { threats, fixed };
}

/** How many threats are still open in a plan: its unfixed system threats plus the active phishing campaigns. */
export const openCount = (plan, campaigns = []) => plan.threats.filter((t) => !plan.fixed[t.id]).length + campaigns.filter((c) => !c.quarantined).length;

/** Remembers a finished scan. Pass the plan the scan screen was showing. */
export function saveScan(campaigns = [], plan = planScan()) {
  const { threats, fixed } = plan;
  return db.set(TABLE, KEY, { scannedAt: new Date().toISOString(), found: buildThreats(campaigns, threats).map((t) => t.id), fixed, threats });
}

export function markFixed(id) {
  const s = loadScan();
  return db.set(TABLE, KEY, { ...s, fixed: { ...s.fixed, [id]: new Date().toISOString() } });
}

export const clearScan = () => db.remove(TABLE, KEY);
export const onScanChange = (fn) => db.onChange(TABLE, fn);
