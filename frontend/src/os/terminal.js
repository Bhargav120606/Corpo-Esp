// The terminal commands. Kept apart from React so they can be tested.
import { headline, plural } from '../format.js';
import { APPS } from './apps/registry.js';

/** "verify case-2" becomes { name: 'verify', args: ['case-2'] }. */
export function parseCommand(line) {
  const [name = '', ...args] = line.trim().split(/\s+/);
  return { name: name.toLowerCase(), args };
}

/** Accepts CASE-002, case-2 and 2. Gives an empty string when there is no number. */
export function toId(prefix, text = '') {
  const m = new RegExp(`^(?:${prefix}-?)?(\\d{1,4})$`, 'i').exec(text);
  return m ? `${prefix}-${m[1].padStart(3, '0')}` : '';
}

const HELP = [
  'help                  show this list',
  'cases                 list all cases',
  'campaigns             list email campaigns',
  'scan                  run the full analysis again',
  'verify CASE-002       check the evidence chain of a case',
  'quarantine CAMP-001   block the sender of a campaign',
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
