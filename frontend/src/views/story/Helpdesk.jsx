import HomeLink from '../../components/HomeLink.jsx';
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

/** The first page of problem statement 2. */
export default function Helpdesk() {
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
          <a className="button button-main" href="#/office" onClick={() => setProblem('helpdesk')}>Start investigation</a>
          <a className="button" href="#/start" aria-label="Back to all problem statements">&lt; Back</a>
        </div>
        <p className="intro-note">All people and data are made up. People who clicked are victims, not suspects.</p>
      </div>
    </main>
  );
}
