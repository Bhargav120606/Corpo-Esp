import { useCallback, useEffect, useState } from 'react';
import HomeLink from '../components/HomeLink.jsx';
import { createFilmScene, WORLD } from './pixel/filmShots.js';
import PixelScene from './PixelScene.jsx';
import { useTypewriter } from './useTypewriter.js';
import '../styles/papercut.css';

const LETTER_MS = 34;
const TICK_MS = 80;
const READ_MS = 1500; // time to read a line after it is typed

/**
 * Plays a list of acts (see story/openingActs.js), each one a drawn picture with a line of speech.
 * A click, Space or Enter goes to the next one. When the last one ends, onDone runs. Skip jumps straight to onDone.
 */
export default function ScriptedScene({ acts, onDone }) {
  const [step, setStep] = useState(0);
  const act = acts[step];
  const text = act.text ?? '';
  const [typed, done] = useTypewriter(text, { speed: LETTER_MS });
  const last = step === acts.length - 1;

  const next = useCallback(() => {
    if (last) onDone();
    else setStep((n) => Math.min(n + 1, acts.length - 1));
  }, [last, onDone, acts.length]);

  useEffect(() => {
    const timer = setTimeout(next, act.wait ?? text.length * LETTER_MS + READ_MS);
    const onKey = (e) => {
      if (e.repeat || e.target.closest?.('a') || ![' ', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      next();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [act, text, next]);

  const make = useCallback((page) => {
    const { width, height } = page.getBoundingClientRect();
    const dot = Math.max(2, Math.floor(Math.min(width / WORLD.w, height / WORLD.h)));
    const w = Math.ceil(width / dot);
    const h = Math.ceil(height / dot);
    return { dot, w, h, ...createFilmScene(w, h, { ...act, talk: Math.round((text.length * LETTER_MS) / TICK_MS) }) };
  }, [act, text]);

  return (
    <main className="cut" onClick={next}>
      <PixelScene make={make} />
      <HomeLink floating />
      <a className="button cut-back" href="#/start" aria-label="Back to all problem statements" onClick={(e) => e.stopPropagation()}>&lt; Back</a>
      {text && (
        <div className="cut-line">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <strong>{act.who}</strong>
            <button type="button" className="button" style={{ padding: '2px 10px', fontSize: 12 }} onClick={(e) => { e.stopPropagation(); onDone(); }}>
              Skip &gt;&gt;
            </button>
          </div>
          <p aria-hidden="true">{typed}{!done && <span className="cursor" />}</p>
          <p className="sr-only" aria-live="polite">{text}</p>
        </div>
      )}
      {!text && (
        <button type="button" className="button" style={{ position: 'fixed', right: 16, top: 16, zIndex: 4 }} onClick={(e) => { e.stopPropagation(); onDone(); }}>
          Skip &gt;&gt;
        </button>
      )}
    </main>
  );
}
