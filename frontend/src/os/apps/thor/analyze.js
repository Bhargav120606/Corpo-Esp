// Thor Shield: a risk score on top of the office link protocol (os/linkCheck.js).
import { checkLink, siteOf, TRUSTED } from '../../linkCheck.js';

const BRANDS = ['dundermifflin', 'paperplex', 'staplerco'];
const SHORTENERS = /(^|\.)(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|cutt\.ly|rebrand\.ly|buff\.ly|shorturl\.at)$/i;
const RISKY_TLD = /\.(zip|mov|xyz|top|tk|ml|ga|cf|gq|click|work|support|country|kim|loan|rest|icu)$/i;
const BAIT_WORDS = ['login', 'signin', 'verify', 'secure', 'update', 'password', 'bank', 'invoice', 'account', 'helpdesk', 'wallet', 'payroll', 'unlock', 'confirm'];

// How much each failed protocol rule adds to the risk.
const RULE_WEIGHT = { https: 15, userinfo: 45, ip: 25, 'lookalike-letters': 30, port: 10, allowlist: 18, redirect: 20, threat: 40, sender: 25, parse: 50 };

/** Folds look-alike characters together so "dundermifflin" and "dunderrnifflin" meet. */
export const skeleton = (s) => s.toLowerCase().replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[1|i]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's');

export function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export const LEVELS = {
  safe: { label: 'SAFE', color: '#16a34a', wash: '#dcfce7' },
  suspicious: { label: 'SUSPICIOUS', color: '#ca8a04', wash: '#fef9c3' },
  dangerous: { label: 'DANGEROUS', color: '#dc2626', wash: '#fee2e2' },
};
export const levelOf = (score) => (score < 25 ? 'safe' : score < 60 ? 'suspicious' : 'dangerous');

/**
 * Scores a pasted link or address from 0 (safe) to 100 (dangerous).
 * Returns the protocol result plus signals: { base, score, level, signals: [{ text, points }] }.
 */
export function analyzeLink(raw, opts = {}) {
  const base = checkLink(raw, opts);
  if (!base) return null;
  const signals = [];
  const add = (text, points) => signals.push({ text, points });

  for (const r of base.failed) add(`${r.name}: ${r.why}`, r.id === 'allowlist' && r.why.startsWith('Look-alike') ? 35 : (RULE_WEIGHT[r.id] ?? 10));

  const host = base.host;
  if (host) {
    const site = siteOf(host);
    const trusted = Object.hasOwn(TRUSTED, site);
    if (!trusted) {
      if (SHORTENERS.test(host)) add('URL shortener: the real destination is hidden until you click.', 20);
      if (RISKY_TLD.test(host)) add(`The ending .${host.split('.').pop()} is common in throw-away scam sites.`, 15);
      const labels = host.split('.');
      if (labels.length >= 4) add(`${labels.length} name parts chained together. Attackers bury the real site at the end.`, 10);
      if ((host.match(/-/g) || []).length >= 3) add('Many hyphens in the name, a pattern of auto-made fake sites.', 8);

      const label = site.split('.')[0];
      for (const brand of BRANDS) {
        const near = label !== brand && editDistance(label, brand) <= 2 && label.length >= brand.length - 2;
        const lookalike = !label.includes(brand) && skeleton(label).includes(skeleton(brand)) && label !== brand;
        if (lookalike) add(`"${label}" is built from look-alike characters to imitate "${brand}".`, 40);
        else if (label.includes(brand)) add(`"${label}" wraps the "${brand}" brand in a different domain: impersonation.`, 25);
        else if (near) add(`"${label}" is one or two letters away from "${brand}" (typosquatting).`, 25);
      }

      const text = `${host}${(() => { try { return new URL(base.href).pathname; } catch { return ''; } })()}`.toLowerCase();
      const hits = BAIT_WORDS.filter((w) => text.includes(w));
      if (hits.length) add(`Bait words in the address: ${hits.join(', ')}.`, Math.min(16, hits.length * 8));
    }
  }

  const score = base.official ? 0 : Math.min(100, signals.reduce((n, s) => n + s.points, 0));
  return { base, score, level: levelOf(score), signals };
}

/** Plain-language advice for a level. */
export const ADVICE = {
  safe: 'Passed every check. Still confirm you expected this link.',
  suspicious: 'Some warning signs. Do not enter a password or bank details. Check with the sender by another route.',
  dangerous: 'Strong signs of phishing. Do not open it. Report it in Mail.',
};
