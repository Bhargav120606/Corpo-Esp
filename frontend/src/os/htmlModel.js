// Pure HTML document generator for the ShieldOS HTML Viewer app.
import { formatMoment, headline, percent, sourceLabel } from '../format.js';

export const HTML_TABS = [
  { id: 'case-dossier.html', label: 'case-dossier.html', title: 'Case Dossier' },
  { id: 'mail-audit.html', label: 'mail-audit.html', title: 'Mail Audit' },
  { id: 'evidence-chain.html', label: 'evidence-chain.html', title: 'Evidence Chain' },
];

export function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Builds clean formatted HTML source for the active computer browser tab. */
export function buildHtmlDocument(tab, { c, mails = [], campaigns = [], chainValid = true } = {}) {
  if (!c) return '<!DOCTYPE html>\n<html lang="en">\n<body><p>No case selected.</p></body>\n</html>';

  if (tab === 'mail-audit.html') {
    const linkedCampaigns = campaigns.filter((x) => (x.linked_case_ids ?? []).includes(c.case_id));
    const suspectMails = mails.filter((m) => m.verdict !== 'safe').slice(0, 10);
    const campRows = linkedCampaigns.map((camp) => (
      `      <li><strong>${escapeHtml(camp.campaign_id)}</strong> (${escapeHtml(camp.kind)}): `
      + `sender <code>${escapeHtml(camp.sender_domain)}</code>, `
      + `${camp.stats?.sent ?? 0} sent, ${camp.stats?.clicked ?? 0} clicked, `
      + `status: <em>${camp.quarantined ? 'Quarantined' : 'Active Threat'}</em></li>`
    )).join('\n');
    const mailRows = suspectMails.map((m) => (
      `      <tr>\n`
      + `        <td><code>${escapeHtml(m.event_id)}</code></td>\n`
      + `        <td>${escapeHtml(m.verdict)}</td>\n`
      + `        <td>${escapeHtml(m.from_address)}</td>\n`
      + `        <td>${escapeHtml(m.subject)}</td>\n`
      + `      </tr>`
    )).join('\n');
    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      `  <title>${escapeHtml(c.case_id)} Mail Audit</title>`,
      '</head>',
      '<body>',
      `  <h1>Mail Audit: ${escapeHtml(headline(c))}</h1>`,
      '  <section>',
      '    <h2>Linked Email Campaigns</h2>',
      `    <ul>\n${campRows || '      <li>No linked email campaigns for this case.</li>'}\n    </ul>`,
      '  </section>',
      '  <section>',
      '    <h2>Flagged Inbox Messages</h2>',
      '    <table>',
      '      <thead><tr><th>Event</th><th>Verdict</th><th>From</th><th>Subject</th></tr></thead>',
      `      <tbody>\n${mailRows || '      <tr><td colspan="4">No flagged messages.</td></tr>'}\n      </tbody>`,
      '    </table>',
      '  </section>',
      '</body>',
      '</html>',
    ].join('\n');
  }

  if (tab === 'evidence-chain.html') {
    let prev = '0'.repeat(64);
    const rows = (c.evidence ?? []).map((e) => {
      const ok = e.prev_hash === prev;
      prev = e.sha256;
      return (
        `      <tr>\n`
        + `        <td><code>${escapeHtml(e.evidence_id)}</code></td>\n`
        + `        <td>${escapeHtml(sourceLabel(e.source))}</td>\n`
        + `        <td>${escapeHtml(e.summary)}</td>\n`
        + `        <td><code>${escapeHtml((e.sha256 ?? '').slice(0, 14))}...</code></td>\n`
        + `        <td>${ok ? 'VALID LINK' : 'BROKEN LINK'}</td>\n`
        + `      </tr>`
      );
    }).join('\n');
    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      `  <title>${escapeHtml(c.case_id)} Evidence Chain</title>`,
      '</head>',
      '<body>',
      `  <h1>SHA-256 Evidence Chain: ${escapeHtml(c.case_id)}</h1>`,
      `  <p>Chain Integrity: <strong>${chainValid ? 'VERIFIED' : 'BROKEN'}</strong> (${(c.evidence ?? []).length} artifacts)</p>`,
      '  <table>',
      '    <thead><tr><th>ID</th><th>Source</th><th>Summary</th><th>SHA-256</th><th>Status</th></tr></thead>',
      `    <tbody>\n${rows}\n    </tbody>`,
      '  </table>',
      '</body>',
      '</html>',
    ].join('\n');
  }

  const peopleList = (c.persons_of_interest ?? []).map((p) => (
    `      <li><strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.employee_id)}) - Confidence: ${escapeHtml(percent(p.confidence))}</li>`
  )).join('\n');
  const timelineList = (c.timeline ?? []).slice(0, 8).map((t) => (
    `      <li><time>${escapeHtml(formatMoment(t.timestamp))}</time> [${escapeHtml(sourceLabel(t.source))}] ${escapeHtml(t.description)}</li>`
  )).join('\n');

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    `  <title>${escapeHtml(c.case_id)} Dossier</title>`,
    '</head>',
    '<body>',
    `  <header data-severity="${escapeHtml(c.severity)}">`,
    `    <h1>${escapeHtml(headline(c))}</h1>`,
    `    <p>Case ID: <code>${escapeHtml(c.case_id)}</code> | Severity: <strong>${escapeHtml(c.severity)}</strong></p>`,
    '  </header>',
    '  <section>',
    '    <h2>Narrative Brief</h2>',
    `    <p>${escapeHtml(c.narrative || c.summary || c.title)}</p>`,
    '  </section>',
    '  <section>',
    '    <h2>Persons of Interest</h2>',
    `    <ul>\n${peopleList}\n    </ul>`,
    '  </section>',
    '  <section>',
    '    <h2>Key Timeline Events</h2>',
    `    <ol>\n${timelineList}\n    </ol>`,
    '  </section>',
    '</body>',
    '</html>',
  ].join('\n');
}
