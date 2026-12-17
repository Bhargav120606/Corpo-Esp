import { useState } from 'react';
import { usePaged } from '../../components/ShowMore.jsx';
import { Resource } from '../../components/States.jsx';
import { useResource } from '../../DataContext.jsx';
import { headline, sourceLabel } from '../../format.js';
import { freeSpot } from '../../story/boardLayout.js';
import CallPanel from '../../story/CallPanel.jsx';
import CallResult from '../../story/CallResult.jsx';
import { useStory } from '../../story/StoryContext.jsx';
import { useOs } from '../OsContext.js';
import { WithCase } from './wrappers.jsx';

const BOARD = { w: 740, h: 520 };

/** The final call as a short note: what you rely on, then your verdict. */
export default function Notepad({ params }) {
  return <WithCase params={params}>{(id) => <Note id={id} />}</WithCase>;
}

function Note({ id }) {
  const found = useResource((api) => api.caseById(id), [id]);
  return <Resource from={found} what="your notes">{(c) => <Draft c={c} />}</Resource>;
}

function Draft({ c }) {
  const { progress, update } = useStory();
  const { open } = useOs();
  const mine = progress(c.case_id);
  const [shown, setShown] = useState(null);
  const { visible, more } = usePaged(c.evidence, 15);
  const keyOf = (e) => `evidence:${e.evidence_id}`;
  const pinned = new Set(mine.pins.map((p) => p.key));

  // The same pins as on the corkboard, so both apps always agree.
  const toggle = (key) => update(c.case_id, (old) => (old.pins.some((p) => p.key === key)
    ? { pins: old.pins.filter((p) => p.key !== key), strings: old.strings.filter((s) => !s.includes(key)) }
    : { pins: [...old.pins, { key, ...freeSpot(BOARD, old.pins) }] }));

  function onResult(result) {
    setShown({ result, counted: mine.firstScore === null });
    update(c.case_id, (old) => ({ result, firstScore: old.firstScore ?? result.score }));
  }

  return (
    <div className="note">
      <div className="note-page">
        <h2>Final call</h2>
        <p>Case: <strong>{headline(c)}</strong></p>
        <p>I rely on this evidence:</p>
        <ul>
          {visible.map((e) => (
            <li key={e.evidence_id}>
              <label className="check">
                <input type="checkbox" checked={pinned.has(keyOf(e))} onChange={() => toggle(keyOf(e))} />
                <span>{e.evidence_id}, {sourceLabel(e.source)}: {e.summary}</span>
              </label>
            </li>
          ))}
        </ul>
        {more}
      </div>
      <div className="note-call" data-guide="call">
        <CallPanel caseId={c.case_id} people={c.persons_of_interest}
          evidenceIds={c.evidence.filter((e) => pinned.has(keyOf(e))).map((e) => e.evidence_id)}
          verified={mine.verified} interviewed={mine.interviewed} onVerify={() => open('locker', { id: c.case_id })} onResult={onResult} />
      </div>
      {shown && <CallResult caseId={c.case_id} {...shown} onClose={() => setShown(null)} />}
    </div>
  );
}
