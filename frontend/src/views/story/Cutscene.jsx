import HomeLink from '../../components/HomeLink.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createBossRoom, SHOT } from '../../story/pixel/bossRoom.js';
import PixelScene from '../../story/PixelScene.jsx';
import { useData } from '../../DataContext.jsx';
import { setProblem } from '../../story/problem.js';
import { useStory } from '../../story/StoryContext.jsx';
import { useTypewriter } from '../../story/useTypewriter.js';
import { CASE_ID } from '../../story/whoDidIt.js';
import '../../styles/papercut.css';

const LETTER_MS = 34;
const TICK_MS = 80;
const READ_MS = 1500; // time to read a line after it is typed

// Each line is one moment. The last one is the bang, then the office opens.
const ACTS = [
  { pose: 'enter', text: '', wait: 1900 },
  { pose: 'folded', text: 'Last week our stock was at Rs 420.', stock: 'before' },
  { pose: 'folded', mood: 'worried', text: 'Today it is at Rs 290.', stock: 'after' },
  { pose: 'folded', mood: 'angry', text: 'PaperPlex knew our price. Someone in this office told them.' },
  { pose: 'up', mood: 'angry', text: 'And I have to be the one to find out who!' },
  { pose: 'slam', mood: 'angry', text: '', wait: 1700 },
];

// Seen once in this browser session, the scene is skipped. A new session plays it again,
// so this stays in sessionStorage and not in the saved game.
const SEEN_KEY = 'branch_shield_cutscene_seen';

function hasSeenCutscene() {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markCutsceneSeen() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

// The first minute is a film (Dwight and the jello, Jim, the cabin). It runs once, then the boss scene below takes over.
const INTRO_SRC = '/cutscenes/chapter1-intro.mp4';

/** Plays the film. If the browser blocks sound, a click starts it. Skip jumps to the boss scene. */
function IntroVideo({ onDone }) {
  const video = useRef(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    video.current?.play().catch(() => setBlocked(true));
  }, []);

  return (
    <main className="cut-film">
      <video
        ref={video}
        src={INTRO_SRC}
        autoPlay
        playsInline
        preload="auto"
        onEnded={onDone}
        onError={onDone}
        aria-label="Chapter 1 opening cutscene"
      />
      {blocked && (
        <button type="button" className="button button-main cut-film-play" onClick={() => { setBlocked(false); video.current?.play(); }}>
          Play cutscene
        </button>
      )}
      <button type="button" className="button cut-film-skip" onClick={onDone}>Skip &gt;&gt;</button>
    </main>
  );
}

/** Problem statement 1: the film first, then the boss scene. A visit that already saw both goes straight to the office. */
export default function Cutscene() {
  const [filmDone, setFilmDone] = useState(hasSeenCutscene);
  return filmDone ? <BossScene /> : <IntroVideo onDone={() => setFilmDone(true)} />;
}

/** The boss at his desk. A click, Space or Enter goes to the next line. */
function BossScene() {
  const [step, setStep] = useState(0);
  const act = ACTS[step];
  const [text, done] = useTypewriter(act.text, { speed: LETTER_MS });
  const last = step === ACTS.length - 1;

  const finish = useCallback(() => {
    markCutsceneSeen();
    window.location.replace('#/office'); // so Back goes to the first page
  }, []);

  const next = useCallback(() => {
    if (last) finish();
    else setStep((n) => Math.min(n + 1, ACTS.length - 1));
  }, [last, finish]);

  // Every play starts fresh. Only the first score stays.
  const { mode } = useData();
  const { update } = useStory();
  useEffect(() => {
    if (mode !== 'checking') update(CASE_ID, { chats: {}, interviewed: false, missed: false, result: null });
  }, [mode]);

  useEffect(() => {
    setProblem('paper-cut');
    if (hasSeenCutscene()) {
      window.location.replace('#/office');
      return;
    }
    import('./Office.jsx'); // loads while he talks
  }, []);

  useEffect(() => {
    const timer = setTimeout(next, act.wait ?? act.text.length * LETTER_MS + READ_MS);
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
  }, [act, next]);

  const make = useCallback((page) => {
    const { width, height } = page.getBoundingClientRect();
    const dot = Math.max(2, Math.floor(Math.min(width / SHOT.w, height / SHOT.h)));
    const w = Math.ceil(width / dot);
    const h = Math.ceil(height / dot);
    return { dot, w, h, ...createBossRoom(w, h, { ...act, talk: Math.round((act.text.length * LETTER_MS) / TICK_MS) }) };
  }, [act]);

  return (
    <main className={`cut ${last ? 'cut-end' : ''}`} onClick={next}>
      <PixelScene make={make} />
      <HomeLink floating />
      <a className="button cut-back" href="#/start" aria-label="Back to all problem statements" onClick={(e) => e.stopPropagation()}>&lt; Back</a>
      {act.stock && <Stock fallen={act.stock === 'after'} />}
      {last && <p className="cut-bang" aria-hidden="true">BANG!</p>}
      {act.text && (
        <div className="cut-line">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <strong>Michael Scott</strong>
            <button
              type="button"
              className="button"
              style={{ padding: '2px 10px', fontSize: 12 }}
              onClick={(e) => { e.stopPropagation(); finish(); }}
            >
              Skip &gt;&gt;
            </button>
          </div>
          <p aria-hidden="true">{text}{!done && <span className="cursor" />}</p>
          <p className="sr-only" aria-live="polite">{act.text}</p>
        </div>
      )}
      {!act.text && (
        <button
          type="button"
          className="button"
          style={{ position: 'fixed', right: 16, top: 16, zIndex: 4 }}
          onClick={(e) => { e.stopPropagation(); finish(); }}
        >
          Skip &gt;&gt;
        </button>
      )}
    </main>
  );
}

/** The share price as a small chart. It falls when he says the new price. */
function Stock({ fallen }) {
  return (
    <div className={`cut-stock ${fallen ? 'fallen' : ''}`} aria-hidden="true">
      <span>Dunder Mifflin stock</span>
      <svg viewBox="0 0 100 44" shapeRendering="crispEdges">
        <path d="M0 43H100" />
        <polyline points="2,12 14,9 26,13 38,7 50,10" />
        {fallen && <polyline className="drop" points="50,10 60,18 68,16 80,31 88,29 98,40" />}
      </svg>
      <strong>{fallen ? 'Rs 420 > Rs 290' : 'Rs 420'}</strong>
    </div>
  );
}
