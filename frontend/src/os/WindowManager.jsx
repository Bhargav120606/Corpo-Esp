import { Component, Suspense, useMemo, useRef } from 'react';
import { Loading } from '../components/States.jsx';
import { NavContext } from '../nav.js';
import { AppIcon } from './AppIcon.jsx';
import { APPS } from './apps/registry.js';
import { VIEWS } from './apps/views.js';
import { appForHash } from './links.js';

/** Draws all open windows. The order in the page never changes, so nothing inside a window resets. */
export default function WindowManager({ desk }) {
  return desk.windows.map((win) => (
    <OsWindow key={win.id} win={win} focused={desk.focused === win.id} desk={desk} />
  ));
}

function OsWindow({ win, focused, desk }) {
  const app = APPS.find((a) => a.id === win.id);
  const View = VIEWS[win.id];
  const grab = useRef(null);
  const { open } = desk;

  const go = useMemo(() => (hash) => {
    const target = appForHash(hash);
    if (target) open(target.app, target.params);
    else window.location.hash = hash;
  }, [open]);
  const nav = useMemo(() => ({ embedded: true, active: focused, go }), [focused, go]);

  // Links inside old views point at pages. Here they open windows.
  function onLink(event) {
    const link = event.target.closest?.('a[href^="#/"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    go(link.getAttribute('href'));
  }

  const drag = {
    onPointerDown: (e) => {
      if (e.button !== 0 || e.target.closest('button') || win.maximized) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      grab.current = { dx: e.clientX - win.x, dy: e.clientY - win.y };
    },
    onPointerMove: (e) => grab.current && desk.move(win.id, { x: e.clientX - grab.current.dx, y: e.clientY - grab.current.dy }),
    onPointerUp: () => { grab.current = null; },
    onPointerCancel: () => { grab.current = null; },
    onDoubleClick: (e) => !e.target.closest('button') && desk.maximize(win.id),
  };

  return (
    <section
      className={`os-window ${focused ? 'focused' : ''} ${win.maximized ? 'maximized' : ''}`}
      style={{ left: win.x, top: win.y, width: win.w, height: win.h, maxHeight: `max(220px, calc(100% - ${win.y + 6}px))`, zIndex: win.z, display: win.minimized ? 'none' : undefined }}
      aria-label={app.name}
      onPointerDownCapture={() => desk.focus(win.id)}
      onFocusCapture={() => desk.focus(win.id)}
    >
      <div className="os-bar" {...drag}>
        <AppIcon id={win.id} size={20} />
        <span className="os-bar-title">{app.name}<span> {app.file}</span></span>
        <button type="button" aria-label={`Minimize ${app.name}`} onClick={() => desk.minimize(win.id)}>_</button>
        <button type="button" aria-label={`${win.maximized ? 'Restore' : 'Maximize'} ${app.name}`} onClick={() => desk.maximize(win.id)}>{win.maximized ? '❐' : '□'}</button>
        <button type="button" aria-label={`Close ${app.name}`} onClick={() => desk.close(win.id)}>x</button>
      </div>
      <div className={`os-body os-body-${win.id}`} onClick={onLink}>
        <NavContext value={nav}>
          <Crash>
            <Suspense fallback={<Loading what={app.name} />}><View params={win.params} /></Suspense>
          </Crash>
        </NavContext>
      </div>
    </section>
  );
}

/** One broken app must not take the whole desktop down. */
class Crash extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="state state-error" role="alert">
        <p><strong>This app stopped working.</strong> {this.state.error.message}</p>
        <button type="button" className="button" onClick={() => this.setState({ error: null })}>Start it again</button>
      </div>
    );
  }
}
