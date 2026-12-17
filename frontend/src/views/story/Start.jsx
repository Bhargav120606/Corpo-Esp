import { CAR, createStakeout } from '../../story/pixel/stakeout.js';
import PixelScene from '../../story/PixelScene.jsx';
import '../../styles/start.css';

// To open a new problem statement, give it a name, a topic and an address.
const PROBLEMS = [
  { name: 'Operation Paper Cut', topic: 'Who leaked the price plan?', href: '#/cutscene' },
  { name: 'The Fake Helpdesk', topic: 'Who sent the phishing email?', href: '#/helpdesk' },
  { name: 'Classified', topic: 'Opens soon' },
  { name: 'Classified', topic: 'Opens soon' },
];

/** The first page: pick one of four problem statements. */
export default function Start() {
  return (
    <main className="start">
      <PixelScene make={makeStakeout} />
      <div className="start-inner">
        <div className="start-title">
          <p className="start-kicker">Operation</p>
          <h1>Employee Espionage</h1>
        </div>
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

/** Two men in a parked car fill the page. The blocks may cover a part of them. */
function makeStakeout(page) {
  const { width, height } = page.getBoundingClientRect();
  const small = width <= 860; // the men sit below the blocks, not behind them
  const dot = small ? Math.max(3, Math.ceil(width / (CAR.w - CAR.people))) : Math.ceil(Math.max(width / CAR.w, height / 116));
  const w = Math.ceil(width / dot);
  const h = Math.ceil(height / dot);
  return { dot, w, h, ...createStakeout(w, h, small ? -CAR.people : 0, small ? h - CAR.h : Math.max(0, h - 110)) };
}
