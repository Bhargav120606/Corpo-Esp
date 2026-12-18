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
  else if (stage === 'maze') view = <Maze />;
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

// The maze is a cartoon pool: blue water floor, chunky purple walls with a dark front face, thick outlines.
// It is drawn at twice the size so it stays sharp on every screen.
const SCALE = 2;
const PAD = 12; // room around the maze for the outer wall
const DEPTH = 9; // how tall the walls look
const mapSize = (maze) => [maze.cols * CELL + PAD * 2, maze.rows * CELL + PAD * 2 + DEPTH];
const rounded = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const C = { water: '#5fcde6', waterDeep: '#49bcd9', pool: '#7fdcf0', foam: '#e6fbff', top: '#8b92de', face: '#4d52a3', line: '#23275a', hq: '#3b5bdb', br: '#2f9e5b', relay: '#f59f1a' };

function drawMap(ctx, maze, pos, trail) {
  const { cols, rows, open, rooms } = maze;
  const [LW, LH] = mapSize(maze);
  const mid = (x, y) => [x * CELL + CELL / 2, y * CELL + CELL / 2];
  const lit = (x, y) => trail.has(`${x},${y}`);
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = C.water;
  ctx.fillRect(0, 0, LW, LH);
  ctx.translate(PAD, PAD);

  ctx.strokeStyle = C.waterDeep; ctx.lineWidth = 2; // a few ripples on the water
  for (let i = 0; i < cols * rows * 0.35; i += 1) {
    const rx = ((i * 7919) % (cols * CELL - 20)) + 10;
    const ry = ((i * 104729) % (rows * CELL - 20)) + 10;
    ctx.beginPath(); ctx.ellipse(rx, ry, 9 + (i % 3) * 3, 5 + (i % 3) * 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  rooms.forEach(([rx, ry]) => { // the three big pools
    rounded(ctx, rx * CELL + 4, ry * CELL + 4, CELL * 2 - 8, CELL * 2 - 8, 16); ctx.fillStyle = C.pool; ctx.fill();
    ctx.strokeStyle = C.foam; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
    rounded(ctx, rx * CELL + 12, ry * CELL + 12, CELL * 2 - 24, CELL * 2 - 24, 10); ctx.stroke();
    ctx.setLineDash([]);
  });
  // The route taken: a trail of foam.
  ctx.strokeStyle = C.foam; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!lit(x, y)) continue;
      const [cx, cy] = mid(x, y);
      ctx.moveTo(cx, cy); ctx.lineTo(cx, cy);
      if (open[y * cols + x] & 2 && lit(x + 1, y)) { ctx.moveTo(cx, cy); ctx.lineTo(cx + CELL, cy); }
      if (open[y * cols + x] & 4 && lit(x, y + 1)) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + CELL); }
    }
  }
  ctx.stroke();

  // Walls: every wall segment, plus the outer frame.
  const walls = new Path2D();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const o = open[y * cols + x];
      if (x < cols - 1 && !(o & 2)) { walls.moveTo((x + 1) * CELL, y * CELL); walls.lineTo((x + 1) * CELL, (y + 1) * CELL); }
      if (y < rows - 1 && !(o & 4)) { walls.moveTo(x * CELL, (y + 1) * CELL); walls.lineTo((x + 1) * CELL, (y + 1) * CELL); }
    }
  }
  walls.rect(0, 0, cols * CELL, rows * CELL);
  const T = 13;
  ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  const pass = (dy, outer, inner) => {
    ctx.save(); ctx.translate(0, dy);
    ctx.lineWidth = T + 5; ctx.strokeStyle = C.line; ctx.stroke(walls);
    ctx.lineWidth = T; ctx.strokeStyle = outer; ctx.stroke(walls);
    if (inner) { ctx.lineWidth = T - 5; ctx.strokeStyle = inner; ctx.stroke(walls); } // a lighter top edge
    ctx.restore();
  };
  pass(DEPTH, C.face); // the dark front faces first,
  pass(0, C.top, '#a3a9ec'); // then the lit tops over them

  const node = (cell, text, colour) => { // the two branch offices
    const [cx, cy] = mid(cell[0], cell[1]);
    rounded(ctx, cx - 15, cy - 15, 30, 30, 8); ctx.fillStyle = colour; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 4);
  };
  node(maze.start, 'HQ', C.hq);
  node(maze.goal, 'BR', C.br);
  packet(ctx, ...mid(pos[0], pos[1]));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function packet(ctx, cx, cy) { // the message: a yellow envelope floating on the water
  ctx.fillStyle = 'rgba(35, 39, 90, 0.25)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 12, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
  rounded(ctx, cx - 13, cy - 9, 26, 19, 3); ctx.fillStyle = '#ffd43b'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = C.line; ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 12, cy - 8); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx + 12, cy - 8); ctx.stroke();
  ctx.fillStyle = '#e8590c'; ctx.beginPath(); ctx.arc(cx, cy + 2, 2.5, 0, Math.PI * 2); ctx.fill(); // the seal
}

function Maze() {
  const { active } = useNav();
  // A new random maze every time the game is opened: a different size, start corner, halls and paths.
  const [maze] = useState(() => makeMaze(crypto.getRandomValues(new Uint32Array(1))[0]));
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
    drawMap(ctx, maze, pos, trail);
  }, [maze, pos, trail]);

  return (
    <div className="sm-card">
      <h3>Delivering your message</h3>
      <Route />
      <p className="sm-muted">Route the message from the {FROM_BRANCH.short} (HQ) to the {TO_BRANCH.short} (BR). Use the arrow keys or W A S D.</p>
      <div className="sm-maze-wrap">
        <canvas ref={canvas} className="sm-maze" width={mapSize(maze)[0] * SCALE} height={mapSize(maze)[1] * SCALE} style={{ width: mapSize(maze)[0] }} tabIndex={0} aria-label="Maze. Use the arrow keys to move the message." />
        <div className="sm-side-info">
          <div className="sm-stats">
            <div><b>{trail.size}</b><span>{trail.size === 1 ? 'path' : 'paths'} explored</span></div>
          </div>
          <ul className="sm-legend" aria-label="Map key">
            <li><i className="hq" />HQ, where it starts</li>
            <li><i className="br" />Branch, where it must arrive</li>
          </ul>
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
