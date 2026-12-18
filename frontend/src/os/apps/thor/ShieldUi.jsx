import '../../../styles/thor-shield.css';
import { ADVICE, LEVELS } from './analyze.js';

/** The live safety badge next to the address bar. */
export function ShieldBadge({ analysis }) {
  if (!analysis) return <span className="shield-badge" title="Thor Shield is watching the address bar">SHIELD · READY</span>;
  const lv = LEVELS[analysis.level];
  return (
    <span className="shield-badge" style={{ background: lv.color }} title={ADVICE[analysis.level]} aria-live="polite">
      SHIELD · {lv.label} · {analysis.score}
    </span>
  );
}

/** A 0-100 risk meter with the reasons behind the score. */
export function RiskMeter({ analysis, showSignals = true, open = false }) {
  if (!analysis) return null;
  const lv = LEVELS[analysis.level];
  return (
    <div className="shield-card" style={{ background: lv.wash }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
        <strong style={{ color: lv.color, fontSize: 15 }}>Risk score {analysis.score}/100 · {lv.label}</strong>
        <span style={{ fontSize: 12, color: '#475569' }}>{ADVICE[analysis.level]}</span>
      </div>
      <div className="shield-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={analysis.score}>
        <i style={{ width: `${analysis.score}%`, background: lv.color }} />
      </div>
      {showSignals && analysis.signals.length > 0 && (
        <details style={{ marginTop: 10 }} open={open}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>Explain it ({analysis.signals.length} signals)</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'grid', gap: 4, fontSize: 13, lineHeight: 1.45 }}>
            {analysis.signals.map((s) => <li key={s.text}><strong>+{s.points}</strong> {s.text}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Shown before a blocked page. The investigator must choose to go on. */
export function Interstitial({ analysis, onBack, onProceed, onReport }) {
  const { base } = analysis;
  return (
    <section className="shield-interstitial" role="alertdialog" aria-labelledby="shield-title">
      <p style={{ margin: 0, font: '400 12px/1.4 var(--pixel, monospace)', color: '#fff', background: '#991b1b', display: 'inline-block', padding: '3px 8px' }}>
        BLOCKED BY THOR SHIELD
      </p>
      <h2 id="shield-title">Warning: this site may be dangerous</h2>
      <p style={{ margin: '0 0 10px', fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, overflowWrap: 'anywhere', background: '#fff', border: '2px solid #181825', padding: '8px 10px' }}>
        {base.input}
      </p>
      <RiskMeter analysis={analysis} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
        <button type="button" className="button button-main" onClick={onBack}>Go back to safety</button>
        <button type="button" className="button" onClick={onReport}>Report it in Mail</button>
        <button type="button" className="shield-danger-link" onClick={onProceed}>I understand the risk, show details anyway</button>
      </div>
    </section>
  );
}

/** Row used by the lab tools: pass, warn or fail with a reason. */
export function CheckRow({ ok, warn, name, why }) {
  return (
    <div className={`shield-row ${ok ? '' : warn ? 'warn' : 'bad'}`}>
      <span className="shield-mark" aria-label={ok ? 'Passed' : 'Failed'}>{ok ? '✓' : warn ? '!' : '✗'}</span>
      <span><strong style={{ display: 'block' }}>{name}</strong>{why}</span>
    </div>
  );
}
