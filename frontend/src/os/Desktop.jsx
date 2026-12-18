import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import HomeLink from '../components/HomeLink.jsx';
import BossGuide from '../story/BossGuide.jsx';
import { getMission, stageAtLeast, subscribeMission } from '../story/pamMission.js';
import { useData, useResource } from '../DataContext.jsx';
import '../styles/os.css';
import '../styles/papercut.css';
import { AppIcon } from './AppIcon.jsx';
import { pickFive } from './apps/Mail.jsx';
import { APPS, appName } from './apps/registry.js';
import Boot from './Boot.jsx';
import { useSimClock } from './clock.js';
import DemoGuide from './DemoGuide.jsx';
import { appForHash } from './links.js';
import Infection from './Infection.jsx';
import { loadReadMail, onMailReadChange } from './mailReadStore.js';
import MissionLayer from './MissionLayer.jsx';
import { OsContext } from './OsContext.js';
import { loadScan } from './scanos/threats.js';
import { useWindows } from './useWindows.js';
import WindowManager from './WindowManager.jsx';

const TOAST_MS = 5000;
// The infection plays once each time the page opens, and only while a system threat is still unfixed.
let infectionPlayed = false;
const stillInfected = () => { const s = loadScan(); return !s.scannedAt || s.threats.some((t) => !s.fixed[t.id]); };

const OS_INTRO_KEY = 'branch_shield_os_intro_seen';

function hasSeenOsIntro() {
  try {
    return window.sessionStorage.getItem(OS_INTRO_KEY) === '1';
  } catch {
    return false;
  }
}

function markOsIntroSeen() {
  try {
    window.sessionStorage.setItem(OS_INTRO_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

/** ShieldOS: the desktop, its icons, the two bars and the windows. */
export default function Desktop({ route, mission = false }) {
  const area = useRef(null);
  const desk = useWindows(area);
  const [toasts, setToasts] = useState([]);
  const nextToast = useRef(1);
  // Pam's mission (checkpoint 3) has its own opening, so it skips the start-up, Michael's mail briefing and the spyware scare.
  const [booting, setBooting] = useState(!route.id && !mission); // a direct link to an app skips the start-up
  const [guide, setGuide] = useState(false);
  const [showIntro, setShowIntro] = useState(() => !route.id && !mission && !hasSeenOsIntro());
  const [spamSubmitted, setSpamSubmitted] = useState(false);
  const [infecting, setInfecting] = useState(false);

  useEffect(() => {
    const onSpamDone = () => setSpamSubmitted(true);
    window.addEventListener('shield-spam-submitted', onSpamDone);
    return () => window.removeEventListener('shield-spam-submitted', onSpamDone);
  }, []);

  const submitSpamOpen = desk.windows.some((w) => w.id === 'submit-spam');
  useEffect(() => {
    if (spamSubmitted && !submitSpamOpen && !infectionPlayed && stillInfected()) {
      setInfecting(true);
    }
  }, [spamSubmitted, submitSpamOpen]);

  const dismissForever = useCallback(() => {
    markOsIntroSeen();
    setShowIntro(false);
  }, []);

  const remindLater = useCallback(() => {
    setShowIntro(false);
  }, []);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback((message) => {
    const id = nextToast.current;
    nextToast.current += 1;
    setToasts((list) => [...list.slice(-2), { id, ...message }]);
    if (!message.stay) setTimeout(() => dismiss(id), TOAST_MS);
  }, [dismiss]);

  // An address such as #/os/mail/e-00123 opens that app.
  const { open } = desk;
  const { id, sub } = route;
  useEffect(() => {
    const target = id && appForHash(`#/os/${encodeURIComponent(id)}${sub ? `/${encodeURIComponent(sub)}` : ''}`);
    if (target) open(target.app, target.params);
  }, [id, sub, open]);

  const os = useMemo(() => ({ open, toast }), [open, toast]);

  return (
    <OsContext value={os}>
      <div className="os">
        {booting && <Boot onDone={() => setBooting(false)} />}
        <main className="os-area" ref={area}>
          <Wallpaper />
          <div className="os-top"><HomeLink /><a className="button" href="#/office">Back to Office</a></div>
          <IconGrid open={open} mission={mission} highlight={!booting && showIntro ? new Set(['mail', 'submit-spam']) : null} />
          <WindowManager desk={desk} />
          {mission && <MissionLayer open={open} toast={toast} />}
          {!booting && showIntro && (
            <BossGuide
              text="Hey Pam, there's a lot of scams going on, so make sure that whatever is coming, you read the mail and then you submit it as spam."
              mood="worried"
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                <button
                  type="button"
                  className="button button-main"
                  onClick={() => { remindLater(); open('mail'); }}
                >
                  Open Mail
                </button>
                <button type="button" className="button" onClick={remindLater}>
                  Remind me
                </button>
                <button type="button" className="button" onClick={dismissForever}>
                  Okay
                </button>
              </div>
            </BossGuide>
          )}
          {!booting && infecting && (
            <Infection
              onDone={(scan) => {
                infectionPlayed = true;
                setInfecting(false);
                if (scan) open('scanos');
                else toast({ tone: 'alert', title: 'Spyware suspected. ', text: 'Open ScanOS to scan this computer and fix it.', action: { label: 'Open ScanOS', run: () => open('scanos') }, stay: true });
              }}
            />
          )}
          <div className="toasts" role="status">
            {toasts.map((t) => (
              <div key={t.id} className={`toast toast-${t.tone ?? 'info'}`}>
                <p>{t.title && <strong>{t.title}</strong>}{t.text}</p>
                <div className="toast-actions">
                  {t.action && <button type="button" className="button button-main" onClick={() => { t.action.run(); dismiss(t.id); }}>{t.action.label}</button>}
                  <button type="button" className="button" onClick={() => dismiss(t.id)}>Close</button>
                </div>
              </div>
            ))}
          </div>
        </main>
        {guide && <DemoGuide open={open} onClose={() => setGuide(false)} />}
        <Taskbar desk={desk} guide={guide} mission={mission} onGuide={() => { setGuide(!guide); setToasts([]); }} />
      </div>
    </OsContext>
  );
}

// These apps stay in the Start menu but are not on the desktop.
const NOT_ON_DESKTOP = new Set(['html', 'interview', 'locker', 'campaigns']);

// Send Message belongs to Pam's mission: it is on the desktop only once Michael has briefed her.
const onlyInMission = (app, mission) => app.id !== 'sendmsg' || mission;

function IconGrid({ open, mission, highlight }) {
  const [picked, setPicked] = useState(null);
  const story = useSyncExternalStore(subscribeMission, getMission);
  const sendVisible = mission && stageAtLeast(story, 'guide');
  const mails = useResource((api) => api.mail());
  const [readIds, setReadIds] = useState(loadReadMail);

  useEffect(() => onMailReadChange(() => setReadIds(loadReadMail())), []);

  const unreadMail = useMemo(() => {
    if (!mails?.data?.length) return 0;
    return pickFive(mails.data).filter((m) => !readIds.has(m.event_id)).length;
  }, [mails?.data, readIds]);

  return (
    <ul className="os-icons" aria-label="Apps">
      {APPS.filter((app) => !NOT_ON_DESKTOP.has(app.id) && (app.id !== 'sendmsg' || sendVisible)).map((app) => {
        const isHighlighted = Boolean(highlight?.has(app.id));
        return (
          <li key={app.id}>
            <button
              type="button"
              className={`os-icon ${picked === app.id ? 'picked' : ''} ${app.id === 'sendmsg' && story?.stage === 'guide' ? 'pc-next' : ''}`}
              data-guide={`icon-${app.id}`}
              title={`Double click to open ${app.name}`}
              style={isHighlighted ? {
                border: '2px solid #facc15',
                boxShadow: '0 0 0 3px rgba(250, 204, 21, 0.75), 0 0 18px rgba(250, 204, 21, 0.9)',
                background: 'rgba(24, 24, 37, 0.65)',
              } : undefined}
              onClick={(e) => {
                setPicked(app.id);
                // A tap and the Enter key open at once. A mouse needs a double click.
                if (e.detail === 0 || e.nativeEvent.pointerType === 'touch') open(app.id);
              }}
              onDoubleClick={() => open(app.id)}
            >
              <AppIcon id={app.id} size={44} />
              {app.id === 'mail' && unreadMail > 0 && (
                <i className="os-icon-dot" aria-label={`${unreadMail} unread mail`} />
              )}
              {app.id === 'sendmsg' && story?.stage === 'arrived' && <i className="os-icon-dot" aria-label="1 new message" />}
              <span>{app.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Taskbar({ desk, guide, mission, onGuide }) {
  const [menu, setMenu] = useState(false);
  const clock = useSimClock();
  const { mode, forceDemo, setForceDemo } = useData();
  const start = useRef(null);

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !start.current.contains(e.target)) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  return (
    <footer className="os-task">
      <span className="os-clock" aria-label="Date and time">{clock}</span>
      <div className="os-start" ref={start}>
        <button type="button" className="button button-main" aria-expanded={menu} onClick={() => setMenu(!menu)}>Start</button>
        {menu && (
          <div className="os-start-menu">
            {APPS.filter((app) => onlyInMission(app, mission)).map((app) => (
              <button key={app.id} type="button" onClick={() => { desk.open(app.id); setMenu(false); }}><AppIcon id={app.id} size={24} />{app.name}</button>
            ))}
            <button type="button" aria-pressed={guide} onClick={() => { onGuide(); setMenu(false); }}>Demo guide</button>
            {mode === 'live' && <button type="button" onClick={() => { setForceDemo(true); setMenu(false); }}>Use demo data</button>}
            {mode === 'demo' && forceDemo && <button type="button" onClick={() => { setForceDemo(false); setMenu(false); }}>Use live data</button>}
            <a href="#/overview">Classic view</a>
            <a href="#/intro">Shut down</a>
          </div>
        )}
      </div>
      <nav className="os-tabs" aria-label="Open windows">
        {desk.windows.map((w) => (
          <button key={w.id} type="button" aria-pressed={desk.focused === w.id} onClick={() => desk.taskbar(w.id)}>
            <AppIcon id={w.id} size={24} /><span>{appName(w.id)}</span>
          </button>
        ))}
      </nav>
    </footer>
  );
}

/** Full-screen wallpaper: the Dunder Mifflin intra-office digital hub, drawn in CSS so it fits any screen. */
const HUB_LINKS = ['Email', 'Business', 'Productivity', 'Reference'];
const Wallpaper = () => (
  <div className="os-wall" aria-hidden="true">
    <div className="hub">
      <div className="hub-banner">
        <p className="hub-tag">Intra-Office Digital Hub</p>
        <div className="hub-brand">
          <p className="hub-name"><span>Dunder<br />Mifflin</span><i>Inc.,</i></p>
          <p className="hub-sub">Paper Company</p>
        </div>
      </div>
      <ul className="hub-links">
        {HUB_LINKS.map((l) => <li key={l}><b /> {l}</li>)}
      </ul>
    </div>
  </div>
);
