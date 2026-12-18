import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../DataContext.jsx';
import { useOs } from '../OsContext.js';
import { FIX_ALL_CMD, SEVERITY, buildThreats, quarantineCmd, clearScan, loadScan, onScanChange, openCount, planScan, saveScan } from '../scanos/threats.js';
import { ContinueButton } from '../../story/Campaign.jsx';
import { recordStat } from '../../story/campaignStats.js';
import '../../styles/scanos.css';

// What the scan "looks at", stage by stage. Names are part of the game's pretend computer.
const STAGES = [
  { name: 'Running processes', items: ['explorer.exe', 'svchost.exe', 'kbd_helper.exe', 'mail_sync.exe', 'thor_browser.exe', 'printspool.exe'] },
  { name: 'Startup items', items: ['HKCU\\Run\\OneDriveSync', 'HKCU\\Run\\kbd_helper', 'Startup\\ShieldAgent.lnk', 'Startup\\labelprint.lnk'] },
  { name: 'Network ports', items: ['port 135', 'port 443', 'port 3389', 'port 7070', 'port 8080'] },
  { name: 'User accounts', items: ['michael.scott', 'pam.beesly', 'intern.temp', 'it.admin', 'guest'] },
  { name: 'Mail gateway', items: ['inbox.mbx', 'quarantine.db', 'campaigns.db', 'sender-reputation.db'] },
  { name: 'Device settings', items: ['usb-policy.cfg', 'firewall.rules', 'autorun.inf', 'screen-lock.cfg'] },
];
const TICKS_PER_ITEM = 3;
const TICK_MS = 140;

export default function ScanOS() {
  const { campaigns } = useData();
  const { open } = useOs();
  // Opening ScanOS always starts fresh, so the next scan finds a different set of threats.
  const [saved, setSaved] = useState(() => { clearScan(); return loadScan(); });
  const [phase, setPhase] = useState('ready');
  const [copied, setCopied] = useState('');
  const [plan, setPlan] = useState(null); // what the running scan will find
  useEffect(() => onScanChange(() => setSaved(loadScan())), []);

  const list = campaigns.data ?? [];
  const allThreats = useMemo(() => buildThreats(list, saved.threats), [list, saved]);
  // A threat counts as found when the scan saw it. A fixed one shows ticked.
  const shown = useMemo(() => {
    const ids = new Set(saved.found);
    return allThreats.filter((t) => ids.has(t.id)).map((t) => ({ ...t, fixed: Boolean(saved.fixed[t.id]) }));
  }, [allThreats, saved]);
  // Campaigns already quarantined drop out of allThreats, so add them back as fixed.
  const quarantined = useMemo(() => list.filter((c) => c.quarantined && saved.found.includes(c.campaign_id)).map((c) => ({
    id: c.campaign_id, kind: 'campaign', severity: 'high', where: 'Mail gateway', title: `Phishing campaign from ${c.sender_domain}`, why: 'Quarantined: the sender can no longer reach staff.', command: quarantineCmd(c.campaign_id), fixed: true,
  })), [list, saved]);
  const threats = [...shown, ...quarantined].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || Number(a.fixed) - Number(b.fixed));
  const open_ = threats.filter((t) => !t.fixed);

  // The latest scan's numbers, for the score card at the end. Opening ScanOS again wipes the scan, so keep them here.
  const tally = saved.scannedAt && phase === 'results' ? {
    found: threats.length,
    fixed: threats.length - open_.length,
    spyware: threats.filter((t) => t.kind !== 'campaign' && t.fixed).length,
    phishing: threats.filter((t) => t.kind === 'campaign' && t.fixed).length,
  } : null;
  const tallyKey = tally && JSON.stringify(tally);
  useEffect(() => { if (tallyKey) recordStat({ scan: JSON.parse(tallyKey) }); }, [tallyKey]);

  const copy = async (cmd) => {
    try { await navigator.clipboard.writeText(cmd); setCopied(cmd); setTimeout(() => setCopied(''), 1600); } catch { /* clipboard blocked: the command is on screen */ }
  };

  if (phase === 'ready') return <Ready saved={saved} onStart={() => { setPlan(saved.scannedAt ? { threats: saved.threats, fixed: saved.fixed } : planScan()); setPhase('scanning'); }} onLast={() => setPhase('results')} />;
  if (phase === 'scanning') return <Scanning flags={openCount(plan, list)} onDone={() => { saveScan(list, plan); setPhase('results'); }} onCancel={() => setPhase('ready')} />;

  return (
    <div className="scanos">
      <header className="scanos-head">
        <div>
          <h2>Scan results</h2>
          <p>{saved.scannedAt ? `Scanned ${new Date(saved.scannedAt).toLocaleTimeString()}` : ''} · training simulation of the game computer</p>
        </div>
        <div className="scanos-actions">
          <button type="button" className="button" onClick={() => open('terminal')}>Open Terminal</button>
          <button type="button" className="button button-main" onClick={() => setPhase('ready')}>Scan again</button>
        </div>
      </header>

      <div className={`scanos-banner ${open_.length ? 'bad' : 'good'}`} role="status">
        {open_.length
          ? <><strong>{open_.length} threat{open_.length === 1 ? '' : 's'} found.</strong> Copy each command, open the Terminal, paste it and press Enter.</>
          : <><strong>System clean.</strong> Every threat found by the scan has been fixed.</>}
      </div>
      {!open_.length && saved.scannedAt && window.location.hash.startsWith('#/os') && (
        <p className="scanos-foot"><ContinueButton from={2} /></p>
      )}

      <ul className="scanos-list">
        {threats.map((t) => (
          <li key={t.id} className={`scanos-threat ${t.fixed ? 'fixed' : ''}`}>
            <div className="scanos-threat-top">
              <span className="scanos-sev" style={{ background: t.fixed ? '#16a34a' : SEVERITY[t.severity].color }}>{t.fixed ? 'FIXED' : SEVERITY[t.severity].label}</span>
              <strong>{t.title}</strong>
              <span className="scanos-where">{t.where} · {t.id}</span>
            </div>
            <p>{t.why}</p>
            {!t.fixed && (
              <div className="scanos-fix">
                <span>How to fix it. Type this in the Terminal and press Enter:</span>
                <div className="scanos-code" role="group" aria-label={`Fix command for ${t.title}`}>
                  <div className="scanos-code-bar">
                    <i /><i /><i />
                    <span>shield terminal</span>
                    <button type="button" className="button" onClick={() => copy(t.command)}>{copied === t.command ? 'Copied' : 'Copy command'}</button>
                  </div>
                  <pre>
                    {(t.comments ?? []).map((c, i) => <span key={c} className="ln"><b>{i + 1}</b><em># {c}</em>{'\n'}</span>)}
                    <span className="ln main"><b>{(t.comments?.length ?? 0) + 1}</b><span className="prompt">shield&gt;</span> <code>{t.command}</code><span className="cursor" aria-hidden="true" />{'\n'}</span>
                  </pre>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {open_.filter((t) => t.kind === 'system').length > 1 && (
        <p className="scanos-foot">Shortcut for all the system threats at once: <code>{FIX_ALL_CMD}</code></p>
      )}
    </div>
  );
}

function Ready({ saved, onStart, onLast }) {
  return (
    <div className="scanos scanos-center">
      <Radar idle />
      <h2>ScanOS</h2>
      <p>Run a system scan? ScanOS checks the programs, startup items, network ports, accounts, mail gateway and settings of this computer for threats.</p>
      <p className="scanos-note">This is a training simulation. It scans the game&apos;s pretend computer, not your real one, and nothing leaves your browser.</p>
      <div className="scanos-actions">
        <button type="button" className="button button-main" onClick={onStart}>Start scan</button>
        {saved.scannedAt && <button type="button" className="button" onClick={onLast}>View last results</button>}
      </div>
    </div>
  );
}

// The scan screen flags as many items as the scan really finds. Which items they are is only decoration.
const FLAT = STAGES.flatMap((s, stage) => s.items.map((name) => ({ name, stage })));
const STARTS = STAGES.map((_, i) => STAGES.slice(0, i).reduce((n, s) => n + s.items.length, 0));
const blipAt = (i) => { const a = ((i * 137.5) % 360) * (Math.PI / 180); const r = 0.25 + (((i * 53) % 55) / 100); return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };

// A radar drawn on a tiny canvas (45 x 45 dots) and scaled up with hard edges, so every dot is a visible square.
const DOTS = 45;
const C = (DOTS - 1) / 2;
function Radar({ idle = false, blips = [] }) {
  const ref = useRef(null);
  const angle = useRef(0);
  const blipsRef = useRef(blips);
  blipsRef.current = blips;
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const draw = () => {
      ctx.clearRect(0, 0, DOTS, DOTS);
      for (let y = 0; y < DOTS; y += 1) {
        for (let x = 0; x < DOTS; x += 1) {
          const dx = x - C; const dy = y - C;
          const d = Math.hypot(dx, dy);
          if (d > C + 0.5) continue;
          let colour = idle ? '#0b0c1d' : '#0b1f14';
          if (d > C - 1) colour = idle ? '#3a3e72' : '#4ade80'; // the rim
          else if (Math.abs(d - C * 0.33) < 0.6 || Math.abs(d - C * 0.66) < 0.6) colour = idle ? '#1b1d3a' : '#14502b'; // the rings
          else if (dx === 0 || dy === 0) colour = idle ? '#1b1d3a' : '#14502b'; // the cross
          if (!idle && d < C - 1) {
            let behind = angle.current - Math.atan2(dy, dx); // how far the sweep has moved past this dot
            behind = ((behind % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            if (behind < 1.3) colour = ['#4ade80', '#33b562', '#26874b', '#1b6139'][Math.min(3, Math.floor(behind / 0.33))];
          }
          ctx.fillStyle = colour;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = '#ff6b5e';
      blipsRef.current.forEach((b) => { // a 2 x 2 dot that blinks
        if (Math.floor(Date.now() / 500) % 2) ctx.fillRect(Math.round(C + b.x * C) - 1, Math.round(C + b.y * C) - 1, 2, 2);
      });
    };
    draw();
    if (idle) return undefined;
    const t = setInterval(() => { angle.current = (angle.current + 0.28) % (2 * Math.PI); draw(); }, 90); // steps, not a smooth turn
    return () => clearInterval(t);
  }, [idle]);
  return <canvas ref={ref} className="scanos-radar" width={DOTS} height={DOTS} aria-hidden="true" />;
}

function Scanning({ flags, onDone, onCancel }) {
  const total = FLAT.length * TICKS_PER_ITEM;
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (paused) return undefined;
    const t = setInterval(() => setTick((n) => n + 1), TICK_MS);
    return () => clearInterval(t);
  }, [paused]);
  useEffect(() => { if (tick >= total) done.current(); }, [tick, total]);

  const idx = Math.min(Math.floor(tick / TICKS_PER_ITEM), FLAT.length - 1);
  const current = FLAT[idx];
  const pct = Math.min(100, Math.round((tick / total) * 100));
  // Spread the flags evenly along the scan, so the count reaches exactly `flags` at the end.
  const flagAt = useMemo(() => new Set(Array.from({ length: flags }, (_, k) => Math.floor(((k + 0.5) * FLAT.length) / flags))), [flags]);
  const flagged = FLAT.filter((x, k) => k <= idx && flagAt.has(k));

  return (
    <div className="scanos scanos-center">
      <Radar idle={paused} blips={flagged.map((f) => blipAt(FLAT.indexOf(f)))} />
      <h2>{paused ? 'Paused' : 'Scanning...'}</h2>
      <p className="scanos-stage" role="status" aria-live="polite">{STAGES[current.stage].name}</p>
      <div className="scanos-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Scan progress"><i style={{ width: `${pct}%` }} /></div>
      <p className="scanos-file">{current.name}</p>
      <p className="scanos-note">{pct}% · {flagged.length === 0 ? 'no threats yet' : <strong className="scanos-hit">{flagged.length} threat{flagged.length === 1 ? '' : 's'} found</strong>}</p>
      <div className="scanos-actions">
        <button type="button" className="button button-main" onClick={() => setPaused((p) => !p)}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
