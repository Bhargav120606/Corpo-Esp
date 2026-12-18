import { useEffect, useRef, useState } from 'react';
import { ADVICE, LEVELS, analyzeLink } from './analyze.js';
import { addLog } from './shieldLog.js';
import { RiskMeter } from './ShieldUi.jsx';

/**
 * Real web results for a search. Every result is scored by Thor Shield before it can be opened.
 * safe -> opens in a new browser tab; suspicious -> asks first; dangerous -> blocked.
 */
export default function WebResults({ query, flagged, onReport }) {
  const [state, setState] = useState({ status: 'loading', results: [], error: '' });
  const [warn, setWarn] = useState(null); // { item, analysis }
  const [why, setWhy] = useState(''); // the url whose reasons are open
  const warnRef = useRef(null);
  useEffect(() => { if (warn) warnRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [warn]);

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: 'loading', results: [], error: '' });
    setWarn(null);
    setWhy('');
    fetch(`/thor-api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || 'Web search is unavailable right now.');
        return body.results ?? [];
      })
      .then((results) => setState({ status: 'done', results: results.map((it) => ({ ...it, analysis: analyzeLink(it.url, { flagged }) })), error: '' }))
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', results: [], error: e.message }); });
    return () => ctrl.abort();
  }, [query, flagged]);

  const open = (item) => {
    window.open(item.url, '_blank', 'noopener,noreferrer');
  };
  const choose = (item) => {
    const a = item.analysis;
    const safe = a.level === 'safe' || a.base.official;
    addLog({ type: 'link', target: item.url, level: a.level, score: a.score, action: safe ? 'allowed' : a.level === 'dangerous' ? 'blocked' : 'asked', notes: 'From web search' });
    if (safe) { open(item); return; }
    setWarn({ item, analysis: a });
  };

  return (
    <section style={{ marginTop: 22 }} aria-label="Web results">
      <p style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', margin: '0 0 6px' }}>
        Web results
      </p>
      <p style={{ fontSize: 12.5, color: '#64748b', margin: '0 0 12px' }}>
        Real results from the internet. Thor Shield checks each link first. Pages open in a new browser tab, outside Thor.
      </p>

      {warn && (
        <div ref={warnRef} className="shield-card" style={{ marginBottom: 14, background: LEVELS[warn.analysis.level].wash, borderColor: LEVELS[warn.analysis.level].color }} role="alertdialog">
          <strong style={{ color: LEVELS[warn.analysis.level].color }}>
            {warn.analysis.level === 'dangerous' ? 'Blocked by Thor Shield' : 'Thor Shield warning'}
          </strong>
          <p style={{ margin: '6px 0', fontFamily: "'IBM Plex Mono', monospace", fontSize: 12.5, overflowWrap: 'anywhere' }}>{warn.item.url}</p>
          <p style={{ margin: '0 0 8px', fontSize: 13.5 }}>{ADVICE[warn.analysis.level]}</p>
          <RiskMeter analysis={warn.analysis} open />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" className="button button-main" onClick={() => setWarn(null)}>Go back</button>
            {warn.analysis.level === 'dangerous'
              ? <button type="button" className="button" onClick={onReport}>Report it in Mail</button>
              : <button type="button" className="button" onClick={() => { addLog({ type: 'link', target: warn.item.url, level: warn.analysis.level, score: warn.analysis.score, action: 'proceeded anyway', notes: 'From web search' }); open(warn.item); setWarn(null); }}>Open anyway</button>}
          </div>
        </div>
      )}

      {state.status === 'loading' && <p style={{ fontSize: 14, color: '#475569' }} aria-live="polite">Searching the web...</p>}
      {state.status === 'error' && <p role="alert" style={{ fontSize: 14, color: '#b91c1c' }}>{state.error} Check your internet connection and try again.</p>}
      {state.status === 'done' && state.results.length === 0 && <p style={{ fontSize: 14, color: '#475569' }}>No web results for this search.</p>}

      <div style={{ display: 'grid', gap: 12 }}>
        {state.results.map((item) => {
          const lv = LEVELS[item.analysis?.level ?? 'suspicious'];
          return (
            <article key={item.url} style={{ padding: 12, border: '1px solid #cbd5e1', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: '#475569', overflowWrap: 'anywhere' }}>{item.url}</span>
                {item.analysis.signals.length > 0 && !item.analysis.base.official ? (
                  <button type="button" className="shield-badge" aria-expanded={why === item.url} aria-controls={`why-${item.url}`}
                    style={{ background: lv.color, padding: '1px 7px', fontSize: 10, border: 0, cursor: 'pointer' }} title="Click to see why"
                    onClick={() => setWhy(why === item.url ? '' : item.url)}>
                    {lv.label} · {item.analysis.score} {why === item.url ? '▴' : '▾'}
                  </button>
                ) : (
                  <span className="shield-badge" style={{ background: lv.color, padding: '1px 7px', fontSize: 10 }} title={ADVICE[item.analysis.level]}>
                    {lv.label} · {item.analysis.score}
                  </span>
                )}
              </div>
              <h3 style={{ margin: '2px 0 4px', fontSize: 17 }}>
                <button type="button" className="link-button" style={{ color: '#1d4ed8', fontWeight: 600, textAlign: 'left' }} onClick={() => choose(item)}>
                  {item.title} <span aria-hidden="true">↗</span>
                </button>
              </h3>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: '#334155' }}>{item.snippet}</p>
              {item.analysis.level !== 'safe' && item.analysis.signals.length > 0 && (
                <p style={{ margin: '8px 0 0', fontSize: 12.5, color: lv.color, fontWeight: 600 }}>
                  Why flagged: {item.analysis.signals[0].text}{item.analysis.signals.length > 1 ? ` (and ${item.analysis.signals.length - 1} more)` : ''}
                </p>
              )}
              {why === item.url && (
                <div id={`why-${item.url}`} className="shield-card" style={{ marginTop: 8, background: lv.wash }}>
                  <strong style={{ color: lv.color, fontSize: 13 }}>Why Thor Shield rated this {lv.label.toLowerCase()} ({item.analysis.score}/100)</strong>
                  <ul style={{ margin: '6px 0 8px', paddingLeft: 18, display: 'grid', gap: 3, fontSize: 13, lineHeight: 1.45 }}>
                    {item.analysis.signals.map((sg) => <li key={sg.text}><strong>+{sg.points}</strong> {sg.text}</li>)}
                  </ul>
                  <p style={{ margin: 0, fontSize: 13 }}>{ADVICE[item.analysis.level]}</p>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
