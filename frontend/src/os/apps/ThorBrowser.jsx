import { useEffect, useMemo, useState } from 'react';
import { useResource } from '../../DataContext.jsx';
import { useOs } from '../OsContext.js';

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

  // Unknown query fallback: clearly warn it is not an official Dunder Mifflin website/company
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
  const [input, setInput] = useState(params?.query || '');
  const [query, setQuery] = useState(params?.query || '');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (params?.query) {
      setInput(params.query);
      setQuery(params.query);
      setSelected(null);
    }
  }, [params?.query]);

  const results = useMemo(
    () => searchDirectory(query, campaigns?.data),
    [query, campaigns?.data],
  );

  const runSearch = (text) => {
    const clean = (text ?? input).trim();
    setInput(clean);
    setQuery(clean);
    setSelected(null);
  };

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
          onClick={() => { setInput(''); setQuery(''); setSelected(null); }}
          title="Thor Home"
        >
          Home
        </button>
        {selected && (
          <button type="button" className="button" onClick={() => setSelected(null)}>
            &lt; Results
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search Thor (like Google) or enter a company / domain..."
          aria-label="Thor Browser search"
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 999,
            border: '1px solid #94a3b8',
            fontSize: 14,
            background: '#fff',
            color: '#0f172a',
          }}
        />
        <button type="submit" className="button button-main">Search</button>
      </form>

      {/* Browser viewport */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        {!query && !selected && (
          <div style={{ maxWidth: 620, margin: '40px auto 0', textAlign: 'center' }}>
            <h2 style={{ fontSize: 42, margin: '0 0 8px', letterSpacing: '-0.5px' }}>
              <span style={{ color: '#2563eb' }}>T</span>
              <span style={{ color: '#dc2626' }}>h</span>
              <span style={{ color: '#ca8a04' }}>o</span>
              <span style={{ color: '#16a34a' }}>r</span>
              <span style={{ color: '#334155', fontSize: 20, marginLeft: 8, fontWeight: 500 }}>Browser</span>
            </h2>
            <p style={{ color: '#475569', marginBottom: 20 }}>
              Verify companies, domains, and suspicious internship or helpdesk emails.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {QUICK_SEARCHES.map((q) => (
                <button key={q} type="button" className="button" onClick={() => runSearch(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {query && !selected && (
          <div style={{ maxWidth: 740, margin: '0 auto' }}>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>
              Showing {results.length} result(s) for <strong>{query}</strong>
            </p>
            <div style={{ display: 'grid', gap: 14 }}>
              {results.map((item) => (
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
          </div>
        )}

        {selected && (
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
      </div>
    </div>
  );
}
