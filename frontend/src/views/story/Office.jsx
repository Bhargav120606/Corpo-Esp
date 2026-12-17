import { useCallback, useEffect, useRef, useState } from 'react';
import { Mascot } from '../../components/Mascot.jsx';
import { Resource } from '../../components/States.jsx';
import { useResource } from '../../DataContext.jsx';
import { headline } from '../../format.js';
import { useNav } from '../../nav.js';
import PhaserStage from '../../story/PhaserStage.jsx';
import OfficeScene from '../../story/scenes/OfficeScene.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

const ACTIONS = [
  { id: 'board', label: 'Open Board', hint: 'Pick a case, pin dotpins, and connect red strings' },
  { id: 'computer', label: 'Open Computer', hint: 'Inspect live HTML case dossiers, mail, and campaigns' },
  { id: 'door', label: 'Step Through Door', hint: 'Check in with suspects and coworkers at the office door' },
];

export default function Office() {
  const { currentCase } = useStory();
  const [near, setNear] = useState(null);
  const [doorPrompt, setDoorPrompt] = useState(false);
  const scene = useRef(null);
  const { go, active } = useNav();

  function open(place) {
    if (place === 'computer') {
      setDoorPrompt(false);
      go('#/os/html');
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
    s.events.on('near', (id) => setNear(id));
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
    <StoryShell title="The night shift">
      <div className="office">
        <PhaserStage scene={OfficeScene} onReady={onReady} label="The detective office with three stations: Board, Computer, and Door." />
        <div className="office-side">
          <div className="office-head">
            <Mascot size={46} />
            <div>
              <h2>Michael Scott</h2>
              <p className="office-sub">{currentCase ? `Lead Investigator | ${currentCase}` : 'Lead Investigator | No case selected'}</p>
            </div>
          </div>

          {currentCase
            ? <CurrentCase key={currentCase} id={currentCase} />
            : <p className="office-empty">PaperPlex knew our bid price. Open the Board to take up a case.</p>}

          <div className="office-actions" role="group" aria-label="Office stations">
            {ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`office-btn ${near === a.id ? 'is-near' : ''}`}
                onClick={() => open(a.id)}
              >
                <span className="office-btn-top">
                  <strong>{a.label}</strong>
                  {near === a.id && <span className="office-key-badge">Press E</span>}
                </span>
                <span className="office-btn-hint">{a.hint}</span>
              </button>
            ))}
          </div>

          {doorPrompt && (
            <div className="office-prompt" role="status">
              <p>Pick a case on the Board first before stepping through the Door.</p>
              <button type="button" className="button button-main" onClick={() => open('board')}>Go to Board</button>
            </div>
          )}

          <p className="office-help">Walk with WASD or arrow keys. Press E near the Board, Computer, or Door, or click directly.</p>
          <div className="pad" aria-hidden="true">
            <button type="button" tabIndex={-1} className="pad-up" {...hold('up')}>▲</button>
            <button type="button" tabIndex={-1} className="pad-left" {...hold('left')}>◀</button>
            <button type="button" tabIndex={-1} className="pad-use" onClick={() => scene.current?.use()}>E</button>
            <button type="button" tabIndex={-1} className="pad-right" {...hold('right')}>▶</button>
            <button type="button" tabIndex={-1} className="pad-down" {...hold('down')}>▼</button>
          </div>
        </div>
      </div>
    </StoryShell>
  );
}

function CurrentCase({ id }) {
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <Resource from={found} what={id}>
      {(c) => (
        <div className="brief">
          <p className="brief-title">{headline(c)}</p>
          <p className="brief-text">{c.narrative || c.title}</p>
          <a href={`#/cases/${encodeURIComponent(id)}`}>Read the full case file</a>
        </div>
      )}
    </Resource>
  );
}
