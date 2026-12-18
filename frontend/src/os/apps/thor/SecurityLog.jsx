import { useState } from 'react';
import { LEVELS } from './analyze.js';
import { clearLog, reportText, threatLevel, toggleFlag, useShieldLog } from './shieldLog.js';

/** Everything Thor Shield checked and blocked. Flag a finding, then copy a report. It stays inside Thor. */
export default function SecurityLog() {
  const log = useShieldLog();
  const [copied, setCopied] = useState(false);
  const t = threatLevel(log);

  const copy = async () => {
    try { await navigator.clipboard.writeText(reportText(log)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  };

  return (
    <div className="shield-grid">
      <h2 style={{ margin: 0 }}>Security Log</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {[['Threat level', t.label, t.color], ['Checked', t.checked, '#181825'], ['Blocked', t.blocked, '#181825'], ['Proceeded anyway', t.proceeded, t.proceeded ? '#dc2626' : '#181825']].map(([k, v, c]) => (
          <div key={k} className="shield-card"><span style={{ fontSize: 12, color: '#64748b' }}>{k}</span><strong style={{ display: 'block', fontSize: 22, color: c }}>{v}</strong></div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="button button-main" onClick={copy}>{copied ? 'Copied' : 'Copy report of flagged findings'}</button>
        <button type="button" className="button" disabled={!log.length} onClick={() => { if (window.confirm('Clear the whole Security Log?')) clearLog(); }}>Clear log</button>
      </div>
      {log.length === 0 && <p style={{ color: '#475569' }}>Nothing yet. Open a link in Thor, or use the inspector, and it will appear here.</p>}
      <div style={{ display: 'grid', gap: 8 }}>
        {log.map((e) => (
          <div key={e.id} className={`shield-row ${e.level === 'dangerous' ? 'bad' : e.level === 'suspicious' ? 'warn' : ''}`} style={{ gridTemplateColumns: '1fr auto' }}>
            <span>
              <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>
                <span style={{ color: LEVELS[e.level]?.color ?? '#64748b' }}>{(e.level ?? 'info').toUpperCase()}</span> · {e.type} · {e.target}
              </strong>
              <span style={{ fontSize: 12.5, color: '#475569' }}>{new Date(e.at).toLocaleString()} · {e.action}{e.score ? ` · risk ${e.score}` : ''}{e.notes ? ` · ${e.notes}` : ''}</span>
            </span>
            <button type="button" className={`button ${e.flagged ? 'button-main' : ''}`} style={{ fontSize: 12 }} onClick={() => toggleFlag(e.id)} aria-pressed={e.flagged}>
              {e.flagged ? 'Flagged' : 'Flag'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
