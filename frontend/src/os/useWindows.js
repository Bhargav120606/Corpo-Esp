import { useCallback, useMemo, useState } from 'react';
import { APPS } from './apps/registry.js';
import * as model from './windowModel.js';

/** React state around windowModel.js. `areaRef` points at the desktop element. */
export function useWindows(areaRef) {
  const [desk, setDesk] = useState(model.emptyDesk);
  const area = useCallback(() => {
    const el = areaRef.current;
    return { w: el?.clientWidth || window.innerWidth, h: el?.clientHeight || window.innerHeight };
  }, [areaRef]);

  const actions = useMemo(() => ({
    open: (id, params) => {
      const app = APPS.find((a) => a.id === id);
      if (app) setDesk((d) => model.openWindow(d, app, params, area()));
    },
    focus: (id) => setDesk((d) => model.focusWindow(d, id)),
    close: (id) => setDesk((d) => model.closeWindow(d, id)),
    minimize: (id) => setDesk((d) => model.minimizeWindow(d, id)),
    maximize: (id) => setDesk((d) => model.toggleMaximize(d, id)),
    move: (id, spot) => setDesk((d) => model.moveWindow(d, id, spot, area())),
    taskbar: (id) => setDesk((d) => model.taskbarClick(d, id)),
  }), [area]);

  return { windows: desk.windows, focused: model.focusedId(desk), ...actions };
}
