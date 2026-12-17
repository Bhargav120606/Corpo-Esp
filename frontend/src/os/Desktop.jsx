import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../DataContext.jsx';
import '../styles/os.css';
import { AppIcon } from './AppIcon.jsx';
import { APPS, appName } from './apps/registry.js';
import Boot from './Boot.jsx';
import { useSimClock } from './clock.js';
import DemoGuide from './DemoGuide.jsx';
import { appForHash } from './links.js';
import { activeThreats, nameFromAddress } from './mailModel.js';
import { OsContext } from './OsContext.js';
import { useWindows } from './useWindows.js';
import WindowManager from './WindowManager.jsx';

const TOAST_MS = 5000;

/** ShieldOS: the desktop, its icons, the two bars and the windows. */
export default function Desktop({ route }) {
  const area = useRef(null);
  const desk = useWindows(area);
  const [toasts, setToasts] = useState([]);
  const nextToast = useRef(1);
  const [booting, setBooting] = useState(!route.id); // a direct link to an app skips the start-up
  const [guide, setGuide] = useState(false);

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

  useNews({ active: !booting && !guide && !route.id, open, toast });

  const os = useMemo(() => ({ open, toast }), [open, toast]);

  return (
    <OsContext value={os}>
      <div className="os">
        {booting && <Boot onDone={() => setBooting(false)} />}
        <MenuBar onGuide={() => { setGuide(!guide); setToasts([]); }} guide={guide} />
        <main className="os-area" ref={area}>
          <Wallpaper />
          <IconGrid open={open} />
          <WindowManager desk={desk} />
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
        <Taskbar desk={desk} />
      </div>
    </OsContext>
  );
}

/** Once, after the start-up: tell the detective that someone reported an email. */
function useNews({ active, open, toast }) {
  const { campaigns, client } = useData();
  const told = useRef(false);
  useEffect(() => {
    if (!active || told.current || campaigns.status !== 'ready') return undefined;
    const reports = campaigns.data.filter((c) => !c.quarantined).flatMap((c) => c.recipients.filter((r) => r.reported));
    const report = reports.find((r) => r.employee_id === 'E016') ?? reports[0];
    if (!report) return undefined;
    const timer = setTimeout(async () => {
      told.current = true;
      const mail = await client.mail().then((list) => list.find((m) => m.event_id === report.event_id), () => null);
      toast({
        tone: 'alert', title: 'New report', stay: true,
        text: `${mail ? nameFromAddress(mail.to_address) : report.employee_id} reported a suspicious email`,
        action: { label: 'Open Mail', run: () => open('mail', { id: report.event_id }) },
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [active, campaigns, client, open, toast]);
}

function MenuBar({ onGuide, guide }) {
  const { mode, forceDemo, setForceDemo, campaigns } = useData();
  const clock = useSimClock();
  const threats = activeThreats(campaigns.data);
  return (
    <header className="os-menu">
      <h1>ShieldOS</h1>
      <a className="button" href="#/office">Back to Office</a>
      <button type="button" className="button" aria-pressed={guide} onClick={onGuide}>Demo guide</button>
      <div className="os-menu-right">
        {mode === 'live' && <span>Live data <button type="button" className="link-button" onClick={() => setForceDemo(true)}>Use demo</button></span>}
        {mode === 'demo' && <span>Demo data{forceDemo && <> <button type="button" className="link-button" onClick={() => setForceDemo(false)}>Use live</button></>}</span>}
        <span className={`threats ${threats ? 'threats-on' : ''}`} role="status">
          {campaigns.status === 'ready' ? `${threats} active threat${threats === 1 ? '' : 's'}` : 'Threats: ..'}
        </span>
        <span className="os-clock">{clock}</span>
      </div>
    </header>
  );
}

function IconGrid({ open }) {
  const [picked, setPicked] = useState(null);
  return (
    <ul className="os-icons" aria-label="Apps">
      {APPS.map((app) => (
        <li key={app.id}>
          <button
            type="button"
            className={`os-icon ${picked === app.id ? 'picked' : ''}`}
            data-guide={`icon-${app.id}`}
            title={`Double click to open ${app.name}`}
            onClick={(e) => {
              setPicked(app.id);
              // A tap and the Enter key open at once. A mouse needs a double click.
              if (e.detail === 0 || e.nativeEvent.pointerType === 'touch') open(app.id);
            }}
            onDoubleClick={() => open(app.id)}
          >
            <AppIcon id={app.id} size={44} />
            <span>{app.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Taskbar({ desk }) {
  const [menu, setMenu] = useState(false);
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
      <div className="os-start" ref={start}>
        <button type="button" className="button button-main" aria-expanded={menu} onClick={() => setMenu(!menu)}>Start</button>
        {menu && (
          <div className="os-start-menu">
            {APPS.map((app) => (
              <button key={app.id} type="button" onClick={() => { desk.open(app.id); setMenu(false); }}><AppIcon id={app.id} size={24} />{app.name}</button>
            ))}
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
