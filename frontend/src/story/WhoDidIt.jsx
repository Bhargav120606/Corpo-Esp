import { useState } from 'react';
import { Resource } from '../components/States.jsx';
import { useResource } from '../DataContext.jsx';
import { formatTime } from '../format.js';
import { ContinueButton } from './Campaign.jsx';
import Dialog from './Dialog.jsx';
import PersonList from './PersonList.jsx';
import { useStory } from './StoryContext.jsx';
import { CASE_ID, checkPick } from './whoDidIt.js';

/** The end of problem statement 1: pick one person and see if the logs agree. */
export default function WhoDidIt({ people, onClose }) {
  const found = useResource((api) => api.caseById(CASE_ID));
  return (
    <Dialog file="who-did-it.txt" title="Who did it?" onClose={onClose}>
      <Resource from={found} what="the case">{(c) => <Question c={c} people={people} />}</Resource>
    </Dialog>
  );
}

function Question({ c, people }) {
  const { update } = useStory();
  const [answer, setAnswer] = useState(null);

  function pick(id) {
    const next = checkPick(c, people, id);
    setAnswer({ ...next, id });
    update(CASE_ID, (old) => {
      if (!next.right) return { missed: true };
      const score = old.firstScore ?? (old.missed ? 50 : 100); // full points only on the first try
      return { firstScore: score, result: { outcome: 'case_solved', score, correct_verdict: 'accuse' } };
    });
  }

  return (
    <div className="who">
      {!answer?.right && <PersonList people={people} picked={answer?.id} onPick={pick} />}
      <div className="who-answer" aria-live="polite">
        {!answer && <p>Pick the person you think told PaperPlex our price.</p>}
        {answer && !answer.right && <p><strong>No.</strong> The logs do not point to {answer.name}. Look again and try another person.</p>}
        {answer?.right && (
          <>
            <p className="stamp stamp-valid">CASE SOLVED</p>
            <p>Yes. The logs point to <strong>{answer.name}</strong>:</p>
            <ul>{answer.clues.map((l) => <li key={l.id}><strong>{formatTime(l.time).slice(0, 5)}</strong> {l.text}</li>)}</ul>
            <p className="who-note">This is a lead for a person to check, not a final verdict.</p>
            <ContinueButton from={1} />
          </>
        )}
      </div>
    </div>
  );
}
