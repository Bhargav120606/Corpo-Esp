import { useCallback, useEffect, useRef, useState } from 'react';
import { useNav } from '../../nav.js';
import PhaserStage from '../../story/PhaserStage.jsx';
import OfficeScene from '../../story/scenes/OfficeScene.js';
import { getProblem } from '../../story/problem.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export default function Office() {
  const { currentCase } = useStory();
  const [doorPrompt, setDoorPrompt] = useState(false);
  const scene = useRef(null);
  const { go, active } = useNav();

  function open(place) {
    if (getProblem() === 'paper-cut') {
      // Problem statement 1 is short: emails on the board, logs on the computer, people at the door.
      go({ board: '#/pinboard', computer: '#/logs', door: '#/interview/CASE-001' }[place]);
      return;
    }
    if (place === 'computer') {
      setDoorPrompt(false);
      go('#/os'); // the desktop, after its start-up screen
      return;
    }
    if (place === 'board') {
      setDoorPrompt(false);
      go(currentCase ? `#/board/${encodeURIComponent(currentCase)}` : '#/board');
      return;
    }
    if (place === 'door' || place === 'interview') {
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
        <PhaserStage stretch scene={OfficeScene} onReady={onReady} label="The office from above. Everyone works at their desk. Walk with WASD or arrow keys and press E at the Board, Computer, or Door, or click on them." />
        {doorPrompt && (
          <div className="office-prompt" role="status">
            <p>Pick a case on the Board first before stepping through the Door.</p>
            <button type="button" className="button button-main" onClick={() => open('board')}>Go to Board</button>
          </div>
        )}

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
