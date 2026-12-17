// Thor's link protocol. Paste a link and every rule below must pass for it to be OFFICIAL.
// Anything else is FORBIDDEN: the office allows only what it knows (default deny).

/** Sites the office trusts. Their subdomains are trusted too (portal.dundermifflin.example). */
export const TRUSTED = {
  'dundermifflin.example': 'Dunder Mifflin Inc. (our own site)',
  'staplerco.example': 'StaplerCo, a checked office supply vendor',
  'vancepaper.example': 'Vance Paper, a checked vendor',
  'lackawanna.example': 'Lackawanna County, a checked partner',
};
const BRAND = 'dundermifflin';

// Words in a query string that send the visitor on to another site.
const REDIRECT_PARAMS = /^(url|u|redirect|redirect_uri|next|target|dest|destination|goto|continue|return|returnto)$/i;
// The usual shapes of a click tracker: click.x, track.x, links.x, or a path like /r/8F3A.
const TRACKER_HOST = /^(click|track|trk|links?|email|go|r)\./i;
const TRACKER_PATH = /^\/(r|redirect|out|track|click)(\/|$)/i;

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

/** "a.b.dundermifflin.example" becomes "dundermifflin.example". The .example names have two parts. */
export const siteOf = (host) => host.split('.').slice(-2).join('.');

/** True when the text looks like a link or an address someone pasted, and not a search. */
export function looksLikeLink(text) {
  const t = (text ?? '').trim();
  if (!t || /\s/.test(t)) return false;
  return /^[a-z][a-z0-9+.-]*:/i.test(t) || EMAIL.test(t) || /^[^/?#]+\.[a-z]{2,}([/:?#]|$)/i.test(t);
}

const rule = (id, name, ok, why) => ({ id, name, ok, why });

/**
 * Runs the protocol on a pasted link or email address.
 * known: what the office already knows about it, from the local database: { from, spf, dkim } when it was copied from an email.
 * flagged: domains on the threat list (the phishing campaigns).
 */
export function checkLink(raw, { known = null, flagged = [] } = {}) {
  const input = (raw ?? '').trim();
  if (!input) return null;

  if (EMAIL.test(input)) return checkSender(input, flagged);

  const assumed = !/^[a-z][a-z0-9+.-]*:/i.test(input);
  let url;
  try {
    url = new URL(assumed ? `https://${input}` : input);
  } catch {
    return verdict(input, '', [rule('parse', 'It is a real web address', false, 'This is not a link Thor can read.')]);
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const site = siteOf(host);
  const rules = [];

  rules.push(url.protocol === 'https:'
    ? rule('https', 'Uses https://', true, assumed ? 'No protocol was given, so Thor opened it with https://.' : 'The connection is encrypted.')
    : rule('https', 'Uses https://', false, `It uses ${url.protocol}// . The office only opens https:// links.`));

  rules.push(url.username || url.password
    ? rule('userinfo', 'No name before an @', false, `Everything before the @ is ignored. "${decodeURIComponent(url.username)}" is a disguise: the real site is ${host}.`)
    : rule('userinfo', 'No name before an @', true, 'Nothing hides the real site.'));

  rules.push(IPV4.test(host) || host.startsWith('[') || /^\d+$/.test(host)
    ? rule('ip', 'Has a site name, not a number', false, `${host} is a bare server address. Real company sites use a name.`)
    : rule('ip', 'Has a site name, not a number', true, `The site name is ${host}.`));

  rules.push(host.split('.').some((part) => part.startsWith('xn--')) || /[^\x00-\x7f]/.test(input)
    ? rule('lookalike-letters', 'Only plain letters', false, 'It uses look-alike letters from another alphabet (punycode).')
    : rule('lookalike-letters', 'Only plain letters', true, 'No look-alike letters.'));

  rules.push(url.port && url.port !== '443'
    ? rule('port', 'Normal port', false, `It asks for port ${url.port}. Company sites use the normal one.`)
    : rule('port', 'Normal port', true, 'The normal port.'));

  const trusted = Object.hasOwn(TRUSTED, site);
  if (trusted) rules.push(rule('allowlist', 'On the official list', true, `${site}: ${TRUSTED[site]}.`));
  else if (host.includes(BRAND)) {
    const trick = host.includes(`${BRAND}.example.`)
      ? `"${BRAND}.example" is only the start of the name. The site that really owns it is ${site}.`
      : `${site} only borrows our name. Our one real site is ${BRAND}.example.`;
    rules.push(rule('allowlist', 'On the official list', false, `Look-alike. ${trick}`));
  } else rules.push(rule('allowlist', 'On the official list', false, `${site} is not on the office's list of checked sites.`));

  const onward = [...url.searchParams].find(([k, v]) => REDIRECT_PARAMS.test(k) && /^(https?:)?\/\//i.test(v));
  rules.push(TRACKER_HOST.test(host) || TRACKER_PATH.test(url.pathname) || onward
    ? rule('redirect', 'Goes straight to the page', false, onward ? `It forwards you on to ${onward[1]}.` : 'It is a click tracker that forwards you somewhere you cannot see.')
    : rule('redirect', 'Goes straight to the page', true, 'No forwarding.'));

  const threat = flagged.map((d) => d.toLowerCase()).find((d) => host === d || host.endsWith(`.${d}`) || site === d);
  rules.push(threat
    ? rule('threat', 'Not on the threat list', false, `${threat} is in a known phishing campaign.`)
    : rule('threat', 'Not on the threat list', true, 'No campaign uses it.'));

  if (known) {
    const passed = known.spf === 'pass' && known.dkim === 'pass';
    rules.push(rule('sender', 'The email that sent it is real', passed,
      `It came in an email from ${known.from}: SPF ${known.spf ?? 'none'}, DKIM ${known.dkim ?? 'none'}.${passed ? '' : ' The sender is not who it says.'}`));
  }

  return verdict(input, host, rules, url.href);
}

/** An email address: the domain after the @ must be on the list. */
function checkSender(address, flagged) {
  const domain = address.split('@')[1].toLowerCase();
  const site = siteOf(domain);
  const rules = [];
  if (Object.hasOwn(TRUSTED, site)) rules.push(rule('allowlist', 'Sent from an official domain', true, `${site}: ${TRUSTED[site]}.`));
  else if (domain.includes(BRAND)) rules.push(rule('allowlist', 'Sent from an official domain', false, `Look-alike. ${domain} only borrows our name. Our real addresses end in @${BRAND}.example.`));
  else rules.push(rule('allowlist', 'Sent from an official domain', false, `${domain} is not on the office's list of checked senders.`));
  const threat = flagged.map((d) => d.toLowerCase()).find((d) => domain === d || domain.endsWith(`.${d}`));
  rules.push(rule('threat', 'Not on the threat list', !threat, threat ? `${threat} is in a known phishing campaign.` : 'No campaign uses it.'));
  return verdict(address, domain, rules);
}

function verdict(input, host, rules, href = input) {
  const failed = rules.filter((r) => !r.ok);
  return { input, href, host, official: failed.length === 0, rules, failed };
}
