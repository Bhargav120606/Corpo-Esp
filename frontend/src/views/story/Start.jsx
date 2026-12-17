import { useEffect, useRef, useState } from 'react';
import { createBrawl, MIN_WIDTH, STRIP } from '../../story/pixel/brawl.js';
import { toCanvas } from '../../story/pixel/grid.js';
import { FACE, suspiciousFace } from '../../story/pixel/suspiciousFace.js';
import '../../styles/start.css';

// To open a new problem statement, give it a name, a topic and an address.
const PROBLEMS = [
  { name: 'Operation Paper Cut', topic: 'Who leaked the price plan?', href: '#/office' },
  { name: 'The Fake Helpdesk', topic: 'Who sent the phishing email?', href: '#/office' },
  { name: 'Classified', topic: 'Opens soon' },
  { name: 'Classified', topic: 'Opens soon' },
];

/** The first page: pick one of four problem statements. */
export default function Start() {
  return (
    <main className="start">
      <Brawl />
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

const TICK_MS = 80;
const TEXT_SPACE = 396; // pixels kept free for the title and the blocks

/** Everyone else in the office is fighting. The names are real text, so they stay easy to read. */
function Brawl() {
  const ref = useRef(null);
  const [scene, setScene] = useState(null);

  useEffect(() => {
    const page = ref.current.parentElement;
    const measure = () => {
      const { width, height, left } = page.getBoundingClientRect();
      const man = page.querySelector('.watcher');
      const small = width <= 860; // the man stands below the fight, not beside it
      const room = small ? width : man.getBoundingClientRect().left - left;
      const dot = Math.max(2, Math.min(Math.floor(room / (small ? MIN_WIDTH : 270)), small ? 3 : Math.floor((height - TEXT_SPACE) / STRIP)));
      const w = Math.ceil(width / dot);
      const h = Math.ceil(height / dot);
      setScene({ dot, w, h, ...createBrawl(w, h, Math.floor(room / dot), small ? h - Math.ceil(man.offsetHeight / dot) : h) });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!scene) return undefined;
    const canvas = ref.current.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let tick = 0;
    const draw = () => scene.draw(ctx, tick);
    draw();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => { tick += 1; draw(); }, TICK_MS);
    return () => clearInterval(timer);
  }, [scene]);

  return (
    <div className="brawl" ref={ref} aria-hidden="true">
      {scene && (
        <>
          <canvas width={scene.w} height={scene.h} style={{ width: scene.w * scene.dot, height: scene.h * scene.dot }} />
          {scene.people.flatMap(({ names, left, right, y }) => names.map((name, i) => (
            <span key={name} style={{ left: (i ? right : left) * scene.dot, top: (y + 1) * scene.dot }}>{name}</span>
          )))}
        </>
      )}
    </div>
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
