import { useState } from 'react';
import { formatDay, formatMoment, formatTime } from '../../format.js';
import BossGuide from '../../story/BossGuide.jsx';
import { computerGuide } from '../../story/guide.js';
import PEOPLE from '../../story/paperCut.json';
import PersonList from '../../story/PersonList.jsx';
import { addChecked, getChecked } from '../../story/problem.js';
import StoryShell from '../../story/StoryShell.jsx';
import '../../styles/papercut.css';

const DAY = formatDay(PEOPLE[0].logs[0].time);

/** The computer of problem statement 1: pick a person, read their logs, then their emails. */
export default function Logs() {
  const [personId, setPersonId] = useState(null);
  const [emailsOpen, setEmailsOpen] = useState(false);
  const [checked, setChecked] = useState(getChecked);
  const person = PEOPLE.find((p) => p.id === personId);
  const { text, point } = computerGuide({
    total: PEOPLE.length, checked: checked.length, name: person?.name.split(' ')[0], emailsOpen, isChecked: checked.includes(personId),
  });

  function pick(id) {
    setPersonId(id);
    setEmailsOpen(false);
  }
  function openEmails() {
    setEmailsOpen(true);
    setChecked(addChecked(personId));
  }

  return (
    <StoryShell title="Computer">
      <div className="pc-top">
        <p>{!person ? 'Pick a person.' : emailsOpen ? `Emails of ${person.name}` : `What ${person.name} did on ${DAY}`}</p>
        <a className={`button ${point === 'back' ? 'button-main pc-next' : ''}`} href="#/office">&lt; Back to office</a>
      </div>
      <div className="logs">
        <div className={point === 'people' && !person ? 'pc-next' : ''}>
          <PersonList people={PEOPLE} picked={personId} checked={checked} onPick={pick} />
        </div>
        <div className="logs-screen">
          {person && (
            <div className="logs-tabs" role="group" aria-label="What to read">
              <button type="button" aria-pressed={!emailsOpen} onClick={() => setEmailsOpen(false)}>Logs</button>
              <button type="button" aria-pressed={emailsOpen} className={point === 'emails' ? 'pc-next' : ''} onClick={openEmails}>Emails</button>
            </div>
          )}
          <div aria-live="polite">
            {!person && <p>No person picked yet.</p>}
            {person && !emailsOpen && <LogTable logs={person.logs} />}
            {person && emailsOpen && person.emails.map((m) => <Email key={m.id} mail={m} owner={person.name} />)}
          </div>
        </div>
        <BossGuide text={text} />
      </div>
    </StoryShell>
  );
}

const LogTable = ({ logs }) => (
  <table>
    <thead><tr><th scope="col">Time</th><th scope="col">Type</th><th scope="col">What happened</th></tr></thead>
    <tbody>{logs.map((l) => <tr key={l.id}><td>{formatTime(l.time).slice(0, 5)}</td><td>{l.kind}</td><td>{l.text}</td></tr>)}</tbody>
  </table>
);

const Email = ({ mail, owner }) => (
  <article className="logs-mail">
    <h2>{mail.subject}</h2>
    <p className="logs-mail-who"><span>{formatMoment(mail.time)}</span> From {mail.sent ? owner : mail.address} to {mail.sent ? mail.address : owner}</p>
    <p>{mail.text}</p>
    {mail.file && <p className="logs-mail-file">File: {mail.file}</p>}
  </article>
);
