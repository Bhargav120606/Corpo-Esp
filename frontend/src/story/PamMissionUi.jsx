import { useEffect, useRef, useState } from 'react';
import '../styles/pam.css';
import PamPortrait from './PamPortrait.jsx';
import { CUTSCENE } from './pamMission.js';
import { ring, say } from './sfx.js';
import { useTypewriter } from './useTypewriter.js';

// How the webcam scene runs, in milliseconds after it opens.
const RING_AT = 4800;
const CALL_END_AT = 8200;

/** Bottom right webcam, like a streamer's: Pam says she is done, then Michael's call pulls her away. onDone starts the cutscene. */
export function WebcamPam({ onDone }) {
  const [phase, setPhase] = useState('idle'); // idle -> call
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const first = setTimeout(() => { setPhase('call'); ring(); setTimeout(() => say('Pam! Come over here!'), 1500); }, RING_AT);
    const last = setTimeout(() => done.current(), CALL_END_AT);
    return () => { clearTimeout(first); clearTimeout(last); globalThis.speechSynthesis?.cancel?.(); };
  }, []);

  const line = phase === 'idle' ? 'Finally, the work is done. I can go home now.' : 'Michael (off camera): "Pam! Come over here!"';
  return (
    <aside className={`webcam ${phase === 'call' ? 'webcam-call' : ''}`} aria-label="Pam's webcam">
      <div className="webcam-bar"><i className="webcam-live" /> LIVE <button type="button" onClick={() => done.current()}>Skip &gt;&gt;</button></div>
      <div className="webcam-view"><PamPortrait who="pam" mood={phase === 'call' ? 'worried' : 'calm'} talking={phase === 'idle'} className="webcam-face" /></div>
      <p className="webcam-line" role="status">{line}</p>
    </aside>
  );
}

/** Pam talks from the bottom right, the way Michael does in checkpoint 2. children are buttons under her words. */
export function PamGuide({ text, children }) {
  const [shown, done] = useTypewriter(text, { speed: 24 });
  return (
    <aside className="pam-guide" aria-label="Pam Beesly">
      <div className="pam-says">
        <strong>Pam Beesly</strong>
        <div className="pam-text" aria-hidden="true"><p className="pam-size">{text}</p><p>{shown}</p></div>
        <p className="sr-only" aria-live="polite">{text}</p>
        {children}
      </div>
      <PamPortrait who="pam" talking={!done} className="pam-guide-face" />
    </aside>
  );
}

/** The full-screen talk between Michael and Pam. Click, Space or Enter goes on; the last line ends it. */
export function PamCutscene({ onDone }) {
  const [at, setAt] = useState(0);
  const act = CUTSCENE[at];
  const [shown, finished, skipLine] = useTypewriter(act.text, { speed: 28 });

  const next = () => {
    if (!finished) { skipLine(); return; }
    if (at + 1 >= CUTSCENE.length) onDone();
    else setAt(at + 1);
  };

  useEffect(() => {
    const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <main className="pam-cut" onClick={next}>
      <div className="pam-cut-stage" aria-hidden="true">
        <PamPortrait who="michael" mood="worried" talking={act.who === 'michael' && !finished} className={`pam-cut-face ${act.who === 'michael' ? 'on' : ''}`} />
        <PamPortrait who="pam" mood={act.who === 'pam' ? 'annoyed' : 'calm'} talking={act.who === 'pam' && !finished} className={`pam-cut-face ${act.who === 'pam' ? 'on' : ''}`} />
      </div>
      <div className="pam-cut-line">
        <strong>{act.who === 'michael' ? 'Michael Scott' : 'Pam Beesly'}</strong>
        <p aria-hidden="true">{shown}{!finished && <span className="cursor" />}</p>
        <p className="sr-only">{act.text}</p>
        <small>Click, Space or Enter to go on</small>
      </div>
      <button type="button" className="button pam-cut-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip &gt;&gt;</button>
    </main>
  );
}
