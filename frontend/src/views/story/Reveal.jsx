import { useCallback, useEffect, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { getEmployeeBadge } from '../../demo/suspects.js';
import { boss, createBossRoom, POINT_AT, pointArm, SHOT } from '../../story/pixel/bossRoom.js';
import { toCanvas } from '../../story/pixel/grid.js';
import PixelScene from '../../story/PixelScene.jsx';
import { useTypewriter } from '../../story/useTypewriter.js';
import '../../styles/papercut.css';

const LETTER_MS = 34;
const TICK_MS = 80;
const READ_MS = 1400; // time to read a line after it is typed
const MICHAEL = { id: 'E001', name: 'Michael Scott' };

/** Who says the last line: Jim if he is there, else Dwight, else whoever else is at the table. */
function colleagueOf(cast, culpritId) {
  const others = cast.filter((p) => p.employee_id !== culpritId);
  return others.find((p) => p.employee_id === 'E003') ?? others.find((p) => p.employee_id === 'E002') ?? others[0];
}

/** The moments of the reveal, in order. */
export function revealShots(c, cast, culpritId) {
  const culprit = getEmployeeBadge(culpritId);
  const first = culprit.name.split(' ')[0];
  const mate = colleagueOf(cast, culpritId);
  const leak = c.case_id === 'CASE-001' ? ' to PaperPlex' : '';
  const shots = [
    { kind: 'boss', pose: 'folded', mood: 'angry', who: MICHAEL.name, text: `I have finally found out. One of you has been leaking our information${leak}.` },
    { kind: 'point', who: MICHAEL.name, text: 'And it is... YOU!', wait: 2400 },
    { kind: 'room', speaker: culpritId, mood: 'nervous', who: culprit.name, text: 'Me?!' },
    { kind: 'boss', pose: 'folded', mood: 'angry', who: MICHAEL.name, text: `Yes, you, ${first}. The logs do not lie.` },
    { kind: 'room', speaker: culpritId, mood: 'nervous', who: culprit.name, text: '...Okay. Fine. I am the spy.' },
    { kind: 'boss', pose: 'up', mood: 'angry', who: MICHAEL.name, text: 'And you are FIRED!' },
  ];
  if (mate) shots.push({ kind: 'room', speaker: mate.employee_id, mood: 'calm', who: getEmployeeBadge(mate.employee_id).name, text: 'Always expected this from you, bro.' });
  return shots;
}

/** The wrong call: Michael fires the person you named, they were innocent, and the real spy gets away. */
export function failShots(cast, pickedId) {
  const shots = [];
  if (pickedId && pickedId !== 'nobody') {
    const picked = getEmployeeBadge(pickedId);
    const mate = colleagueOf(cast, pickedId);
    shots.push(
      { kind: 'boss', pose: 'folded', mood: 'angry', who: MICHAEL.name, text: 'I have finally found out who has been leaking our information.' },
      { kind: 'point', who: MICHAEL.name, text: 'And it is... YOU!', wait: 2400 },
      { kind: 'room', speaker: pickedId, mood: 'nervous', who: picked.name, text: 'Me?! I was not even here that night. Check the logs!' },
    );
    if (mate) shots.push({ kind: 'room', speaker: mate.employee_id, mood: 'calm', who: getEmployeeBadge(mate.employee_id).name, text: `It is true, Michael. ${picked.name.split(' ')[0]} left at six. I saw it.` });
  } else {
    shots.push({ kind: 'boss', pose: 'folded', mood: 'worried', who: MICHAEL.name, text: 'So nobody here did it? Then who has been leaking our information?' });
  }
  shots.push(
    { kind: 'boss', pose: 'up', mood: 'worried', who: MICHAEL.name, text: 'Oh no. Oh no, no, no. The real spy is gone, and they took everything with them.' },
    { kind: 'boss', pose: 'slam', mood: 'angry', who: MICHAEL.name, text: 'This is going on your permanent record. Now get back to work. We still have a branch to save!' },
  );
  return shots;
}

/**
 * The end of the case, played as a cutscene: Michael names the culprit and points,
 * everyone in the room turns, and the culprit is fired. A click, Space or Enter goes on.
 */
export default function Reveal({ c, cast, culpritId, onDone, shots: given, label = 'The culprit is named' }) {
  const shots = useRef(given ?? revealShots(c, cast, culpritId)).current;
  const [step, setStep] = useState(0);
  const shot = shots[step];
  const [text, done] = useTypewriter(shot.text, { speed: LETTER_MS });
  const last = step === shots.length - 1;

  const next = useCallback(() => {
    if (last) onDone();
    else setStep((n) => n + 1);
  }, [last, onDone]);

  useEffect(() => {
    const timer = setTimeout(next, shot.wait ?? shot.text.length * LETTER_MS + READ_MS);
    const onKey = (e) => {
      if (e.repeat || e.target.closest?.('a, button') || ![' ', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      next();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [shot, next]);

  return (
    <section className={`reveal reveal-${shot.kind}`} onClick={next} aria-label={label}>
      {shot.kind === 'boss' && <BossShot key={step} shot={shot} />}
      {shot.kind === 'point' && <PointShot />}
      {shot.kind === 'room' && <RoomShot cast={cast} culpritId={culpritId} shot={shot} />}
      <div className={`cut-line reveal-line ${shot.kind === 'point' ? 'is-loud' : ''}`}>
        <strong>{shot.who}</strong>
        <p aria-hidden="true">{text}{!done && <span className="cursor" />}</p>
        <p className="sr-only" aria-live="polite">{shot.text}</p>
      </div>
      <button type="button" className="button reveal-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip ▸</button>
    </section>
  );
}

/** Michael in his office, as in the opening cutscene. */
function BossShot({ shot }) {
  const make = useCallback((page) => {
    const { width, height } = page.getBoundingClientRect();
    const dot = Math.max(2, Math.floor(Math.min(width / SHOT.w, height / SHOT.h)));
    const w = Math.ceil(width / dot);
    const h = Math.ceil(height / dot);
    return { dot, w, h, ...createBossRoom(w, h, { ...shot, talk: Math.round((shot.text.length * LETTER_MS) / TICK_MS) }) };
  }, [shot]);
  return <PixelScene make={make} />;
}

/** The big moment: he throws his arm out and points, with speed lines behind him. */
function PointShot() {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.drawImage(toCanvas(boss({ mood: 'angry', mouth: 2 })), 0, 0);
    ctx.drawImage(toCanvas(pointArm()), POINT_AT.x, POINT_AT.y);
  }, []);
  return (
    <div className="reveal-point-stage" aria-hidden="true">
      <span className="reveal-lines" />
      <canvas ref={ref} className="reveal-michael" width={POINT_AT.x + 156} height={170} />
      <span className="reveal-you">YOU!</span>
      <span className="reveal-flash" />
    </div>
  );
}

/** Everyone in the room, Michael on the left. The one speaking steps forward. */
function RoomShot({ cast, culpritId, shot }) {
  const people = [{ employee_id: MICHAEL.id }, ...cast];
  return (
    <div className="reveal-room" aria-hidden="true">
      <span className="blinds blinds-left" />
      <span className="blinds blinds-right" />
      <ul className="reveal-people">
        {people.map((p) => {
          const id = p.employee_id;
          const speaking = id === shot.speaker;
          const mood = speaking ? shot.mood : id === culpritId ? 'nervous' : id === MICHAEL.id ? 'angry' : 'calm';
          return (
            <li key={id} className={`${speaking ? 'is-speaking' : ''} ${id === culpritId ? 'is-culprit' : ''}`}>
              <Avatar id={id} mood={mood} size={170} detailed bare />
              <span>{id === MICHAEL.id ? 'Michael' : getEmployeeBadge(id).name.split(' ')[0]}</span>
            </li>
          );
        })}
      </ul>
      <div className="coffee-table reveal-table"><span className="mug mug-1" /><span className="mug mug-2" /><span className="mug mug-3" /></div>
    </div>
  );
}
