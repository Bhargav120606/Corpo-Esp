import { useEffect, useRef, useState } from 'react';
import { toCanvas } from '../../story/pixel/grid.js';
import { FACE, suspiciousFace } from '../../story/pixel/suspiciousFace.js';
import '../../styles/start.css';

// To open a new problem statement, give it a name, a topic and an address.
const PROBLEMS = [
  { name: 'Operation Paper Cut', topic: 'Who leaked the price plan?', href: '#/intro' },
  { name: 'The Fake Helpdesk', topic: 'Who sent the phishing email?', href: '#/os' },
  { name: 'Classified', topic: 'Opens soon' },
  { name: 'Classified', topic: 'Opens soon' },
];

/** The first page: pick one of four problem statements. */
export default function Start() {
  return (
    <main className="start">
      <Watcher />
      <div className="start-inner">
        <p className="start-kicker">Operation</p>
        <h1>Employee Espionage</h1>
        <ol className="start-blocks">
          {PROBLEMS.map(({ name, topic, href }, i) => {
            const Block = href ? 'a' : 'div';
            return (
              <li key={i}>
                <Block className={`start-block ${href ? '' : 'locked'}`} href={href}>
                  <span>Problem statement {i + 1}</span>
                  <strong>{name}</strong>
                  <span>{topic}</span>
                </Block>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}

// What the eyes do, over and over: [eyes, look, milliseconds]
const LOOP = [
  ['open', 0, 2200], ['half', 0, 70], ['closed', 0, 130], ['half', 0, 70],
  ['open', -1, 1500], ['open', 0, 900], ['half', 0, 70], ['closed', 0, 110], ['half', 0, 60], ['open', 0, 160], ['closed', 0, 110],
  ['open', 1, 1300],
];

/** He watches, he blinks, he moves a little. */
function Watcher() {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  const [eyes, look, wait] = LOOP[at];

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, FACE.w, FACE.h);
    ctx.drawImage(toCanvas(suspiciousFace(eyes, look)), 0, 0);
  }, [eyes, look]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setTimeout(() => setAt((at + 1) % LOOP.length), wait);
    return () => clearTimeout(timer);
  }, [at, wait]);

  return <canvas ref={ref} className="watcher" width={FACE.w} height={FACE.h} aria-hidden="true" />;
}
