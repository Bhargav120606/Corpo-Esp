import { useState } from 'react';
import { formatDay, formatTime } from '../../format.js';
import PEOPLE from '../../story/paperCut.json';
import PersonList from '../../story/PersonList.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import '../../styles/papercut.css';

const DAY = formatDay(PEOPLE[0].logs[0].time);

/** The computer of problem statement 1: pick a person and read what they did, and when. */
export default function Logs() {
  const [personId, setPersonId] = useState(null);
  const person = PEOPLE.find((p) => p.id === personId);
  return (
    <StoryShell title="Computer logs">
      <div className="pc-top">
        <p>{person ? `What ${person.name} did on ${DAY}.` : 'Pick a person to see their logs.'}</p>
        <a className="button" href="#/office">&lt; Back to office</a>
      </div>
      <div className="logs">
        <PersonList people={PEOPLE} picked={personId} onPick={setPersonId} />
        <div className="logs-screen" aria-live="polite">
          {person ? (
            <table>
              <thead><tr><th scope="col">Time</th><th scope="col">Type</th><th scope="col">What happened</th></tr></thead>
              <tbody>
                {person.logs.map((l) => <tr key={l.id}><td>{formatTime(l.time).slice(0, 5)}</td><td>{l.kind}</td><td>{l.text}</td></tr>)}
              </tbody>
            </table>
          ) : <p>No person picked yet.</p>}
        </div>
      </div>
    </StoryShell>
  );
}
