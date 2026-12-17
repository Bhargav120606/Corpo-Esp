import { useCallback, useEffect, useRef, useState } from 'react';
import EvidenceChain from '../../components/EvidenceChain.jsx';
import { Resource } from '../../components/States.jsx';
import { useResource } from '../../DataContext.jsx';
import { headline } from '../../format.js';
import CasePicker from '../../story/CasePicker.jsx';
import Dialog from '../../story/Dialog.jsx';
import PhaserStage from '../../story/PhaserStage.jsx';
import OfficeScene from '../../story/scenes/OfficeScene.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export default function Office() {
  const { currentCase, setCurrentCase, progress } = useStory();
  const [panel, setPanel] = useState(null); // 'cases' or 'locker'
  const scene = useRef(null);

  function open(place) {
    if (place === 'computer') {
      window.location.hash = '#/overview';
      return;
    }
    if (place === 'cases' || !currentCase) setPanel('cases');
    else if (place === 'locker') setPanel('locker');
    else window.location.hash = `#/${place}/${encodeURIComponent(currentCase)}`;
  }
  const openLatest = useRef(open);
  openLatest.current = open;

  const onReady = useCallback((s) => {
    scene.current = s;
    s.events.on('open', (id) => openLatest.current(id));
  }, []);

  useEffect(() => { scene.current?.setLocked(Boolean(panel)); }, [panel]);

  useEffect(() => {
    if (panel) return undefined;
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
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', stop);
    };
  }, [panel]);

  const done = currentCase ? progress(currentCase) : {};
  const todo = [
    ['cases', 'Take a case', Boolean(currentCase)],
    ['replay', 'Watch the replay', done.replayed],
    ['locker', 'Verify the evidence', done.verified],
    ['interview', 'Question someone', done.interviewed],
    ['board', 'Make your call', Boolean(done.result)],
  ];
  const next = todo.find(([, , finished]) => !finished)?.[0];
  const hold = (direction) => ({
    onPointerDown: () => scene.current?.hold(direction, true),
    onPointerUp: () => scene.current?.hold(direction, false),
    onPointerLeave: () => scene.current?.hold(direction, false),
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <StoryShell title="The night shift">
      <div className="office">
        <PhaserStage scene={OfficeScene} onReady={onReady} label="The detective office. Use the list beside it to open each place." />
        <div className="office-side">
          <h2>Your case</h2>
          {currentCase ? <CurrentCase key={currentCase} id={currentCase} /> : <p>PaperPlex knew our price. Start at the case board.</p>}
          <ol className="todo">
            {todo.map(([place, text, finished]) => (
              <li key={place}>
                <button type="button" onClick={() => open(place)} className={place === next ? 'is-next' : ''}>
                  <i aria-hidden="true">{finished ? '✓' : ''}</i>{text}{finished && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            ))}
          </ol>
          <p className="office-help">Walk with WASD or the arrow keys. Press E near an object, or click it.</p>
          <div className="pad" aria-hidden="true">
            <button type="button" tabIndex={-1} className="pad-up" {...hold('up')}>▲</button>
            <button type="button" tabIndex={-1} className="pad-left" {...hold('left')}>◀</button>
            <button type="button" tabIndex={-1} className="pad-use" onClick={() => scene.current?.use()}>E</button>
            <button type="button" tabIndex={-1} className="pad-right" {...hold('right')}>▶</button>
            <button type="button" tabIndex={-1} className="pad-down" {...hold('down')}>▼</button>
          </div>
        </div>
      </div>

      {panel === 'cases' && (
        <Dialog file="case-board/" title="Pick a case" onClose={() => setPanel(null)}>
          <CasePicker onPick={(id) => { setCurrentCase(id); setPanel(null); }} />
        </Dialog>
      )}
      {panel === 'locker' && (
        <Dialog file="evidence-locker.sha256" title={`Evidence for ${currentCase}`} onClose={() => setPanel(null)}>
          <Locker id={currentCase} />
        </Dialog>
      )}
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

function Locker({ id }) {
  const { update } = useStory();
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <Resource from={found} what="the evidence">
      {(c) => <EvidenceChain caseId={id} evidence={c.evidence} onVerified={() => update(id, { verified: true })} />}
    </Resource>
  );
}
