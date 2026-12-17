import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useData } from '../DataContext.jsx';

const StoryContext = createContext(null);
export const useStory = () => useContext(StoryContext);

const STORAGE_KEY = 'branch_shield_story';
const EMPTY_CASE = {
  pins: [], // { key, type: 'evidence'|'person'|'quote', ref, text?, x, y }
  strings: [], // [key, key]
  quotes: [], // { id, employee_id, text }
  chats: {}, // employee_id -> [{ role, text, mood, source }]
  replayed: false,
  verified: false,
  interviewed: false,
  result: null, // the latest scored call
  firstScore: null, // only the first call counts
};

function load() {
  try {
    return JSON.parse(window.sessionStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** The player's progress. Kept per data mode, because demo and live cases share the same IDs. */
export function StoryProvider({ children }) {
  const { mode } = useData();
  const [saved, setSaved] = useState(load);
  const game = saved[mode] ?? {};

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch { /* storage is full or blocked: progress lasts until reload */ }
  }, [saved]);

  const change = useCallback((fn) => {
    setSaved((all) => ({ ...all, [mode]: fn(all[mode] ?? {}) }));
  }, [mode]);

  const value = useMemo(() => ({
    currentCase: game.currentCase ?? null,
    setCurrentCase: (id) => change((g) => (g.currentCase === id ? g : { ...g, currentCase: id })),
    progress: (id) => ({ ...EMPTY_CASE, ...game.cases?.[id] }),
    /** patch is an object, or a function from the old progress to a patch */
    update: (id, patch) => change((g) => {
      const old = { ...EMPTY_CASE, ...g.cases?.[id] };
      return { ...g, cases: { ...g.cases, [id]: { ...old, ...(typeof patch === 'function' ? patch(old) : patch) } } };
    }),
    score: Object.values(game.cases ?? {}).reduce((sum, c) => sum + (c.firstScore ?? 0), 0),
    closed: Object.values(game.cases ?? {}).filter((c) => c.result).length,
    reset: () => change(() => ({})),
  }), [game, change]);

  return <StoryContext value={value}>{children}</StoryContext>;
}
