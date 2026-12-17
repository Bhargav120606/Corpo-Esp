// Pure helpers for Mail and Campaigns. No React here, so they can be tested.

/** How each verdict looks. The word is always shown, so colour is never the only sign. */
export const VERDICTS = {
  safe: { label: 'Safe', tone: 'safe' },
  suspicious: { label: 'Suspicious', tone: 'suspicious' },
  phishing: { label: 'Phishing', tone: 'phishing' },
  impersonation: { label: 'Impersonation', tone: 'impersonation' },
};
export const riskChip = (verdict) => VERDICTS[verdict] ?? { label: 'Not scored', tone: 'unknown' };
export const isFlagged = (mail) => ['suspicious', 'phishing', 'impersonation'].includes(mail.verdict);

export const domainOf = (address) => /@([^\s@>]+)\s*>?\s*$/.exec(address ?? '')?.[1].toLowerCase() ?? '';

/** The host in a web address or in plain text such as "dundermifflin.example/login". Empty when there is none. */
export function hostOf(text) {
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^/@\s]*@)?((?:[a-z0-9-]+\.)+[a-z0-9-]+)(?::\d+)?(?:[/?#]|$)/i.exec((text ?? '').trim());
  return m ? m[1].toLowerCase() : '';
}

/**
 * Does the link go somewhere else than its text says?
 * Text such as "See the offer" names no site, so it cannot be a mismatch.
 */
export function linkMismatch(linkText, linkUrl) {
  const shown = hostOf(linkText);
  const real = hostOf(linkUrl);
  if (!shown || !real || shown === real) return false;
  return !real.endsWith(`.${shown}`); // a subdomain of the shown site is still that site
}

/** "meera.joshi@..." becomes "Meera Joshi". */
export const nameFromAddress = (address) => (address ?? '').split('@')[0]
  .split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/** One shape for the inspector. The API may nest headers and links or keep them flat. */
export function normaliseInspect(raw) {
  const h = raw.headers ?? {};
  const link = raw.link ?? {};
  const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);
  const campaign = raw.campaign_id ?? raw.linked_campaign_id ?? raw.campaign?.campaign_id ?? list(raw.campaign_ids ?? raw.linked_campaign_ids)[0];
  return {
    event_id: raw.event_id,
    risk: raw.risk,
    verdict: raw.verdict,
    explanation: raw.explanation || '',
    from: h.from_address ?? h.from ?? raw.from_address ?? '',
    display_name: h.display_name ?? raw.display_name ?? '',
    reply_to: h.reply_to ?? raw.reply_to ?? '',
    spf: h.spf ?? raw.spf ?? 'none',
    dkim: h.dkim ?? raw.dkim ?? 'none',
    link_text: raw.link_text ?? link.text ?? link.link_text ?? '',
    link_url: raw.link_url ?? link.url ?? link.link_url ?? link.real_url ?? '',
    signals: [...(raw.signals ?? [])].sort((a, b) => b.weight - a.weight),
    domain_info: raw.domain_info ?? null,
    campaign_id: campaign ?? null,
    case_ids: list(raw.case_ids ?? raw.linked_case_ids ?? raw.case_id),
  };
}

/** "link_mismatch" becomes "Link mismatch". */
export const signalName = (name) => {
  const text = name.replaceAll('_', ' ').replace(/\b(spf|dkim|url|it)\b/gi, (w) => w.toUpperCase());
  return text[0].toUpperCase() + text.slice(1);
};

const OPENING = {
  safe: 'This email looks safe.',
  suspicious: 'This email is a little odd. Read it with care.',
  phishing: 'This email looks like phishing. It tries to make staff give away a password.',
  impersonation: 'Someone may be pretending to be a colleague.',
};
/** The plain summary at the top of the inspector, when the API has none of its own. */
export function explain(inspect) {
  if (inspect.explanation) return inspect.explanation;
  // The text model's score is in the signal list. It does not help in a plain summary.
  const strongest = inspect.signals.filter((s) => !/classifier|probability/i.test(s.detail ?? '')).slice(0, 2).map((s) => s.detail?.replace(/[.\s]+$/, '')).filter(Boolean);
  return [OPENING[inspect.verdict] ?? 'This email has no score yet.', ...strongest.map((d) => `${d}.`)].join(' ');
}

const DAY = 86_400_000;
/** How old the sender's domain was when the email arrived. */
export function domainAge(info, timestamp) {
  if (!info?.registered_date) return '';
  const days = Math.floor((Date.parse(timestamp?.slice(0, 10)) - Date.parse(info.registered_date.slice(0, 10))) / DAY);
  if (!(days >= 0)) return '';
  if (days === 0) return 'Registered on the day of this email';
  if (days < 60) return `Registered ${days} day${days === 1 ? '' : 's'} before this email`;
  return days < 730 ? `Registered ${Math.round(days / 30)} months before this email` : `Registered ${Math.floor(days / 365)} years before this email`;
}

/** Event IDs that sit in Reported and in Quarantine. Both come from the campaigns. */
export function folderSets(campaigns) {
  const reported = new Set();
  const quarantined = new Set();
  const campaignOf = new Map();
  for (const c of campaigns) {
    for (const r of c.recipients) {
      campaignOf.set(r.event_id, c.campaign_id);
      if (r.reported) reported.add(r.event_id);
      if (c.quarantined) quarantined.add(r.event_id);
    }
  }
  return { reported, quarantined, campaignOf };
}

export function mailInFolder(mails, folder, sets) {
  return mails.filter((m) => {
    if (folder === 'quarantine') return sets.quarantined.has(m.event_id);
    if (folder === 'reported') return Boolean(m.reported) || sets.reported.has(m.event_id);
    return !sets.quarantined.has(m.event_id);
  });
}

export const activeThreats = (campaigns) => campaigns.filter((c) => !c.quarantined).length;
/** Everyone who got the email and did not report it. They need the warning. */
export const toWarn = (campaign) => campaign.recipients.filter((r) => !r.reported).map((r) => r.employee_id);
