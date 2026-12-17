import { useCallback, useEffect, useRef, useState } from 'react';
import { useNav } from '../../nav.js';
import PhaserStage from '../../story/PhaserStage.jsx';
import BossGuide from '../../story/BossGuide.jsx';
import { officeGuide } from '../../story/guide.js';
import PEOPLE from '../../story/paperCut.json';
import OfficeScene from '../../story/scenes/OfficeScene.js';
import { getChecked, getProblem } from '../../story/problem.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { CASE_ID } from '../../story/whoDidIt.js';
import WhoDidIt from '../../story/WhoDidIt.jsx';
import '../../styles/papercut.css';

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export default function Office() {
  const { currentCase, progress } = useStory();
  const [doorPrompt, setDoorPrompt] = useState(false);
  const [asking, setAsking] = useState(false);
  const scene = useRef(null);
  const { go, active, embedded } = useNav();

  // Problem statement 1: the boss says what comes next, and an arrow shows where.
  const mine = progress(CASE_ID);
  const guide = getProblem() === 'paper-cut' && !embedded ? officeGuide({
    total: PEOPLE.length,
    checked: getChecked().length,
    talked: PEOPLE.filter((p) => mine.chats[p.id]?.length).length,
    solved: Boolean(mine.result),
  }) : null;
  const goal = guide?.goal ?? null;
  const goalLatest = useRef(goal);
  goalLatest.current = goal;
  useEffect(() => { scene.current?.setGoal(goal); }, [goal]);
  useEffect(() => { scene.current?.setLocked(asking); }, [asking]);

  function open(place) {
    if (getProblem() === 'paper-cut') {
      // Problem statement 1 is short: logs and emails on the computer, people at the door.
      go(place === 'computer' ? '#/logs' : `#/interview/${CASE_ID}`);
      return;
    }
    if (place === 'computer') {
      setDoorPrompt(false);
      go('#/os'); // the desktop, after its start-up screen
      return;
    }
    if (place === 'door') {
      if (!currentCase) {
        setDoorPrompt(true);
        return;
      }
      setDoorPrompt(false);
      go(`#/interview/${encodeURIComponent(currentCase)}`);
    }
  }
  const openLatest = useRef(open);
  openLatest.current = open;

  const onReady = useCallback((s) => {
    scene.current = s;
    s.events.on('open', (id) => openLatest.current(id));
    s.setGoal(goalLatest.current);
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      const down = e.type === 'keydown';
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.code]) {
        e.preventDefault(); // arrow keys would scroll the page
        scene.current?.hold(KEYS[e.code], down);
      } else if (e.code === 'KeyE' && down && !e.repeat) {
        scene.current?.use();
      }
    };
    const stop = () => Object.values(KEYS).forEach((d) => scene.current?.hold(d, false));
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', stop);
    };
  }, [active]);

  const hold = (direction) => ({
    onPointerDown: () => scene.current?.hold(direction, true),
    onPointerUp: () => scene.current?.hold(direction, false),
    onPointerLeave: () => scene.current?.hold(direction, false),
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <StoryShell title="The night shift" simple>
      <div className="office">
        <PhaserStage stretch scene={OfficeScene} onReady={onReady} label="The office from above. Everyone works at their desk. Walk with WASD or arrow keys and press E at the Computer or the Door, or click on them." />
        {doorPrompt && (
          <div className="office-prompt" role="status">
            <p>Open a case on the computer first. Then come back to the door.</p>
            <button type="button" className="button button-main" onClick={() => go('#/os/cases')}>Open the cases</button>
          </div>
        )}

        {guide && (
          <BossGuide text={guide.text} mood={guide.mood}>
            {guide.ask && <button type="button" className="button button-main" onClick={() => setAsking(true)}>Who did it?</button>}
          </BossGuide>
        )}
        {asking && <WhoDidIt people={PEOPLE} onClose={() => setAsking(false)} />}

        <div className="pad" aria-hidden="true">
          <button type="button" tabIndex={-1} className="pad-up" {...hold('up')}>▲</button>
          <button type="button" tabIndex={-1} className="pad-left" {...hold('left')}>◀</button>
          <button type="button" tabIndex={-1} className="pad-use" onClick={() => scene.current?.use()}>E</button>
          <button type="button" tabIndex={-1} className="pad-right" {...hold('right')}>▶</button>
          <button type="button" tabIndex={-1} className="pad-down" {...hold('down')}>▼</button>
        </div>
      </div>
    </StoryShell>
  );
}
