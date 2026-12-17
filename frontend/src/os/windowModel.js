// The rules of the window manager, as plain functions so they can be tested without a browser.
const BAR = 40; // a title bar is always kept reachable
const STEP = 30; // each new window opens a little lower and to the right

export const emptyDesk = { windows: [], top: 0, memory: {} };

const patch = (desk, id, change) => ({ ...desk, windows: desk.windows.map((w) => (w.id === id ? { ...w, ...change } : w)) });

export function clampWindow({ x, y, w }, area) {
  return {
    x: Math.round(Math.max(120 - w, Math.min(x, area.w - 120))),
    y: Math.round(Math.max(0, Math.min(y, area.h - BAR))),
  };
}

/** The window that has the focus: the highest one that is not minimised. */
export const focusedId = (desk) =>
  desk.windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null;

/**
 * Opens an app, or brings its window back. There is one window per app.
 * @param app { id, size: { w, h } }
 * @param params given to the app, for example { id: 'CASE-002' }. Left out, the old ones stay.
 * @param area size of the desktop
 */
export function openWindow(desk, app, params, area) {
  const top = desk.top + 1;
  const existing = desk.windows.find((w) => w.id === app.id);
  if (existing) {
    return patch({ ...desk, top }, app.id, { minimized: false, z: top, params: params ?? existing.params });
  }
  const remembered = desk.memory[app.id];
  const w = Math.min(app.size.w, area.w - 16);
  const h = Math.min(app.size.h, area.h - 16);
  const shift = (desk.windows.length % 6) * STEP;
  const x = remembered?.x ?? Math.min(130 + shift, area.w - w - 8);
  const y = remembered?.y ?? Math.min(14 + shift, area.h - h - 8);
  const win = { id: app.id, params: params ?? {}, w, h, ...clampWindow({ x, y, w }, area), z: top, minimized: false, maximized: area.w < 700 || Boolean(remembered?.maximized) };
  return { ...desk, top, windows: [...desk.windows, win] };
}

export function focusWindow(desk, id) {
  if (focusedId(desk) === id) return desk;
  return patch({ ...desk, top: desk.top + 1 }, id, { z: desk.top + 1, minimized: false });
}

export function closeWindow(desk, id) {
  const win = desk.windows.find((w) => w.id === id);
  if (!win) return desk;
  return {
    ...desk,
    windows: desk.windows.filter((w) => w.id !== id),
    memory: { ...desk.memory, [id]: { x: win.x, y: win.y, maximized: win.maximized } },
  };
}

export const minimizeWindow = (desk, id) => patch(desk, id, { minimized: true });
export const toggleMaximize = (desk, id) => patch(desk, id, { maximized: !desk.windows.find((w) => w.id === id)?.maximized });
export const moveWindow = (desk, id, spot, area) => {
  const win = desk.windows.find((w) => w.id === id);
  return win ? patch(desk, id, clampWindow({ ...win, ...spot }, area)) : desk;
};

/** A click on the taskbar: show, focus, or minimise when it already has the focus. */
export const taskbarClick = (desk, id) => (focusedId(desk) === id ? minimizeWindow(desk, id) : focusWindow(desk, id));
