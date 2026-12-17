import { useMemo, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import SeverityBadge from '../../components/SeverityBadge.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { copyText } from '../../copyText.js';
import { useData, useResource } from '../../DataContext.jsx';
import { formatMoment, headline, percent, sourceLabel } from '../../format.js';
import { useStory } from '../../story/StoryContext.jsx';
import { buildHtmlDocument, HTML_TABS } from '../htmlModel.js';
import { useOs } from '../OsContext.js';
import RiskChip from '../RiskChip.jsx';

export default function HtmlViewer({ params }) {
  const { currentCase, setCurrentCase } = useStory();
  const cases = useResource((api) => api.cases());
  const selectedId = params?.id || currentCase || cases.data?.[0]?.case_id || '';
  const [tab, setTab] = useState('case-dossier.html');
  const [viewMode, setViewMode] = useState('rendered'); // 'rendered' | 'source'

  function pickCase(id) {
    setCurrentCase(id);
  }

  return (
    <div className="html-app">
      <div className="html-toolbar">
        <div className="html-url-row">
          <span className="html-proto" aria-hidden="true">HTML</span>
          <div className="html-address" aria-label="Document address">
            <code>shield://local/{selectedId || 'cases'}/{tab}</code>
          </div>
          {cases.status === 'ready' && cases.data.length > 0 && (
            <label className="html-case-select">
              <span className="sr-only">Active case</span>
              <select
                value={selectedId}
                onChange={(e) => pickCase(e.target.value)}
                aria-label="Select case dossier"
              >
                {cases.data.map((c) => (
                  <option key={c.case_id} value={c.case_id}>{c.case_id}: {headline(c)}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="html-controls">
          <div className="html-tabs" role="tablist" aria-label="HTML documents">
            {HTML_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`html-tab ${tab === t.id ? 'is-active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="html-mode-toggle" role="group" aria-label="View mode">
            <button
              type="button"
              className={`button ${viewMode === 'rendered' ? 'button-main' : ''}`}
              aria-pressed={viewMode === 'rendered'}
              onClick={() => setViewMode('rendered')}
            >
              Rendered HTML
            </button>
            <button
              type="button"
              className={`button ${viewMode === 'source' ? 'button-main' : ''}`}
              aria-pressed={viewMode === 'source'}
              onClick={() => setViewMode('source')}
            >
              HTML Source
            </button>
          </div>
        </div>
      </div>

      {selectedId
        ? <BrowserBody key={selectedId} caseId={selectedId} tab={tab} viewMode={viewMode} />
        : <div className="app-pad"><Empty>No cases available yet. Run analysis first.</Empty></div>}
    </div>
  );
}

function BrowserBody({ caseId, tab, viewMode }) {
  const { campaigns } = useData();
  const { open } = useOs();
  const found = useResource(async (api) => {
    const [c, mails, chain] = await Promise.all([
      api.caseById(caseId),
      api.mail().catch(() => []),
      api.verify(caseId).catch(() => ({ chain_valid: true })),
    ]);
    return { c, mails, chain };
  }, [caseId]);

  const sourceCode = useMemo(() => {
    if (!found.data) return '';
    return buildHtmlDocument(tab, {
      c: found.data.c,
      mails: found.data.mails,
      campaigns: campaigns.data,
      chainValid: found.data.chain?.chain_valid ?? true,
    });
  }, [found.data, tab, campaigns.data]);

  return (
    <div className="html-viewport">
      <Resource from={found} what="HTML document">
        {({ c, mails, chain }) => (viewMode === 'source'
          ? <SourceView code={sourceCode} />
          : <RenderedPage c={c} mails={mails} campaigns={campaigns.data} chain={chain} tab={tab} open={open} />
        )}
      </Resource>
    </div>
  );
}

function SourceView({ code }) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');

  async function onCopy() {
    const ok = await copyText(code);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="html-source-wrap">
      <div className="html-source-bar">
        <span>Document source ({lines.length} lines)</span>
        <button type="button" className="button" onClick={onCopy}>
          {copied ? 'Copied HTML' : 'Copy HTML'}
        </button>
      </div>
      <pre className="html-source">
        <code>
          {lines.map((line, i) => (
            <span key={i} className="html-line">
              <span className="html-ln" aria-hidden="true">{String(i + 1).padStart(3, ' ')}</span>
              <span>{line}</span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

function RenderedPage({ c, mails, campaigns, chain, tab, open }) {
  const linkedCampaigns = campaigns.filter((x) => (x.linked_case_ids ?? []).includes(c.case_id));
  const suspectMails = mails.filter((m) => m.verdict !== 'safe').slice(0, 8);
  const firstMailId = suspectMails[0]?.event_id;
  const firstCampId = linkedCampaigns[0]?.campaign_id ?? campaigns[0]?.campaign_id;

  return (
    <article className="html-page">
      <div className="html-jump-bar" aria-label="ShieldOS shortcuts">
        <span>Jump inside ShieldOS:</span>
        <button type="button" className="button" onClick={() => open('mail', firstMailId ? { id: firstMailId } : undefined)}>Open Mail</button>
        <button type="button" className="button" onClick={() => open('campaigns', firstCampId ? { id: firstCampId } : undefined)}>Open Campaigns</button>
        <button type="button" className="button button-main" onClick={() => open('replay', { id: c.case_id })}>Watch Replay</button>
      </div>

      {tab === 'case-dossier.html' && (
        <div className="html-doc">
          <header className="html-doc-head">
            <div>
              <p className="html-kicker">{c.case_id} | HTML CASE DOSSIER</p>
              <h2>{headline(c)}</h2>
            </div>
            <SeverityBadge severity={c.severity} />
          </header>

          <section className="html-card">
            <h3>Executive Narrative</h3>
            <p>{c.narrative || c.summary || c.title}</p>
          </section>

          <section className="html-card">
            <h3>Persons of Interest</h3>
            <div className="html-poi-grid">
              {c.persons_of_interest.map((p) => (
                <div key={p.employee_id} className="html-poi">
                  <Avatar id={p.employee_id} size={48} />
                  <div>
                    <strong>{p.name}</strong> <span>({p.employee_id})</span>
                    <p>Confidence: <strong>{percent(p.confidence)}</strong></p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="html-card">
            <h3>Recent Timeline Highlights</h3>
            <ol className="html-timeline">
              {c.timeline.slice(0, 8).map((t) => (
                <li key={t.event_id}>
                  <time>{formatMoment(t.timestamp)}</time>
                  <span className="html-src-tag">{sourceLabel(t.source)}</span>
                  <span>{t.description}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {tab === 'mail-audit.html' && (
        <div className="html-doc">
          <header className="html-doc-head">
            <div>
              <p className="html-kicker">{c.case_id} | MAIL AUDIT REPORT</p>
              <h2>Email Campaigns &amp; Flagged Inbox</h2>
            </div>
            <button type="button" className="button button-main" onClick={() => open('campaigns', firstCampId ? { id: firstCampId } : undefined)}>
              Inspect Campaigns
            </button>
          </header>

          <section className="html-card">
            <h3>Linked Email Campaigns</h3>
            {linkedCampaigns.length ? (
              <ul className="html-camp-list">
                {linkedCampaigns.map((camp) => (
                  <li key={camp.campaign_id}>
                    <div>
                      <strong>{camp.campaign_id}</strong> ({camp.kind}) from <code>{camp.sender_domain}</code>
                      <p>{camp.stats.sent} sent, {camp.stats.clicked} clicked, status: <strong>{camp.quarantined ? 'Quarantined' : 'Active Threat'}</strong></p>
                    </div>
                    <button type="button" className="button" onClick={() => open('campaigns', { id: camp.campaign_id })}>
                      Open Campaign
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p>No email campaigns directly linked to {c.case_id}. Check global Campaigns for branch-wide threats.</p>}
          </section>

          <section className="html-card">
            <h3>Flagged Messages ({suspectMails.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Event</th><th>Verdict</th><th>From</th><th>Subject</th><th>Inspect</th></tr>
                </thead>
                <tbody>
                  {suspectMails.map((m) => (
                    <tr key={m.event_id}>
                      <td><code>{m.event_id}</code></td>
                      <td><RiskChip verdict={m.verdict} /></td>
                      <td><code>{m.from_address}</code></td>
                      <td>{m.subject}</td>
                      <td>
                        <button type="button" className="button" onClick={() => open('mail', { id: m.event_id, inspect: true })}>
                          Open in Mail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'evidence-chain.html' && (
        <div className="html-doc">
          <header className="html-doc-head">
            <div>
              <p className="html-kicker">{c.case_id} | SHA-256 EVIDENCE CHAIN</p>
              <h2>Cryptographic Chain Audit</h2>
            </div>
            <span className={`html-chain-badge ${chain?.chain_valid ? 'is-ok' : 'is-bad'}`}>
              <i aria-hidden="true">{chain?.chain_valid ? '✓' : '!'}</i>
              <span>{chain?.chain_valid ? 'CHAIN VALID' : 'CHAIN BROKEN'}</span>
            </span>
          </header>

          <section className="html-card">
            <div className="html-card-actions">
              <p>{c.evidence.length} sealed log artifacts linked by SHA-256 hash.</p>
              <div className="html-btn-group">
                <button type="button" className="button" onClick={() => open('locker', { id: c.case_id })}>Open Evidence Locker</button>
                <button type="button" className="button button-main" onClick={() => open('replay', { id: c.case_id })}>Watch Replay</button>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>ID</th><th>Source</th><th>Summary</th><th>SHA-256</th><th>Link</th></tr>
                </thead>
                <tbody>
                  {(() => {
                    let prev = '0'.repeat(64);
                    return c.evidence.map((e) => {
                      const ok = e.prev_hash === prev;
                      prev = e.sha256;
                      return (
                        <tr key={e.evidence_id}>
                          <td><code>{e.evidence_id}</code></td>
                          <td>{sourceLabel(e.source)}</td>
                          <td>{e.summary}</td>
                          <td><code>{e.sha256.slice(0, 14)}...</code></td>
                          <td><strong>{ok ? '✓ Valid' : '! Broken'}</strong></td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </article>
  );
}
