import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { useTypewriter } from '../story/useTypewriter.js';
import '../styles/infection.css';

const PAM_LINE = 'Oh shoot, a virus in my computer and I want to clear it immediately!';

function PamGuide() {
  const [shown] = useTypewriter(PAM_LINE, { speed: 26 });
  return (
    <aside
      className="boss"
      aria-label="Pam Beesly"
      style={{ position: 'fixed', right: '18px', bottom: 0, zIndex: 95, pointerEvents: 'none' }}
    >
      <div className="boss-says">
        <strong>Pam Beesly</strong>
        <div className="boss-text" aria-hidden="true">
          <p className="boss-size">{PAM_LINE}</p>
          <p>{shown}</p>
        </div>
        <p className="sr-only" aria-live="polite">{PAM_LINE}</p>
      </div>
      <Avatar id="E016" mood="shocked" size={210} detailed bare className="pam-guide-avatar" />
    </aside>
  );
}

// A pretend infection that plays when ShieldOS opens: hidden terminals flash by and ads pop up.
// Every line and ad below is made up. Nothing here runs, loads or opens anything.
const TERMS = [
  { x: 8, y: 14, lines: ['C:\\> cmd /c start /min svc_update.exe', 'reg add HKCU\\...\\Run /v kbd_helper', '> uploading passwords.db (2.1 MB)'] },
];
const ADS = [
  { x: 52, y: 20, title: 'WARNING: virus found!', body: 'Your computer is infected. Call 1-800-555-0100 immediately.', cta: 'FIX NOW', tone: 'red' },
  { x: 30, y: 52, title: 'FREE PC Speed Booster', body: 'Your PC is 87% slower than it should be. Download free.', cta: 'DOWNLOAD', tone: 'blue' },
];
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The line-by-line typing of one flashing terminal. It closes itself when done. */
function FlashTerm({ term, onClose }) {
  const [shown, setShown] = useState(1);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const t = setInterval(() => setShown((n) => n + 1), 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (shown <= term.lines.length) return undefined;
    const t = setTimeout(() => close.current(), 300);
    return () => clearTimeout(t);
  }, [shown, term.lines.length]);
  return (
    <div className="inf-term" style={{ left: `${term.x}%`, top: `${term.y}%` }} aria-hidden="true">
      <div className="inf-term-bar">cmd.exe</div>
      <pre>{term.lines.slice(0, shown).join('\n')}<span className="cursor" /></pre>
    </div>
  );
}

/**
 * Plays the infection, then warns and offers ScanOS.
 * onDone(true) means the person chose to open ScanOS.
 */
export default function Infection({ onDone }) {
  const [phase, setPhase] = useState(() => (reduced() ? 'alert' : 'play'));
  const [terms, setTerms] = useState([]);
  const [ads, setAds] = useState([]);
  const timers = useRef([]);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (phase !== 'play') return undefined;
    const at = (ms, fn) => timers.current.push(setTimeout(fn, ms));
    TERMS.forEach((t, i) => at(300 + i * 1100, () => setTerms((old) => [...old, { ...t, id: i }])));
    ADS.forEach((a, i) => {
      at(500 + i * 500, () => setAds((old) => [...old, { ...a, id: i }]));
      at(500 + i * 500 + 1000, () => setAds((old) => old.filter((x) => x.id !== i)));
    });
    at(2400, () => setPhase('alert'));
    const run = timers.current;
    return () => run.forEach(clearTimeout);
  }, [phase]);

  useEffect(() => {
    if (phase === 'alert') { setTerms([]); setAds([]); }
  }, [phase]);

  return (
    <div className="inf" role={phase === 'alert' ? undefined : 'presentation'}>
      {phase === 'play' && (
        <>
          <p className="inf-live" role="status">Something is happening on this computer...</p>
          <button type="button" className="button inf-skip" onClick={() => setPhase('alert')}>Skip</button>
        </>
      )}
      {terms.map((t) => <FlashTerm key={t.id} term={t} onClose={() => setTerms((old) => old.filter((x) => x.id !== t.id))} />)}
      {ads.map((a) => (
        <div key={a.id} className={`inf-ad ${a.tone}`} style={{ left: `${a.x}%`, top: `${a.y}%` }}>
          <div className="inf-ad-bar"><span>Advertisement</span><button type="button" aria-label="Close ad" onClick={() => setAds((old) => old.filter((x) => x.id !== a.id))}>x</button></div>
          <strong>{a.title}</strong>
          <p>{a.body}</p>
          <button type="button" className="inf-ad-cta" title="This is a fake ad. It does nothing.">{a.cta}</button>
        </div>
      ))}
      {phase === 'alert' && (
        <div className="inf-back">
          <div className="inf-alert" role="alertdialog" aria-labelledby="inf-title" aria-describedby="inf-text">
            <p className="inf-alert-tag">SHIELDOS SECURITY WARNING</p>
            <h2 id="inf-title">Spyware may be running on this computer</h2>
            <p id="inf-text">
              Hidden terminals opened and closed by themselves, and pop-up ads appeared. That is how spyware behaves.
              Run <strong>ScanOS</strong> to find the threats, then fix them with the commands it shows you in the Terminal.
            </p>
            <div className="inf-alert-actions">
              <button type="button" className="button button-main" autoFocus onClick={() => doneRef.current(true)}>Open ScanOS</button>
              <button type="button" className="button" onClick={() => doneRef.current(false)}>Remind me later</button>
            </div>
          </div>
          <PamGuide />
        </div>
      )}
    </div>
  );
}
