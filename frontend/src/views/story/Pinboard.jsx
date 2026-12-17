import { useLayoutEffect, useRef, useState } from 'react';
import { formatMoment } from '../../format.js';
import PEOPLE from '../../story/paperCut.json';
import PersonList from '../../story/PersonList.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import '../../styles/papercut.css';

/** The corkboard of problem statement 1: pick a person, then pick one of their emails. */
export default function Pinboard() {
  const [personId, setPersonId] = useState(null);
  const [mailId, setMailId] = useState(null);
  const person = PEOPLE.find((p) => p.id === personId);
  const mail = person?.emails.find((m) => m.id === mailId);

  function pick(id) {
    setPersonId(id);
    setMailId(null);
  }

  return (
    <StoryShell title="Corkboard">
      <div className="pc-top">
        <p>{person ? 'Now pick an email.' : 'Pick a person to see their emails.'}</p>
        <a className="button" href="#/office">&lt; Back to office</a>
      </div>
      <div className="pin">
        <PersonList people={PEOPLE} picked={personId} onPick={pick} />
        <div className="pin-mails">
          {person?.emails.map((m) => (
            <button key={m.id} type="button" className="pin-mail" aria-pressed={m.id === mailId} onClick={() => setMailId(m.id)}>
              <span>{m.sent ? 'Sent' : 'Received'}, {formatMoment(m.time)}</span>
              <strong>{m.subject}</strong>
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {mail && (
            <article className="pin-open">
              <h2>{mail.subject}</h2>
              <dl>
                <dt>From</dt><dd>{mail.sent ? person.name : mail.address}</dd>
                <dt>To</dt><dd>{mail.sent ? mail.address : person.name}</dd>
                <dt>Time</dt><dd>{formatMoment(mail.time)}</dd>
                {mail.file && <><dt>File</dt><dd>{mail.file}</dd></>}
              </dl>
              <p>{mail.text}</p>
            </article>
          )}
        </div>
        <RedString deps={[personId, mailId]} />
      </div>
    </StoryShell>
  );
}

/** Red string from the person to the email and on to the open letter. */
function RedString({ deps }) {
  const ref = useRef(null);
  const [points, setPoints] = useState('');
  useLayoutEffect(() => {
    const box = ref.current.parentElement;
    const measure = () => {
      const from = ref.current.getBoundingClientRect();
      const pin = (selector, side) => {
        const r = box.querySelector(selector)?.getBoundingClientRect();
        return r && `${Math.round((side === 'right' ? r.right - 10 : r.left + 10) - from.left)},${Math.round(r.top + 14 - from.top)}`;
      };
      const path = [pin('.pick[aria-pressed=true]', 'right'), pin('.pin-mail[aria-pressed=true]', 'left'), pin('.pin-mail[aria-pressed=true]', 'right'), pin('.pin-open', 'left')];
      setPoints(path.every(Boolean) ? path.join(' ') : '');
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, deps);
  return <svg className="pin-string" ref={ref} aria-hidden="true">{points && <polyline points={points} />}{points && points.split(' ').map((p) => <circle key={p} cx={p.split(',')[0]} cy={p.split(',')[1]} r="5" />)}</svg>;
}
