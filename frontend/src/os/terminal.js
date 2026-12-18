// The terminal commands. Kept apart from React so they can be tested.
import { headline, plural } from '../format.js';
import { APPS } from './apps/registry.js';
import { SYSTEM_THREATS } from './scanos/threats.js';

/** "verify case-2" becomes { name: 'verify', args: ['case-2'] }. */
export function parseCommand(line) {
  let words = line.trim().split(/\s+/);
  if (words[0]?.toLowerCase() === 'shield' && words.length > 1) words = words.slice(1); // 'shield fix ...' is the same as 'fix ...'
  const [name = '', ...rest] = words;
  // Long form: 'fix --threat THR-101 --kill-process x --confirm'. The target is the value after --threat/--campaign/--case; --all means 'all'; other flags only describe the action.
  const args = [];
  for (let i = 0; i < rest.length; i += 1) {
    const w = rest[i];
    if (w === '--all') args.push('all');
    else if (w === '--threat' || w === '--campaign' || w === '--case') { if (rest[i + 1]) args.push(rest[i + 1]); i += 1; }
    else if (!w.startsWith('--') && !rest[i - 1]?.startsWith('--')) args.push(w);
  }
  return { name: name.toLowerCase(), args };
}

/** Accepts CASE-002, case-2 and 2. Gives an empty string when there is no number. */
export function toId(prefix, text = '') {
  const m = new RegExp(`^(?:${prefix}-?)?(\\d{1,4})$`, 'i').exec(text);
  return m ? `${prefix}-${m[1].padStart(3, '0')}` : '';
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const bar = (pct) => `[${'#'.repeat(Math.round(pct / 10)).padEnd(10, '.')}] ${String(pct).padStart(3)}%`;

/** Fixes one system threat step by step. `say(text, replace)` shows live progress; the full transcript comes back. */
async function fixOne(threat, env, say) {
  const out = [`Fixing ${threat.id}: ${threat.title}`];
  say(out[0]);
  for (const step of threat.steps) {
    for (const pct of [0, 30, 60, 90]) {
      say(`${bar(pct)}  ${step}`, pct > 0);
      await sleep(env.stepMs ?? 0);
    }
    const done = `${bar(100)}  ${step}`;
    say(done, true);
    out.push(done);
  }
  env.scanos.markFixed(threat.id);
  out.push(`${threat.id} is fixed.`);
  say(out.at(-1));
  return out;
}

const HELP = [
  'help                  show this list',
  'cases                 list all cases',
  'campaigns             list email campaigns',
  'scan                  run the full analysis again',
  'verify CASE-002       check the evidence chain of a case',
  'quarantine CAMP-001   block the sender of a campaign',
  'fix THR-101           fix a threat that ScanOS found (or: fix all)',
  'open mail             open an app',
  'clear                 empty the screen',
];

/**
 * Runs one line. `env` gives { client, mode, campaigns, quarantine, scan, open, onVerified }.
 * @returns {Promise<{ lines: string[], bad?: boolean, clear?: boolean }>}
 */
export async function runCommand(line, env) {
  const { name, args } = parseCommand(line);
  const bad = (...lines) => ({ lines, bad: true });
  try {
    switch (name) {
      case '': return { lines: [] };
      case 'help': return { lines: HELP };
      case 'clear': return { lines: [], clear: true };
      case 'cases': {
        const cases = await env.client.cases();
        return { lines: cases.length ? cases.map((c) => `${c.case_id}  ${c.severity.padEnd(8)}  ${headline(c)}`) : ['No cases yet. Try: scan'] };
      }
      case 'campaigns': {
        const list = env.campaigns();
        return { lines: list.length
          ? list.map((c) => `${c.campaign_id}  ${c.quarantined ? 'quarantined' : 'active     '}  ${c.stats.sent} sent, ${c.stats.clicked} clicked  ${c.sender}`)
          : ['No campaigns found.'] };
      }
      case 'scan': {
        const result = await env.scan();
        const counts = Object.entries(result ?? {}).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k.replaceAll('_', ' ')}: ${v}`);
        return { lines: ['Scan complete.', ...counts, ...(env.mode === 'demo' ? ['Demo data: the results are already up to date.'] : [])] };
      }
      case 'verify': {
        const id = toId('CASE', args[0]);
        if (!id) return bad('Which case? Try: verify CASE-002');
        const r = await env.client.verify(id);
        if (r.chain_valid) env.onVerified(id);
        return { lines: [`${id}: ${r.chain_valid ? 'CHAIN VALID' : 'CHAIN BROKEN'}, ${plural(r.checked, 'item')} checked.`], bad: !r.chain_valid };
      }
      case 'quarantine': {
        const id = toId('CAMP', args[0]);
        if (!id) return bad('Which campaign? Try: quarantine CAMP-001');
        const found = env.campaigns().find((c) => c.campaign_id === id);
        if (!found) return bad(`There is no campaign called ${id}. Try: campaigns`);
        if (found.quarantined) return { lines: [`${id} is already in quarantine.`] };
        await env.quarantine(id);
        return { lines: [`${id} is in quarantine. ${found.sender_domain} cannot reach staff any more.`] };
      }
      case 'fix': {
        if (!env.scanos) return bad('ScanOS is not available here.');
        const say = env.say ?? (() => {});
        const found = env.scanos.found();
        const fixed = env.scanos.fixed();
        const saved = env.scanos.threats?.() ?? [];
        const pool = saved.length ? saved : SYSTEM_THREATS; // the set this scan found
        if (!found.length) return bad('Nothing to fix yet. Open ScanOS and run a scan first.');
        const wanted = args[0]?.toLowerCase();
        if (wanted === 'all') {
          const todo = pool.filter((t) => found.includes(t.id) && !fixed[t.id]);
          if (!todo.length) return { lines: ['All system threats are already fixed. Campaigns need: quarantine CAMP-001'] };
          const lines = [];
          for (const t of todo) lines.push(...await fixOne(t, env, say));
          return { lines: [...lines, `${todo.length} threat${todo.length === 1 ? '' : 's'} fixed. Open ScanOS and scan again to confirm.`], streamed: true };
        }
        const threat = pool.find((t) => t.id.toLowerCase() === wanted);
        if (!threat) return bad('Which threat? Try: fix THR-101, or fix all. ScanOS shows the exact command.');
        if (!found.includes(threat.id)) return bad(`${threat.id} was not found by a scan. Run ScanOS first.`);
        if (fixed[threat.id]) return { lines: [`${threat.id} is already fixed.`] };
        return { lines: [...await fixOne(threat, env, say), 'Open ScanOS and scan again to confirm.'], streamed: true };
      }
      case 'open': {
        const wanted = args.join(' ').toLowerCase();
        const app = APPS.find((a) => a.id === wanted || a.name.toLowerCase() === wanted);
        if (!app) return bad(`Which app? Try one of: ${APPS.map((a) => a.id).join(', ')}`);
        env.open(app.id);
        return { lines: [`Opening ${app.name}.`] };
      }
      default: return bad(`Sorry, I do not know "${name}". Type help to see what I can do.`);
    }
  } catch (error) {
    return bad(`That did not work. ${error.message}`);
  }
}
