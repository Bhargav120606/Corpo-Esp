import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNav } from '../../nav.js';
import {
  atGoal, buildReply, checkCode, FROM_BRANCH, getMission, makeMaze, MESSAGE, messageMatches,
  REPLY_LEAD, REPLY_SUBJECT, setStage, step, subscribeMission, TO_BRANCH,
} from '../../story/pamMission.js';
import { funnyReply } from '../../story/funnyReplies.js';
import { useTypewriter } from '../../story/useTypewriter.js';
import '../../styles/pam.css';

const CELL = 40;
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const SUBJECT = 'Q3 price plan: access code';
const ACCOUNT = 'pam.beesly@dundermifflin.example';
const TO_ADDRESS = 'datadesk@harlow.dundermifflin.example';

/** Send Message: a small secure-mail client. Write the message, take it through the network, then decrypt the reply. */
export default function SendMessage() {
  const mission = useSyncExternalStore(subscribeMission, getMission);
  const stage = mission?.stage;

  // Opening the app moves the story on: from "go and send it" to writing, and from "a reply came" to reading.
  // A window that was already open when the reply came shows a "new message" note instead, so the badge is noticed.
  useEffect(() => {
    const now = getMission()?.stage;
    if (now === 'guide') setStage('compose');
    if (now === 'arrived') setStage('decode');
  }, []);
  useEffect(() => {
    if (stage === 'guide') setStage('compose');
  }, [stage]);

  if (!mission || ['webcam', 'cutscene'].includes(stage)) {
    return <Shell><p className="sm-muted">There is nothing to send yet. Start Checkpoint 3 from the home page.</p></Shell>;
  }

  let view;
  if (stage === 'guide' || stage === 'compose') view = <Compose />;
  else if (stage === 'maze') view = <Maze seed={mission.seed} />;
  else if (stage === 'sent') view = <Sent />;
  else if (stage === 'arrived') view = <Arrived />;
  else view = <Reply seed={mission.seed} done={stage === 'done'} />;
  return <Shell>{view}</Shell>;
}

/** The frame: just the mail window, with the page centred. */
function Shell({ children }) {
  return <div className="sm-app"><section className="sm-main"><div className="sm-center">{children}</div></section></div>;
}

function Route() {
  return <p className="sm-route"><b>{FROM_BRANCH.short}</b><span aria-hidden="true">&rarr;</span><b>{TO_BRANCH.short}</b></p>;
}

function Field({ label, children }) {
  return <div className="sm-field"><span>{label}</span><div>{children}</div></div>;
}

function Compose() {
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);

  function send(e) {
    e.preventDefault();
    if (messageMatches(text)) setStage('maze');
    else setWrong(true);
  }

  return (
    <form className="sm-card" onSubmit={send}>
      <h3>New message</h3>
      <Field label="From">{ACCOUNT}</Field>
      <Field label="To"><span className="sm-chip">{TO_BRANCH.name}</span> <small>{TO_ADDRESS}</small></Field>
      <Field label="Subject">{SUBJECT}</Field>
      <p className="sm-quote"><b>Michael said:</b> &ldquo;{MESSAGE}&rdquo;</p>
      <input className="sm-input" value={text} autoFocus aria-label="Message" placeholder="Type the message, then press Enter"
        onChange={(e) => { setText(e.target.value); setWrong(false); }} />
      {wrong && <p className="sm-bad" role="alert">That is not what Michael asked for. Type his message.</p>}
      <div className="sm-actions">
        <button type="submit" className="sm-primary" disabled={!text.trim()}>Send</button>
        <span className="sm-muted">or press Enter</span>
      </div>
    </form>
  );
}

// The maze is drawn as a little spaceship: dark hull, lit corridors, a few rooms, relay stations to pass, and a crewmate carrying the message.
const rounded = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

function drawShip(ctx, maze, pos, trail) {
  const { cols, rows, open, rooms, relays } = maze;
  const W = cols * CELL;
  const H = rows * CELL;
  ctx.fillStyle = '#0a0e1f';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i += 1) { // stars, fixed per size so they do not flicker
    const sx = (i * 977 + 131) % W;
    const sy = (i * 619 + 47) % H;
    ctx.fillStyle = i % 5 === 0 ? '#9fb0ff' : '#3a4373';
    ctx.fillRect(sx, sy, 2, 2);
  }
  const GAP = 11; // wall thickness on each side of a corridor
  const lit = (x, y) => trail.has(`${x},${y}`);
  const passages = (fill, grow, mode) => {
    ctx.fillStyle = fill;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const o = open[y * cols + x];
        const px = x * CELL + GAP - grow;
        const py = y * CELL + GAP - grow;
        const size = CELL - GAP * 2 + grow * 2;
        const on = mode === 'trail' ? lit(x, y) : true;
        if (!on) continue;
        ctx.fillRect(px, py, size, size);
        if (o & 2 && (mode !== 'trail' || lit(x + 1, y))) ctx.fillRect(px, py, size + CELL, size);
        if (o & 4 && (mode !== 'trail' || lit(x, y + 1))) ctx.fillRect(px, py, size, size + CELL);
      }
    }
  };
  passages('#6f7fc4', 3); // hull edge
  passages('#222c52', 0); // floor
  rooms.forEach(([rx, ry]) => { // 2x2 rooms
    rounded(ctx, rx * CELL + 4, ry * CELL + 4, CELL * 2 - 8, CELL * 2 - 8, 8);
    ctx.fillStyle = '#6f7fc4'; ctx.fill();
    rounded(ctx, rx * CELL + 7, ry * CELL + 7, CELL * 2 - 14, CELL * 2 - 14, 6);
    ctx.fillStyle = '#2d3a6c'; ctx.fill();
    ctx.fillStyle = '#3d4d88';
    ctx.fillRect(rx * CELL + 16, ry * CELL + 16, CELL * 2 - 32, CELL * 2 - 32);
  });
  ctx.globalAlpha = 0.55;
  passages('#4fd8ff', -2, 'trail'); // where the message has already travelled
  ctx.globalAlpha = 1;

  relays.forEach(([x, y]) => { // relay stations, like task markers
    const cx = x * CELL + CELL / 2;
    const cy = y * CELL + CELL / 2;
    const done = lit(x, y);
    ctx.fillStyle = done ? '#3fd47a' : '#f2c230';
    ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx, cy + 9); ctx.lineTo(cx - 9, cy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0a0e1f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0a0e1f'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(done ? '\u2713' : '!', cx, cy + 4);
  });

  const pad = (cell, text, colour, glow) => {
    const [x, y] = cell;
    ctx.shadowColor = glow; ctx.shadowBlur = 14;
    rounded(ctx, x * CELL + 5, y * CELL + 5, CELL - 10, CELL - 10, 7);
    ctx.fillStyle = colour; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e9eeff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(text, x * CELL + CELL / 2, y * CELL + CELL / 2 + 4);
  };
  pad(maze.start, 'HQ', '#3b45c9', '#7f8cff');
  pad(maze.goal, 'BR', '#17874a', '#5dffa0');
  crewmate(ctx, pos[0] * CELL + CELL / 2, pos[1] * CELL + CELL / 2);
}

function crewmate(ctx, cx, cy) { // a small bean with a visor, holding the message
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 12, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c2517a'; rounded(ctx, cx - 13, cy - 4, 6, 12, 3); ctx.fill(); // backpack
  ctx.fillStyle = '#e86a9b'; rounded(ctx, cx - 9, cy - 12, 18, 24, 8); ctx.fill(); // body
  ctx.strokeStyle = '#0a0e1f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#9be8ff'; rounded(ctx, cx - 1, cy - 8, 11, 8, 4); ctx.fill(); // visor
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(cx + 3, cy - 6, 4, 2);
  ctx.fillStyle = '#f2c230'; ctx.fillRect(cx - 5, cy + 2, 10, 7); // the envelope
  ctx.strokeStyle = '#0a0e1f'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 5, cy + 2, 10, 7);
  ctx.beginPath(); ctx.moveTo(cx - 5, cy + 2); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx + 5, cy + 2); ctx.stroke();
}

function Maze({ seed }) {
  const { active } = useNav();
  const maze = useRef(makeMaze(seed)).current;
  const [pos, setPos] = useState(maze.start);
  const [trail, setTrail] = useState(() => new Set([maze.start.join(',')]));
  const canvas = useRef(null);

  const move = (dir) => setPos((here) => step(maze, here, dir));

  useEffect(() => {
    setTrail((old) => (old.has(pos.join(',')) ? old : new Set(old).add(pos.join(','))));
    if (atGoal(maze, pos)) setStage('sent');
  }, [maze, pos]);

  useEffect(() => {
    if (!active) return undefined;
    const key = (e) => {
      const dir = KEYS[e.code];
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [active]);

  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    drawShip(ctx, maze, pos, trail);
  }, [maze, pos, trail]);

  return (
    <div className="sm-card">
      <h3>Delivering your message</h3>
      <Route />
      <p className="sm-muted">Guide the message from the {FROM_BRANCH.short} (HQ) to the {TO_BRANCH.short} (BR), passing the relay stations if you can. Arrow keys or W A S D.</p>
      <div className="sm-maze-wrap">
        <canvas ref={canvas} className="sm-maze" width={maze.cols * CELL} height={maze.rows * CELL} tabIndex={0} aria-label="Maze. Use the arrow keys to move the message." />
        <div className="sm-side-info">
          <p className="sm-stat"><b>{trail.size}</b> {trail.size === 1 ? "corridor" : "corridors"} explored<br /><b>{maze.relays.filter(([x, y]) => trail.has(`${x},${y}`)).length}/{maze.relays.length}</b> relays reached</p>
          <div className="sm-pad" aria-label="Move">
            {['up', 'left', 'down', 'right'].map((d) => <button key={d} type="button" className={d} onClick={() => move(d)} aria-label={d}>{{ up: '▲', left: '◀', down: '▼', right: '▶' }[d]}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function Sent() {
  return (
    <div className="sm-card">
      <h3>Message sent</h3>
      <Route />
      <ul className="sm-receipt">
        <li className="ok">Encrypted with the branch key</li>
        <li className="ok">Passed through the relay servers</li>
        <li className="ok">Delivered to the {TO_BRANCH.name}</li>
        <li className="wait">Waiting for their reply<span className="sm-dots" aria-hidden="true" /></li>
      </ul>
    </div>
  );
}

function Arrived() {
  return (
    <div className="sm-card">
      <h3>1 new message</h3>
      <Route />
      <p className="sm-good">The {TO_BRANCH.short} replied.</p>
      <div className="sm-actions"><button type="button" className="sm-primary" onClick={() => setStage('decode')}>Read the new message</button></div>
    </div>
  );
}

function Reply({ seed, done }) {
  const { plain, encoded, chart } = buildReply(seed);
  const tiles = useRef([]);
  const [letters, setLetters] = useState(['', '', '', '']);
  const [wrong, setWrong] = useState(false);

  function submit(e) {
    e.preventDefault();
    if (checkCode(seed, letters.join(''))) setStage('done');
    else setWrong(true);
  }

  function type(i, value) {
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
    setWrong(false);
    setLetters((old) => old.map((x, j) => (j === i ? letter : x)));
    if (letter && i < 3) tiles.current[i + 1]?.focus();
  }

  return (
    <div className="sm-decode">
      <div className="sm-col">
        <article className="sm-card sm-mail">
          <header>
            <span className="sm-avatar" aria-hidden="true">H</span>
            <div><b>{TO_BRANCH.name}</b><small>to {ACCOUNT}</small></div>
            <span className="sm-badge enc">Encrypted</span>
          </header>
          <h3>{REPLY_SUBJECT}</h3>
          <p>{REPLY_LEAD}</p>
          <p className="sm-code" aria-label={`Coded message ${[...encoded].join(' ')}`}>{[...encoded].map((c, i) => <span key={i}>{c}</span>)}</p>
          <small className="sm-muted">Use the guidebook to turn each coded letter into the real one.</small>
        </article>

        {done ? <Decrypted seed={seed} plain={plain} /> : (
          <form className="sm-card" onSubmit={submit}>
            <h3>Decode</h3>
            <div className="sm-tiles">
              {[...encoded].map((c, i) => (
                <label key={i}>
                  <span>{c}</span>
                  <input ref={(el) => { tiles.current[i] = el; }} value={letters[i]} maxLength={2} aria-label={`Real letter for ${c}`} onChange={(e) => type(i, e.target.value)} />
                </label>
              ))}
              <button type="submit" className="sm-primary" disabled={letters.some((l) => !l)}>Decrypt</button>
            </div>
            {wrong && <p className="sm-bad" role="alert">Those letters do not match. Check each one in the guidebook.</p>}
          </form>
        )}
      </div>

      <aside className="sm-card sm-book" aria-label="Guidebook">
        <h3>Cipher guidebook</h3>
        <p className="sm-muted">Coded letter &rarr; real letter</p>
        <div className="sm-chart">
          {Object.keys(chart).sort().map((k) => <span key={k}><b>{k}</b>&rarr;{chart[k]}</span>)}
        </div>
      </aside>
    </div>
  );
}

/** The decoded code, and a funny note from the other branch (different each run). */
function Decrypted({ seed, plain }) {
  const card = useRef(null);
  const text = funnyReply(seed, plain);
  const [shown, finished] = useTypewriter(text, { speed: 14, active: true });

  useEffect(() => { card.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, []);

  return (
    <article ref={card} className="sm-card sm-decrypted" aria-live="polite">
      <header>
        <span className="sm-badge ok">Decrypted</span>
        <b>Access code {plain}</b>
        <span className="sm-badge lib">New message</span>
      </header>
      <p className="sm-body" aria-hidden="true">{shown}{!finished && <span className="cursor" />}</p>
      <p className="sr-only">{text}</p>
    </article>
  );
}
