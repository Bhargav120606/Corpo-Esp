import { useMemo, useState } from 'react';
import { lookupBreaches, passwordStrength, BREACHES } from './inspect.js';

const COLORS = { weak: '#dc2626', fair: '#ca8a04', good: '#2563eb', strong: '#16a34a' };

/** Password strength meter and a breach lookup over invented data. Nothing is stored or sent. */
export default function PasswordLab() {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState('');
  const [checked, setChecked] = useState(null);
  const s = useMemo(() => passwordStrength(pw), [pw]);
  const hits = checked === null ? null : lookupBreaches(checked);

  return (
    <div className="shield-grid">
      <h2 style={{ margin: 0 }}>Password &amp; Breach Lab</h2>
      <p style={{ margin: 0, color: '#475569' }}>Practice here with made-up passwords. Never type a real password into a tool you do not trust.</p>

      <div className="shield-card">
        <h3>Password strength</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="shield-field" type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Try: Scranton2024!" autoComplete="off" aria-label="Password to test" />
          <button type="button" className="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
        </div>
        {s && (
          <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
            <div className="shield-meter"><i style={{ width: `${s.pct}%`, background: COLORS[s.level] }} /></div>
            <strong style={{ color: COLORS[s.level] }}>{s.level.toUpperCase()} · about {s.bits} bits · cracked {s.crack} by a fast offline attack</strong>
            {s.tips.length > 0 && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.5 }}>{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
            {s.tips.length === 0 && <p style={{ margin: 0, fontSize: 13.5 }}>No obvious weaknesses. A unique password per site, plus a password manager, is still best.</p>}
          </div>
        )}
      </div>

      <div className="shield-card">
        <h3>Has this email leaked? (synthetic data)</h3>
        <form onSubmit={(e) => { e.preventDefault(); setChecked(email); }} style={{ display: 'flex', gap: 8 }}>
          <input className="shield-field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@dundermifflin.example" aria-label="Email to look up" />
          <button type="submit" className="button button-main">Check</button>
        </form>
        <div className="shield-chips" style={{ marginTop: 8 }}>
          {Object.keys(BREACHES).slice(0, 3).map((e) => <button key={e} type="button" className="button" style={{ fontSize: 12 }} onClick={() => { setEmail(e); setChecked(e); }}>{e}</button>)}
        </div>
        {hits && hits.length === 0 && <p style={{ fontSize: 13.5 }}>No match in Thor&apos;s invented breach list. (A real check would use a service like Have I Been Pwned.)</p>}
        {hits && hits.length > 0 && (
          <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            {hits.map((b) => (
              <div key={b.site} className="shield-row bad"><span className="shield-mark">!</span>
                <span><strong style={{ display: 'block' }}>{b.site} · {b.date}</strong>Exposed: {b.data.join(', ')}.</span>
              </div>
            ))}
            <p style={{ margin: 0, fontSize: 13.5 }}><strong>What to do:</strong> change the password everywhere it was reused, turn on two-step sign-in, and expect phishing that quotes the leaked details.</p>
          </div>
        )}
      </div>
    </div>
  );
}
