import { useState } from 'react';
import HomeLink from '../../components/HomeLink.jsx';
import { CHAPTER_2_ACTS } from '../../story/openingActs.js';
import ScriptedScene from '../../story/ScriptedScene.jsx';
import { besideMemo } from '../../story/besideMemo.js';
import PixelScene from '../../story/PixelScene.jsx';
import { createHelpdesk, SIZE } from '../../story/pixel/helpdesk.js';
import { setProblem } from '../../story/problem.js';
import { useTypewriter } from '../../story/useTypewriter.js';

const STORY = 'On 4 December a fake IT helpdesk emailed 8 people at Dunder Mifflin: "Your password expires today, verify now". It was not our helpdesk. Find out who sent it.';

function makeHelpdesk(page) {
  const size = besideMemo(page, { wide: SIZE.w, tall: SIZE.h });
  return { ...size, ...createHelpdesk(size.w, size.h) };
}

// Pam and Jim at reception, then the phone call (story/openingActs.js). Plays once after pressing Start investigation, then opens #/os.
const FILM_KEY = 'branch_shield_helpdesk_film_seen';

function hasSeenFilm() {
  try { return window.sessionStorage.getItem(FILM_KEY) === '1'; } catch { return false; }
}

function markFilmSeen() {
  try { window.sessionStorage.setItem(FILM_KEY, '1'); } catch { /* ignore storage errors */ }
}

/** Problem statement 2: intro page first, then plays the reception scene once when Start investigation is pressed, then opens #/os. */
export default function Helpdesk() {
  const [playingFilm, setPlayingFilm] = useState(false);

  const finishFilm = () => {
    markFilmSeen();
    window.location.replace('#/os');
  };

  if (playingFilm) {
    return <ScriptedScene acts={CHAPTER_2_ACTS} onDone={finishFilm} />;
  }

  const handleStart = (e) => {
    setProblem('helpdesk');
    if (!hasSeenFilm()) {
      e.preventDefault();
      setPlayingFilm(true);
    }
  };

  return <HelpdeskPage onStart={handleStart} />;
}

/** The first page of problem statement 2. */
function HelpdeskPage({ onStart }) {
  const [text, done] = useTypewriter(STORY);
  return (
    <main className="intro">
      <HomeLink floating />
      <PixelScene make={makeHelpdesk} />
      <div className="intro-inner">
        <p className="intro-kicker">Dunder Mifflin inbox</p>
        <h1>The Fake Helpdesk</h1>
        <div className="intro-text" aria-hidden="true">
          <p className="intro-size">{STORY}</p>
          <p className="intro-hook">{text}{!done && <span className="cursor" />}</p>
        </div>
        <p className="sr-only">{STORY}</p>
        <div className={`intro-bid ${done ? 'shown' : ''}`} aria-hidden={!done}>
          <p><span>Got the email</span><strong>8</strong></p>
          <p><span>Clicked the link</span><strong className="intro-lost">2</strong></p>
          <p><span>Reported it</span><strong>1</strong></p>
        </div>
        <div className="intro-actions">
          <a className="button button-main" href="#/os" onClick={onStart}>Start investigation</a>
          <a className="button" href="#/start" aria-label="Back to all problem statements">&lt; Back</a>
        </div>
        <p className="intro-note">All people and data are made up. People who clicked are victims, not suspects.</p>
      </div>
    </main>
  );
}
