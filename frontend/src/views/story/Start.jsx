import { useEffect, useRef, useState } from 'react';
import { createBrawl, MIN_WIDTH, TALL } from '../../story/pixel/brawl.js';
import PixelScene from '../../story/PixelScene.jsx';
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
      <PixelScene make={makeBrawl} />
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

const TEXT_SPACE = 396; // pixels kept free for the title and the blocks

/** Everyone else in the office poses for a photo behind him, and throws paper. */
function makeBrawl(page) {
  const { width, height, left } = page.getBoundingClientRect();
  const man = page.querySelector('.watcher');
  const small = width <= 860; // the man stands below the group, not beside it
  const room = small ? width - 28 : man.getBoundingClientRect().left - left;
  const dot = Math.max(1, Math.min(Math.floor(room / MIN_WIDTH), small ? 2 : Math.floor((height - TEXT_SPACE) / TALL)));
  const w = Math.ceil(width / dot);
  const h = Math.ceil(height / dot);
  return { dot, w, h, ...createBrawl(w, h, Math.floor(room / dot), small ? h - Math.ceil(man.offsetHeight / dot) : h) };
}

// What the eyes do, over and over: [eyes, look, milliseconds]. He stares straight at us.
const LOOP = [
  ['open', 0, 3200], ['half', 0, 70], ['closed', 0, 120], ['half', 0, 70],
  ['open', 0, 1800], ['half', 0, 900], ['open', 0, 2400], ['half', 0, 60], ['closed', 0, 110],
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
