import db from '../../localDb.js';
import { CAR, createStakeout } from '../../story/pixel/stakeout.js';
import { startMission } from '../../story/pamMission.js';
import PixelScene from '../../story/PixelScene.jsx';
import '../../styles/start.css';

// To open a new problem statement, give it a name, a topic and an address.
const PROBLEMS = [
  { name: 'Operation Paper Cut', topic: 'Who leaked the price plan?', href: '#/cutscene' },
  { name: 'The Fake Helpdesk', topic: 'Who sent the phishing email?', href: '#/helpdesk' },
  { name: 'Mystery Spy', topic: 'Catch a random undercover mole', href: '#/pam', onOpen: () => startMission() },
  { name: 'The Insider Threat & Corporate Vault', topic: 'Catch the leak, lock the vault', href: '#/vault' },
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
          {PROBLEMS.map(({ name, topic, href, onOpen }, i) => {
            const Block = href ? 'a' : 'div';
            return (
              <li key={i}>
                <Block className={`start-block ${href ? '' : 'locked'}`} href={href} onClick={onOpen}>
                  <span>Checkpoint {i + 1}</span>
                  <strong>{name}</strong>
                  <span>{topic}</span>
                </Block>
              </li>
            );
          })}
        </ol>
        {db.tables().length > 0 && (
          <button type="button" className="start-reset" onClick={startOver}>Start over (forget the saved game)</button>
        )}
      </div>
      <aside
        aria-label="SDG Alignment"
        style={{
          position: 'fixed',
          left: '14px',
          bottom: '14px',
          zIndex: 20,
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
        }}
      >
        <PixelSdg src="/sdg/sdg9.webp" alt="SDG 9: Industry, Innovation and Infrastructure" />
        <PixelSdg src="/sdg/sdg12.webp" alt="SDG 12: Responsible Consumption and Production" />
        <PixelSdg src="/sdg/sdg16.webp" alt="SDG 16: Peace, Justice and Strong Institutions" />
      </aside>
    </main>
  );
}

/** The game is saved in the browser's local database. This wipes it, so everything plays again from the start. */
function startOver() {
  if (!window.confirm('Start over? This forgets your saved game: cases, chats, mails read and links checked.')) return;
  db.reset();
  try { // the opening cutscenes and the INVESTIGATION screen play again too
    [
      'branch_shield_cutscene_seen',
      'branch_shield_briefed',
      'branch_shield_helpdesk_film_seen',
      'branch_shield_os_intro_seen',
      'branch_shield_mail_read',
      'branch_shield_mail_spam',
    ].forEach((k) => window.sessionStorage.removeItem(k));
  } catch { /* storage is blocked: nothing was kept */ }
  window.location.reload();
}

function PixelSdg({ src, alt }) {
  return (
    <img
      src={src}
      alt={alt}
      title={alt}
      style={{
        width: '104px',
        height: '104px',
        objectFit: 'cover',
        imageRendering: 'pixelated',
        border: '3px solid #181825',
        boxShadow: '4px 4px 0 #181825',
        display: 'block',
      }}
    />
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
