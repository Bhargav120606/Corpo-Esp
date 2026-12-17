import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import SourceIcon from '../components/SourceIcon.jsx';
import { usePaged } from '../components/ShowMore.jsx';
import { sourceLabel } from '../format.js';
import { CARD, clampTo, freeSpot, toggleString } from './boardLayout.js';

const DRAG_START = 5; // pixels before a press counts as a drag

const PIN_META = {
  person: { label: 'Person', symbol: '●' },
  quote: { label: 'Quote', symbol: '◆' },
  evidence: { label: 'Evidence', symbol: '■' },
  campaign: { label: 'Campaign', symbol: '▲' },
};

function tiltFor(key) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) & 0xff;
  return (((h % 9) - 4) * 0.35).toFixed(2);
}

/**
 * Drag cards from the tray to the board, move them, and link them with red string.
 * Every action also works with the keyboard: Enter pins a card, arrow keys move it.
 * `reveal` marks key evidence, and is only on once a call has been scored.
 */
export default function Corkboard({ items, pins, strings, onChange, reveal }) {
  const board = useRef(null);
  const [size, setSize] = useState({ w: 740, h: 520 });
  const [drag, setDrag] = useState(null); // { key, dx, dy, x, y, moved }
  const [from, setFrom] = useState(null); // card that a new string starts from
  const [kind, setKind] = useState(''); // tray filter
  const justDragged = useRef(false);
  const byKey = new Map(items.map((i) => [i.key, i]));
  const placed = pins.filter((p) => byKey.has(p.key)).map((p) => ({ ...p, ...clampTo(size, p) }));
  const where = new Map(placed.map((p) => [p.key, p]));
  const kindOf = (item) => (item.type === 'evidence' ? item.source : item.type);
  const kinds = [...new Set(items.map(kindOf))];
  const { visible: tray, more } = usePaged(items.filter((i) => !where.has(i.key) && (!kind || kindOf(i) === kind)), 30);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);

  const put = (key, spot) => onChange({ pins: [...placed.filter((p) => p.key !== key), { key, ...clampTo(size, spot) }], strings });
  const remove = (key) => {
    setFrom(null);
    onChange({ pins: placed.filter((p) => p.key !== key), strings: strings.filter((s) => !s.includes(key)) });
  };
  const link = (key) => {
    if (!from) { setFrom(key); return; }
    if (from !== key) onChange({ pins: placed, strings: toggleString(strings, from, key) });
    setFrom(null);
  };

  function startDrag(event, key) {
    if (event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    setDrag({ key, dx: Math.min(event.clientX - box.left, CARD.w - 10), dy: Math.min(event.clientY - box.top, CARD.h - 10), x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false });
  }

  // Follow the pointer anywhere on the page until it is released.
  const latest = useRef(null);
  latest.current = { drag, put };
  const active = Boolean(drag);
  useEffect(() => {
    if (!active) return undefined;
    const move = (e) => setDrag((d) => d && {
      ...d, x: e.clientX, y: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_START,
    });
    const end = (e) => {
      const { drag: d, put: place } = latest.current;
      const box = board.current.getBoundingClientRect();
      const inside = e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom;
      if (d?.moved && e.type === 'pointerup') {
        justDragged.current = true;
        setTimeout(() => { justDragged.current = false; }, 0); // swallow the click that follows a drag
        if (inside) place(d.key, { x: e.clientX - d.dx - box.left, y: e.clientY - d.dy - box.top });
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [active]);

  function nudge(event, pin) {
    const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
    if (event.target !== event.currentTarget) return;
    if (step) {
      event.preventDefault();
      onChange({ pins: placed.map((p) => (p.key === pin.key ? { ...p, ...clampTo(size, { x: p.x + step[0], y: p.y + step[1] }) } : p)), strings });
    } else if (event.key === 'Delete') remove(pin.key);
  }

  const boxNow = board.current?.getBoundingClientRect();
  const position = (key) => {
    const p = where.get(key);
    if (drag?.moved && drag.key === key && boxNow) return { x: drag.x - drag.dx - boxNow.left, y: drag.y - drag.dy - boxNow.top };
    return p;
  };
  const pinHead = (key) => { const p = position(key); return { x: p.x + CARD.w / 2, y: p.y + 2 }; };
  const ghost = drag?.moved && !where.has(drag.key) && byKey.get(drag.key);

  return (
    <>
      <div className="tray">
        <h2>Evidence tray</h2>
        <p className="tray-help">Drag a card to the board, or click it. Dotpins match each card type.</p>
        <div className="pin-legend" aria-label="Pin key">
          <span className="pin-tag pin-tag-person"><i aria-hidden="true">●</i>Person</span>
          <span className="pin-tag pin-tag-quote"><i aria-hidden="true">◆</i>Quote</span>
          <span className="pin-tag pin-tag-evidence"><i aria-hidden="true">■</i>Evidence</span>
        </div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter the tray">
          <option value="">Everything</option>
          {kinds.map((k) => <option key={k} value={k}>{{ person: 'People', quote: 'Quotes', campaign: 'Campaigns' }[k] ?? sourceLabel(k)}</option>)}
        </select>
        <ul>
          {tray.map((item) => (
            <li key={item.key}>
              <button type="button" className="tray-card" onPointerDown={(e) => startDrag(e, item.key)} onDragStart={(e) => e.preventDefault()}
                onClick={() => !justDragged.current && put(item.key, freeSpot(size, placed))}>
                <CardFace item={item} />
              </button>
            </li>
          ))}
        </ul>
        {!tray.length && <p>Nothing left to pin here.</p>}
        {more}
      </div>

      <div className="cork" ref={board} role="group" aria-label="Corkboard">
        {!placed.length && <p className="cork-empty">Pin what matters. Link cards with red string: press the dotpin on one card, then on another. Press again to remove the string.</p>}
        {from && <p className="cork-tip" role="status">Now press the dotpin on another card to connect a red string.</p>}
        <svg className="strings" aria-hidden="true">
          {strings.filter(([a, b]) => where.has(a) && where.has(b)).map(([a, b]) => {
            const p = pinHead(a);
            const q = pinHead(b);
            return <path key={`${a}|${b}`} d={`M${p.x} ${p.y} Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 + 18} ${q.x} ${q.y}`} />;
          })}
        </svg>
        {placed.map((p) => {
          const item = byKey.get(p.key);
          const { x, y } = position(p.key);
          const mark = reveal && item.type === 'evidence' ? (item.isKey ? 'Key' : 'Minor') : '';
          const meta = PIN_META[item.type] ?? PIN_META.evidence;
          return (
            <div key={p.key}
              className={`pinned pinned-${item.type} ${mark ? `is-${mark.toLowerCase()}` : ''} ${drag?.key === p.key ? 'dragging' : ''}`}
              style={{ left: x, top: y, width: CARD.w, height: CARD.h, '--tilt': `${tiltFor(p.key)}deg` }}
              tabIndex={0} role="group"
              aria-label={`${meta.label}: ${item.title}. Arrow keys move it, Delete removes it.`}
              onPointerDown={(e) => !e.target.closest('button') && startDrag(e, p.key)} onKeyDown={(e) => nudge(e, p)}>
              <button
                type="button"
                className={`pin-head pin-${item.type} ${from === p.key ? 'linking' : ''}`}
                aria-label={from ? `Link string to ${item.title}` : `Start red string at ${item.title}`}
                aria-pressed={from === p.key}
                onClick={() => link(p.key)}
              />
              <button type="button" className="unpin" aria-label={`Remove ${item.title}`} onClick={() => remove(p.key)}>x</button>
              <CardFace item={item} />
              {mark && <span className="mark">{mark}</span>}
            </div>
          );
        })}
      </div>
      {ghost && (
        <div className={`pinned ghost pinned-${ghost.type}`} style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: CARD.w, height: CARD.h }}>
          <CardFace item={ghost} />
        </div>
      )}
    </>
  );
}

function CardFace({ item }) {
  const meta = PIN_META[item.type] ?? PIN_META.evidence;
  return (
    <span className={`face face-${item.type}`}>
      {item.type === 'person' && <Avatar id={item.person} size={44} />}
      <span className={`pin-tag pin-tag-${item.type}`}><i aria-hidden="true">{meta.symbol}</i>{meta.label}</span>
      <span className="face-title">{item.source && <SourceIcon source={item.source} />}{item.title}</span>
      <span className="face-text">{item.text}</span>
    </span>
  );
}
