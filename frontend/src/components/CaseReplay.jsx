import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDay, formatTime, plural } from '../format.js';
import PhaserStage from '../story/PhaserStage.jsx';
import ReplayScene from '../story/scenes/ReplayScene.js';
import { buildSteps, formatMb, totalsAt } from '../story/steps.js';
import { Empty } from './States.jsx';

const SPEEDS = [1, 4, 16];

/**
 * A pixel office that acts out a case timeline.
 * `flagged` is the set of event IDs that stand out; `names` maps employee IDs to names.
 */
export default function CaseReplay({ events, evidence, flagged, names, onFinish }) {
  const [everything, setEverything] = useState(false);
  const steps = useMemo(() => {
    const keyIds = new Set(evidence.filter((e) => e.key).map((e) => e.event_id));
    return buildSteps(events, { flagged, keyIds, everything });
  }, [events, evidence, flagged, everything]);

  if (!events.length) return <Empty>This case has no events to replay.</Empty>;
  const toggle = (
    <label className="check">
      <input type="checkbox" checked={everything} onChange={(e) => setEverything(e.target.checked)} /> Show ordinary activity too
    </label>
  );
  if (!steps.length) return <><Empty>Nothing stands out in this case.</Empty>{toggle}</>;
  // A new list of steps needs a new scene, so the key changes with it.
  return <Player key={String(everything)} steps={steps} names={names} onFinish={onFinish} toggle={toggle} />;
}

function Player({ steps, names, onFinish, toggle }) {
  const scene = useRef(null);
  const list = useRef(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const onReady = useCallback((s) => {
    scene.current = s;
    s.events.on('step', setIndex);
    s.events.on('end', () => {
      setPlaying(false);
      finish.current?.();
    });
    setReady(true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // wait for Play
    s.play();
    setPlaying(true);
  }, []);

  function playPause() {
    if (playing) scene.current.pause();
    else scene.current.play();
    setPlaying(!playing);
  }
  function changeSpeed(s) {
    scene.current.setSpeed(s);
    setSpeed(s);
  }

  // Keep the current line in view without moving the whole page.
  useEffect(() => {
    const row = list.current?.children[index];
    if (row) list.current.scrollTop = row.offsetTop - (list.current.clientHeight - row.clientHeight) / 2;
  }, [index]);

  const step = steps[index];
  const totals = totalsAt(steps, index);
  const tally = [
    totals.fails && plural(totals.fails, 'failed login'),
    totals.files && `${plural(totals.files, 'file')} copied`,
    totals.usb && `${formatMb(totals.usb)} to USB`,
    totals.out && `${formatMb(totals.out)} sent out`,
    totals.pages && `${plural(totals.pages, 'page')} printed`,
  ].filter(Boolean);

  return (
    <div className="replay">
      <PhaserStage scene={ReplayScene} data={{ steps }} onReady={onReady} label={`Office replay. ${step.caption}`} />
      <div className="replay-side">
        <div>
          <p className="replay-clock">{formatTime(step.timestamp)}</p>
          <p>{formatDay(step.timestamp)}, {names.get(step.employee_id) ?? step.employee_id}'s account</p>
          <p className={step.key ? 'replay-caption is-key' : 'replay-caption'}>{step.caption}</p>
        </div>
        <div className="replay-controls">
          <button type="button" className="button button-main" onClick={playPause} disabled={!ready}>{playing ? 'Pause' : 'Play'}</button>
          <div className="speeds" role="group" aria-label="Speed">
            {SPEEDS.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={speed === s} disabled={!ready} onClick={() => changeSpeed(s)}>{s}x</button>
            ))}
          </div>
        </div>
        <label className="scrub">
          <span>Step {index + 1} of {steps.length}</span>
          <input type="range" min="0" max={steps.length - 1} value={index} disabled={!ready}
            onChange={(e) => scene.current.seek(Number(e.target.value))} aria-valuetext={step.caption} />
        </label>
        <p className="replay-tally">{tally.join(', ') || 'Nothing taken yet'}</p>
        <ol className="replay-list" ref={list} aria-label="All steps">
          {steps.map((s) => (
            <li key={s.index}>
              {(s.index === 0 || formatDay(s.timestamp) !== formatDay(steps[s.index - 1].timestamp)) && <p className="replay-day">{formatDay(s.timestamp)}</p>}
              <button type="button" onClick={() => scene.current.seek(s.index)} disabled={!ready}
                aria-current={s.index === index ? 'step' : undefined} className={s.key ? 'is-key' : ''}>
                <span>{formatTime(s.timestamp).slice(0, 5)}</span> {s.caption}
              </button>
            </li>
          ))}
        </ol>
        {toggle}
      </div>
    </div>
  );
}
