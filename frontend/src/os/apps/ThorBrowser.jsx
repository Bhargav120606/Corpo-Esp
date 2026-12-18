import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { useResource } from '../../DataContext.jsx';
import { CHARACTER_QUIRKS, EMPLOYEE_DIRECTORY, getEmployeeBadge } from '../../demo/suspects.js';
import { AppIcon } from '../AppIcon.jsx';
import db from '../../localDb.js';
import { looksLikeLink } from '../linkCheck.js';
import { useOs } from '../OsContext.js';
import ThorLinkPage from './ThorLinkPage.jsx';
import { analyzeLink } from './thor/analyze.js';
import { addLog, threatLevel, useShieldLog } from './thor/shieldLog.js';
import { Interstitial, RiskMeter, ShieldBadge } from './thor/ShieldUi.jsx';
import HeaderLab from './thor/HeaderLab.jsx';
import PasswordLab from './thor/PasswordLab.jsx';
import PhishQuiz from './thor/PhishQuiz.jsx';
import SecurityLog from './thor/SecurityLog.jsx';
import QrScanner from './thor/QrScanner.jsx';
import WebResults from './thor/WebResults.jsx';
import '../../styles/thor.css';

const DIRECTORY = [
  {
    id: 'dm-official',
    title: 'Dunder Mifflin Inc. - Official Paper Company & Careers',
    url: 'https://dundermifflin.example',
    domain: 'dundermifflin.example',
    official: true,
    keywords: ['dunder mifflin', 'official', 'paper', 'scranton', 'hr', 'helpdesk', 'dundermifflin.example'],
    snippet: 'Official corporate website of Dunder Mifflin Inc. (Scranton). Official email domain: @dundermifflin.example. All real internships and IT notices come ONLY from @dundermifflin.example.',
    details: [
      'Verified Owner: Dunder Mifflin Inc. (Scranton, PA)',
      'Official Domain: dundermifflin.example (Registered 2020-01-10)',
      'Official HR: hr@dundermifflin.example | Official IT: it-support@dundermifflin.example',
    ],
  },
  {
    id: 'dm-talent-fake',
    title: 'Dunder Mifflin Talent Group - "Your internship, you are hired"',
    url: 'https://dundermifflin-careers.example/onboard',
    domain: 'dundermifflin-careers.example',
    official: false,
    fakeCompany: true,
    keywords: ['internship', 'hired', 'you are hired', 'talent', 'dunder mifflin talent group', 'dundermifflin-careers.example', 'careers', 'offer'],
    snippet: 'FAKE OFFICE / NOT OUR OFFICIAL WEBSITE. "Dunder Mifflin Talent Group" and dundermifflin-careers.example are NOT affiliated with Dunder Mifflin Inc. Used in fake "Your internship, you are hired" credential & bank-detail scams.',
    details: [
      'WARNING: This is a FAKE company / fake office impersonating Dunder Mifflin.',
      'Not our official website: Dunder Mifflin never uses dundermifflin-careers.example or "Talent Group".',
      'Red flags: Look-alike domain, asks for bank/ID details urgently, fails SPF/DKIM.',
    ],
  },
  {
    id: 'dm-helpdesk-fake',
    title: 'Dunder Mifflin IT Helpdesk Portal (Look-alike)',
    url: 'https://dundermifflin-helpdesk.example/login',
    domain: 'dundermifflin-helpdesk.example',
    official: false,
    fakeCompany: true,
    keywords: ['helpdesk', 'password expires', 'it support', 'dundermifflin-helpdesk.example', 'verify now'],
    snippet: 'FAKE HELPDESK / NOT OUR OFFICIAL WEBSITE. Look-alike domain registered 3 days before the lost Scranton bid. Real IT never hosts logins on dundermifflin-helpdesk.example.',
    details: [
      'WARNING: Not our official IT portal. Look-alike domain impersonating Dunder Mifflin IT.',
      'Domain: dundermifflin-helpdesk.example (Registered 2026-12-01)',
      'SPF & DKIM: FAIL. Linked to phishing campaign targeting 8 employees.',
    ],
  },
  {
    id: 'dm-corp-fake',
    title: 'Dunder Mifflin Corp Executive Mail (Look-alike)',
    url: 'https://dundermifflin-corp.example',
    domain: 'dundermifflin-corp.example',
    official: false,
    fakeCompany: true,
    keywords: ['corp', 'michael scott', 'dundermifflin-corp.example', 'scranton bid', 'ceo fraud'],
    snippet: 'FAKE OFFICE / NOT OUR OFFICIAL WEBSITE. Spoofed executive domain used for CEO fraud asking Finance for the confidential Scranton bid file.',
    details: [
      'WARNING: Not our official domain. Impersonates Michael Scott.',
      'Domain: dundermifflin-corp.example (Registered 2026-12-01)',
      'SPF & DKIM: FAIL.',
    ],
  },
  {
    id: 'paperplex',
    title: 'PaperPlex Corp - Competitor',
    url: 'https://paperplex.example',
    domain: 'paperplex.example',
    official: false,
    fakeCompany: false,
    keywords: ['paperplex', 'rival', 'competitor', 'paperplex.example', 'operation paper cut'],
    snippet: 'Rival regional paper supplier that undercut Dunder Mifflin on the Scranton City Schools bid by 1 rupee per ream.',
    details: [
      'Status: External Competitor (Not Dunder Mifflin)',
      'Domain: paperplex.example',
    ],
  },
  {
    id: 'staplerco',
    title: 'StaplerCo - Official Office Supplies Vendor',
    url: 'https://staplerco.example',
    domain: 'staplerco.example',
    official: true,
    keywords: ['staplerco', 'stapler', 'vendor', 'newsletter', 'staplerco.example'],
    snippet: 'Legitimate third-party office supply vendor. Newsletters pass SPF and DKIM.',
    details: [
      'Status: Verified Third-Party Vendor',
      'Domain: staplerco.example (SPF/DKIM Pass)',
    ],
  },
];

const QUICK_SEARCHES = [
  'Dunder Mifflin Talent Group',
  'Your internship, you are hired',
  'dundermifflin-helpdesk.example',
  'Dunder Mifflin',
];

function searchDirectory(query, campaigns) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const extra = (campaigns || [])
    .filter((c) => c.sender_domain && !DIRECTORY.some((d) => d.domain === c.sender_domain))
    .map((c) => ({
      id: `camp-${c.campaign_id}`,
      title: `${c.sender_domain} (${c.kind})`,
      url: `https://${c.sender_domain}`,
      domain: c.sender_domain,
      official: false,
      fakeCompany: true,
      keywords: [c.sender_domain, c.sender, c.subject || '', c.campaign_id].map((x) => x.toLowerCase()),
      snippet: `FAKE / UNVERIFIED DOMAIN flagged in ${c.campaign_id}: ${c.domain_info?.note_public || 'Not an official Dunder Mifflin website.'}`,
      details: [
        'WARNING: Not our official website.',
        `Sender: ${c.sender}`,
        c.domain_info?.registered_date ? `Registered: ${c.domain_info.registered_date}` : 'Unverified registration',
      ],
    }));

  const all = [...DIRECTORY, ...extra];
  const terms = q.split(/\s+/).filter(Boolean);

  const scored = all
    .map((entry) => {
      const hay = `${entry.title} ${entry.domain} ${entry.snippet} ${entry.keywords.join(' ')}`.toLowerCase();
      let hits = 0;
      if (hay.includes(q)) hits += 5;
      for (const t of terms) {
        if (hay.includes(t)) hits += 1;
      }
      return { entry, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length > 0) return scored.map((x) => x.entry);

  return [
    {
      id: 'unknown-warning',
      title: `"${query.trim()}" - Unverified / Not Official Dunder Mifflin`,
      url: `thor://search?q=${encodeURIComponent(query.trim())}`,
      domain: 'unverified.example',
      official: false,
      fakeCompany: true,
      snippet: `WARNING: "${query.trim()}" is NOT listed as an official Dunder Mifflin company, office, or website. Official Dunder Mifflin services exist ONLY at dundermifflin.example.`,
      details: [
        'Not our official website or office.',
        'If an email uses this name to offer an internship or ask for passwords/bank info, treat it as a fake company / phishing attempt.',
        'Report suspicious messages in the Mail app.',
      ],
    },
  ];
}

export default function ThorBrowser({ params }) {
  const campaigns = useResource((api) => api.campaigns());
  const os = useOs();
  const [tab, setTab] = useState('search'); // 'search' | 'link' | 'guide' | 'spam' | 'checker' | 'portal'
  const [input, setInput] = useState(params?.query || '');
  const inputRef = useRef(null);
  const [query, setQuery] = useState(params?.query || '');
  const [selected, setSelected] = useState(null);
  const [checkInput, setCheckInput] = useState('talent@dundermifflin-careers.example');
  const [portalQuery, setPortalQuery] = useState('');
  const [portalDept, setPortalDept] = useState('All');
  const [selectedEmp, setSelectedEmp] = useState(null);

  useEffect(() => {
    if (params?.query) {
      setTab('search');
      setInput(params.query);
      setQuery(params.query);
      setSelected(null);
    }
  }, [params?.query]);

  const results = useMemo(
    () => searchDirectory(query, campaigns?.data),
    [query, campaigns?.data],
  );
  // The office's own listings. The catch-all warning card is replaced by a note above the web results.
  const localResults = useMemo(() => results.filter((r) => r.id !== 'unknown-warning'), [results]);
  // The domains of the phishing campaigns: links to them are forbidden.
  const flagged = useMemo(() => (campaigns?.data ?? []).map((c) => c.sender_domain).filter(Boolean), [campaigns?.data]);
  const analyze = (text) => {
    const clean = text.trim();
    const known = db.get('links', clean) ?? db.get('links', clean.replace(/\/$/, ''));
    return analyzeLink(clean, { known, flagged });
  };
  const check = (text) => analyze(text)?.base ?? null;
  const checkAnalysis = useMemo(() => analyze(checkInput), [checkInput, flagged]);
  const checkResult = checkAnalysis?.base ?? null;
  const liveAnalysis = useMemo(() => (looksLikeLink(input) ? analyze(input) : null), [input, flagged]);
  const shieldLog = useShieldLog();
  const threat = threatLevel(shieldLog);
  const [analysis, setAnalysis] = useState(null);
  const [proceeded, setProceeded] = useState(false);
  const [link, setLink] = useState(null); // the pasted link on show
  const [history, setHistory] = useState(() => db.all('thorHistory'));
  useEffect(() => db.onChange('thorHistory', () => setHistory(db.all('thorHistory'))), []);
  const recent = Object.entries(history).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, 5);
  const portalEmployees = useMemo(() => {
    const q = portalQuery.trim().toLowerCase();
    return Object.keys(EMPLOYEE_DIRECTORY)
      .map((id) => getEmployeeBadge(id))
      .filter((emp) => (portalDept === 'All' ? true : emp.department === portalDept))
      .filter((emp) => {
        if (!q) return true;
        return `${emp.employee_id} ${emp.name} ${emp.role} ${emp.department} ${emp.device_id} ${emp.email}`
          .toLowerCase()
          .includes(q);
      });
  }, [portalQuery, portalDept]);

  // A pasted link goes through the link protocol. Anything else is a search.
  const openLink = (text) => {
    const a = analyze(text);
    if (!a) return;
    const result = a.base;
    setInput(result.input);
    setAnalysis(a);
    setProceeded(false);
    addLog({ type: 'link', target: result.input, level: a.level, score: a.score, action: result.official ? 'allowed' : 'blocked', notes: a.signals[0]?.text });
    setLink(result);
    setTab('link');
    setSelected(null);
    db.set('thorHistory', result.input, { official: result.official, at: new Date().toISOString() });
  };

  const runSearch = (text) => {
    const clean = (text ?? input).trim();
    if (looksLikeLink(clean)) { openLink(clean); return; }
    setTab('search');
    setInput(clean);
    setQuery(clean);
    setSelected(null);
  };

  const clearSearch = () => { setInput(''); setQuery(''); setSelected(null); inputRef.current?.focus(); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#ffffff', color: '#1e293b', fontFamily: 'system-ui, sans-serif' }}>
      {/* Browser toolbar */}
      <form
        onSubmit={(e) => { e.preventDefault(); runSearch(input); }}
        style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '10px 14px', background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}
      >
        <button
          type="button"
          className="button"
          onClick={() => { setTab('search'); setInput(''); setQuery(''); setSelected(null); }}
          title="Thor Home"
        >
          Home
        </button>
        {selected && tab === 'search' && (
          <button type="button" className="button" onClick={() => setSelected(null)}>
            &lt; Results
          </button>
        )}
        <div style={{ position: 'relative', flex: 1, display: 'flex' }}>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && input) { e.preventDefault(); clearSearch(); } }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (looksLikeLink(pasted)) { e.preventDefault(); openLink(pasted); }
            }}
            placeholder="Paste a link to check it, or search Thor..."
            aria-label="Thor Browser address or search"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 72px 8px 12px',
              borderRadius: 0,
              border: '2px solid #cbd5e1',
              outline: 'none',
              fontSize: 14,
              background: '#fff',
              color: '#0f172a',
            }}
          />
          {input && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              title="Clear"
              style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', padding: '3px 10px', border: '1px solid #94a3b8', background: '#e2e8f0', color: '#1e293b', fontSize: 12, lineHeight: 1.3, fontWeight: 700, cursor: 'pointer' }}
            >
              Clear
            </button>
          )}
        </div>
        <ShieldBadge analysis={liveAnalysis} />
        <button type="submit" className="button button-main">{looksLikeLink(input) ? 'Go' : 'Search'}</button>
      </form>

      {/* Bookmarks bar */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 14px', background: '#e2e8f0', borderBottom: '1px solid #cbd5e1', fontSize: 13 }}>
        {[
          { id: 'search', label: 'Thor Search' },
          { id: 'portal', label: 'Staff & Hiring Portal' },
          { id: 'guide', label: 'Guide Book' },
          { id: 'spam', label: 'How Spam & Phishing Work' },
          { id: 'checker', label: 'URL & Sender Checker' },
          { id: 'qr', label: 'QR Checker' },
          { id: 'headers', label: 'Header Inspector' },
          { id: 'password', label: 'Password Lab' },
          { id: 'quiz', label: 'Phish Quiz' },
          { id: 'log', label: 'Security Log' },
        ].map((b) => (
          <button
            key={b.id}
            type="button"
            className={`button ${tab === b.id ? 'button-main' : ''}`}
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={() => { setTab(b.id); setSelected(null); }}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Browser viewport */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        {tab === 'search' && !query && !selected && (
          <div style={{ maxWidth: 640, margin: '32px auto 0', textAlign: 'center' }}>
            <h2 style={{ fontSize: 42, margin: '0 0 24px', letterSpacing: '-0.5px' }}>
              <span style={{ color: '#2563eb' }}>T</span>
              <span style={{ color: '#dc2626' }}>h</span>
              <span style={{ color: '#ca8a04' }}>o</span>
              <span style={{ color: '#16a34a' }}>r</span>
              <span style={{ color: '#64748b', fontSize: 20, marginLeft: 8, fontWeight: 500 }}>Browser</span>
            </h2>
            <div style={{ textAlign: 'left' }}>
              <button
                type="button"
                className="shield-card"
                onClick={() => setTab('log')}
                style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 18, cursor: 'pointer', textAlign: 'left' }}
              >
                <span><strong style={{ display: 'block', fontSize: 13 }}>Thor Shield is on</strong><span style={{ fontSize: 12, color: '#475569' }}>{threat.checked} checked · {threat.blocked} blocked · {threat.proceeded} proceeded anyway</span></span>
                <span className="shield-badge" style={{ background: threat.color }}>THREAT LEVEL · {threat.label}</span>
              </button>
              <p style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', margin: '0 0 10px' }}>
                Thor Mini Apps
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                {[
                  { title: 'Staff & Hiring', sub: 'ID cards & directory', icon: 'office', action: () => { setTab('portal'); setSelectedEmp(null); } },
                  { title: 'Guide Book', sub: 'Investigation steps', icon: 'guide', action: () => setTab('guide') },
                  { title: 'How Spam Works', sub: 'Spoofing & red flags', icon: 'spam', action: () => setTab('spam') },
                  { title: 'URL Checker', sub: 'Test any sender/link', icon: 'security', action: () => setTab('checker') },
                  { title: 'QR Checker', sub: 'Scan with camera', icon: 'security', action: () => setTab('qr') },
                  { title: 'Header Inspector', sub: 'SPF, DKIM & attachments', icon: 'mail', action: () => setTab('headers') },
                  { title: 'Password Lab', sub: 'Strength & breach check', icon: 'security', action: () => setTab('password') },
                  { title: 'Phish Quiz', sub: 'Spot the fake', icon: 'spam', action: () => setTab('quiz') },
                  { title: 'Security Log', sub: 'Blocked & flagged', icon: 'campaigns', action: () => setTab('log') },
                  { title: 'Mail Inbox', sub: 'Inspect suspicious mail', icon: 'mail', action: () => os?.open?.('mail') },
                  { title: 'Campaigns', sub: 'Quarantine & stats', icon: 'campaigns', action: () => os?.open?.('campaigns') },
                ].map((app) => (
                  <button
                    key={app.title}
                    type="button"
                    onClick={app.action}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '10px 12px',
                      borderRadius: 0,
                      border: '2px solid #181825',
                      boxShadow: '3px 3px 0 #181825',
                      background: '#faf5e6',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <AppIcon id={app.icon} size={36} />
                    <span>
                      <strong style={{ display: 'block', fontSize: 13, color: '#181825' }}>{app.title}</strong>
                      <span style={{ fontSize: 12, color: '#475569' }}>{app.sub}</span>
                    </span>
                  </button>
                ))}
              </div>
              {recent.length > 0 && (
                <div className="thor-history">
                  <p style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', margin: '0 0 10px' }}>
                    Links you checked
                  </p>
                  <ul>
                    {recent.map(([url, h]) => (
                      <li key={url}>
                        <button type="button" onClick={() => openLink(url)}>
                          <span className={`thor-tag ${h.official ? '' : 'bad'}`}>{h.official ? 'OFFICIAL' : 'FORBIDDEN'}</span>
                          {url}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'link' && analysis && !link?.official && !proceeded && (
          <Interstitial
            analysis={analysis}
            onBack={() => { setTab('search'); setInput(''); setQuery(''); setLink(null); setAnalysis(null); }}
            onReport={() => os?.open?.('mail')}
            onProceed={() => {
              setProceeded(true);
              addLog({ type: 'link', target: link.input, level: analysis.level, score: analysis.score, action: 'proceeded anyway' });
            }}
          />
        )}

        {tab === 'link' && (!analysis || link?.official || proceeded) && (
          <div style={{ display: 'grid', gap: 14, maxWidth: 760, margin: '0 auto' }}>
            <RiskMeter analysis={analysis} />
            <ThorLinkPage
              result={link}
              onHome={() => { setTab('search'); setInput(''); setQuery(''); setLink(null); setAnalysis(null); }}
              onReport={() => os?.open?.('mail')}
            />
          </div>
        )}

        {tab === 'search' && query && !selected && (
          <div style={{ maxWidth: 740, margin: '0 auto' }}>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>
              {localResults.length > 0 ? <>Showing {localResults.length} office result(s) for <strong>{query}</strong></> : <>Results for <strong>{query}</strong></>}
            </p>
            {localResults.length === 0 && (
              <p style={{ fontSize: 12.5, color: '#475569', margin: '0 0 12px' }}>
                Not an office listing. Only addresses ending in <strong>dundermifflin.example</strong> are official Dunder Mifflin sites.
              </p>
            )}
            <div style={{ display: 'grid', gap: 14 }}>
              {localResults.map((item) => (
                <article
                  key={item.id}
                  style={{
                    padding: 14,
                    borderRadius: 8,
                    border: item.fakeCompany ? '2px solid #dc2626' : '1px solid #cbd5e1',
                    background: item.fakeCompany ? '#fef2f2' : '#ffffff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: '#475569' }}>{item.url}</span>
                    {item.official && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#dcfce7', color: '#166534' }}>
                        OFFICIAL VERIFIED
                      </span>
                    )}
                    {item.fakeCompany && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#fee2e2', color: '#991b1b' }}>
                        FAKE COMPANY / NOT OFFICIAL
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: '2px 0 6px', fontSize: 17 }}>
                    <button
                      type="button"
                      className="link-button"
                      style={{ color: item.fakeCompany ? '#b91c1c' : '#1d4ed8', fontWeight: 600, textAlign: 'left' }}
                      onClick={() => setSelected(item)}
                    >
                      {item.title}
                    </button>
                  </h3>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: '#334155' }}>
                    {item.snippet}
                  </p>
                </article>
              ))}
            </div>
            <WebResults query={query} flagged={flagged} onReport={() => os?.open?.('mail')} />
          </div>
        )}

        {tab === 'search' && selected && (
          <div style={{ maxWidth: 700, margin: '0 auto', padding: 18, borderRadius: 8, border: selected.fakeCompany ? '2px solid #dc2626' : '1px solid #cbd5e1', background: selected.fakeCompany ? '#fef2f2' : '#f8fafc' }}>
            <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 6px' }}>{selected.url}</p>
            <h2 style={{ margin: '0 0 10px', color: selected.fakeCompany ? '#991b1b' : '#0f172a' }}>{selected.title}</h2>
            <p style={{ fontSize: 15, lineHeight: 1.5 }}>{selected.snippet}</p>
            <ul style={{ margin: '12px 0', paddingLeft: 20, display: 'grid', gap: 6 }}>
              {selected.details.map((d) => <li key={d}>{d}</li>)}
            </ul>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="button" onClick={() => setSelected(null)}>Back to search results</button>
              {selected.fakeCompany && (
                <button type="button" className="button button-main" onClick={() => os.open('mail')}>
                  Open Mail to Report
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'guide' && (
          <div style={{ maxWidth: 760, margin: '0 auto', display: 'grid', gap: 14 }}>
            <h2 style={{ margin: 0 }}>Investigator Guide Book</h2>
            <p style={{ margin: 0, color: '#475569' }}>
              Follow this field manual to solve corporate espionage & phishing incidents in Branch Shield Forensics:
            </p>
            {[
              ['1. Check the Mail Inbox', 'Open the Mail app in ShieldOS. Look for urgent password prompts, CEO requests, or fake internship offers ("Your internship, you are hired").'],
              ['2. Check Links in Thor Browser', 'In Mail, press Copy link: it copies the real address behind the words. Paste it in the Thor address bar. Thor runs the office link protocol (https only, no name before an @, no bare numbers, no look-alike letters, on the official list, no forwarding, not on the threat list, a real sender) and says OFFICIAL or FORBIDDEN.'],
              ['3. Quarantine & Warn (Containment)', 'In Campaigns or Case Files, quarantine confirmed phishing campaigns and warn affected employees. Remember: employees who clicked are victims to support, not culprits.'],
              ['4. Verify the SHA-256 Evidence Chain', 'Open the Case Dossier / Evidence Locker and run Verify Chain to prove no raw CSV logs were tampered with.'],
              ['5. Interview & Make the Final Call', 'Question suspects at the office door, check for account takeover (failed foreign logins before exfiltration), and submit Accuse, Clear, or Need More Evidence.'],
            ].map(([head, body]) => (
              <div key={head} style={{ padding: 14, borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{head}</h3>
                <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.5 }}>{body}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'spam' && (
          <div style={{ maxWidth: 780, margin: '0 auto', display: 'grid', gap: 14 }}>
            <h2 style={{ margin: 0 }}>How Spam, Phishing & Impersonation Work</h2>
            <p style={{ margin: 0, color: '#475569' }}>
              Attackers rarely break passwords by brute force first. They trick people with look-alike identities and urgency:
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
              {[
                ['1. Look-Alike Domains (Typosquatting)', 'Real: dundermifflin.example. Fake: dundermifflin-helpdesk.example or dundermifflin-careers.example. Adding "-helpdesk", "-corp", or "-careers" makes a brand-new external domain look internal.'],
                ['2. Display Name Spoofing', 'Anyone can set their display name to "Michael Scott" or "Dunder Mifflin Talent Group". Always check the actual email address after the @ sign.'],
                ['3. Link Text vs. Real URL Mismatch', 'A button can display "dundermifflin.example" while the real hyperlink points to a phishing site. Hover or inspect before clicking.'],
                ['4. SPF & DKIM Authentication Failures', 'SPF checks if the sending server is allowed for that domain; DKIM checks the cryptographic signature. Failed SPF/DKIM is a major red flag.'],
                ['5. Artificial Urgency & Lures', '"Your password expires today", "Your internship, you are hired! Send bank details in 24h", or "Urgent bid file" push victims to act before verifying.'],
                ['6. Legitimate Noise (Decoys)', 'Real IT maintenance notices and vendor newsletters (like StaplerCo) may still use urgency words ("Limited time offer"), but they come from real domains and PASS SPF & DKIM.'],
              ].map(([head, body]) => (
                <div key={head} style={{ padding: 14, borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15, color: '#0f172a' }}>{head}</h3>
                  <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.5 }}>{body}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'checker' && (
          <div style={{ maxWidth: 680, margin: '0 auto', display: 'grid', gap: 14 }}>
            <h2 style={{ margin: 0 }}>URL &amp; Sender Verification Tool</h2>
            <p style={{ margin: 0, color: '#475569' }}>
              Paste any email address or link. Thor runs the office link protocol on it and says if it is official or forbidden:
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                value={checkInput}
                onChange={(e) => setCheckInput(e.target.value)}
                placeholder="e.g. talent@dundermifflin-careers.example"
                style={{ flex: 1, padding: '8px 12px', borderRadius: 6, border: '1px solid #94a3b8', fontSize: 14 }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                'talent@dundermifflin-careers.example',
                'it-support@dundermifflin-helpdesk.example',
                'michael.scott@dundermifflin-corp.example',
                'hr@dundermifflin.example',
                'news@staplerco.example',
                'https://portal.dundermifflin-helpdesk.example/verify',
                'https://dundermifflin.example@evil.example/login',
                'http://portal.dundermifflin.example/maintenance',
              ].map((sample) => (
                <button key={sample} type="button" className="button" style={{ fontSize: 12 }} onClick={() => setCheckInput(sample)}>
                  {sample}
                </button>
              ))}
            </div>
            <RiskMeter analysis={checkAnalysis} />
            {checkResult && <ThorLinkPage result={checkResult} onHome={() => setCheckInput('')} onReport={() => os?.open?.('mail')} />}
          </div>
        )}

        {tab === 'qr' && <QrScanner flagged={flagged} onReport={() => os?.open?.('mail')} />}
        {tab === 'headers' && <HeaderLab />}
        {tab === 'password' && <PasswordLab />}
        {tab === 'quiz' && <PhishQuiz />}
        {tab === 'log' && <SecurityLog />}

        {tab === 'portal' && (
          <div style={{ maxWidth: 860, margin: '0 auto', display: 'grid', gap: 14 }}>
            <div style={{ padding: 14, border: '2px solid #181825', boxShadow: '3px 3px 0 #181825', background: '#dcfce7' }}>
              <strong style={{ display: 'block', color: '#166534', marginBottom: 4 }}>
                Dunder Mifflin Official Staff &amp; Hiring Portal (dundermifflin.example)
              </strong>
              <p style={{ margin: 0, fontSize: 13.5, color: '#14532d' }}>
                Official HR: Toby Flenderson (E021, hr@dundermifflin.example). All legitimate hiring and internships happen ONLY here. Any external &quot;Dunder Mifflin Talent Group&quot; email is fake.
              </p>
            </div>

            {selectedEmp ? (
              <div style={{ padding: 18, border: '2px solid #181825', boxShadow: '4px 4px 0 #181825', background: '#faf5e6', display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <h2 style={{ margin: 0 }}>Official Employee ID Card: {selectedEmp.employee_id}</h2>
                  <button type="button" className="button" onClick={() => setSelectedEmp(null)}>
                    &lt; Back to Directory
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <Avatar id={selectedEmp.employee_id} mood="calm" size={96} detailed />
                  <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', fontSize: 14 }}>
                    <dt style={{ fontWeight: 700 }}>Name</dt><dd style={{ margin: 0 }}>{selectedEmp.name}</dd>
                    <dt style={{ fontWeight: 700 }}>Employee ID</dt><dd style={{ margin: 0 }}>{selectedEmp.employee_id}</dd>
                    <dt style={{ fontWeight: 700 }}>Department</dt><dd style={{ margin: 0 }}>{selectedEmp.department}</dd>
                    <dt style={{ fontWeight: 700 }}>Role</dt><dd style={{ margin: 0 }}>{selectedEmp.role}</dd>
                    <dt style={{ fontWeight: 700 }}>Work Email</dt><dd style={{ margin: 0 }}>{selectedEmp.email}</dd>
                    <dt style={{ fontWeight: 700 }}>Device ID</dt><dd style={{ margin: 0 }}>{selectedEmp.device_id}</dd>
                    <dt style={{ fontWeight: 700 }}>Personal Email</dt><dd style={{ margin: 0 }}>{selectedEmp.personal_email}</dd>
                    <dt style={{ fontWeight: 700 }}>Status</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: selectedEmp.resigned ? '#b91c1c' : '#166534' }}>
                      {selectedEmp.resigned ? `Resigned (${selectedEmp.resignation_date})` : 'Active'}
                    </dd>
                  </dl>
                </div>
                {CHARACTER_QUIRKS[selectedEmp.employee_id]?.bio && (
                  <p style={{ margin: 0, padding: 10, background: '#fff', border: '1px solid #cbd5e1', fontSize: 13.5 }}>
                    <strong>HR Note:</strong> {CHARACTER_QUIRKS[selectedEmp.employee_id].bio}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={portalQuery}
                    onChange={(e) => setPortalQuery(e.target.value)}
                    placeholder="Filter by name, ID (E007), role, or device (D007)..."
                    style={{ flex: 1, minWidth: 220, padding: '7px 10px', border: '2px solid #cbd5e1', outline: 'none', fontSize: 14 }}
                  />
                  {['All', 'Sales', 'Finance', 'IT', 'HR', 'Operations'].map((dept) => (
                    <button
                      key={dept}
                      type="button"
                      className={`button ${portalDept === dept ? 'button-main' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => setPortalDept(dept)}
                    >
                      {dept}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                  {portalEmployees.map((emp) => (
                    <button
                      key={emp.employee_id}
                      type="button"
                      onClick={() => setSelectedEmp(emp)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        border: '2px solid #181825',
                        boxShadow: '2px 2px 0 #181825',
                        background: '#faf5e6',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <Avatar id={emp.employee_id} mood="calm" size={44} />
                      <span style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block', fontSize: 13, color: '#181825' }}>{emp.name}</strong>
                        <span style={{ display: 'block', fontSize: 12, color: '#475569' }}>{emp.employee_id} · {emp.department}</span>
                        <span style={{ display: 'block', fontSize: 11, color: emp.resigned ? '#b91c1c' : '#166534', fontWeight: 700 }}>
                          {emp.role} {emp.resigned ? '(Resigned)' : ''}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
