import { useEffect, useRef, useState } from 'react';

const LINES = [
  'ShieldOS 4.12, Scranton branch',
  'Checking paper supply: OK',
  'Loading Dunder Mifflin Security Suite',
  'Starting email shield',
  'Connecting evidence locker',
  'Good morning, detective',
];
const BOOT_MS = 3000;

/** A short fake start-up. A click or any key skips it. */
export default function Boot({ onDone }) {
  const [step, setStep] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setInterval(() => setStep((n) => n + 1), BOOT_MS / LINES.length);
    const skip = () => done.current();
    window.addEventListener('keydown', skip);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', skip);
    };
  }, []);
  useEffect(() => { if (step >= LINES.length) done.current(); }, [step]);

  return (
    <div className="boot" onClick={onDone}>
      <div className="boot-inner">
        <h1>ShieldOS</h1>
        <ol>{LINES.map((line, i) => <li key={line} className={i <= step ? 'on' : ''}>{line}</li>)}</ol>
        <div className="boot-bar" aria-hidden="true">{LINES.map((line, i) => <i key={line} className={i <= step ? 'on' : ''} />)}</div>
        <button type="button" className="link-button" autoFocus>Click to skip</button>
      </div>
    </div>
  );
}
