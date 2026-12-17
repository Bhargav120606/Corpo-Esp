import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useData } from '../DataContext.jsx';
import db from '../localDb.js';

const StoryContext = createContext(null);
export const useStory = () => useContext(StoryContext);

const EMPTY_CASE = {
  pins: [], // { key }, the evidence that the player relies on
  chats: {}, // employee_id -> [{ role, text, mood, source }]
  flags: {}, // employee_id -> { itemId: { points, why } }, the emails and logs the player pointed out
  replayed: false,
  verified: false,
  interviewed: false,
  result: null, // the latest scored call
  firstScore: null, // only the first call counts
};

/** The saved games, one per data mode, from the local database (table "story"). */
function load() {
  db.adopt('story', 'games', 'branch_shield_story');
  return db.get('story', 'games') ?? {};
}

/** The player's progress. Kept per data mode, because demo and live cases share the same IDs. */
export function StoryProvider({ children }) {
  const { mode } = useData();
  const [saved, setSaved] = useState(load);
  const game = saved[mode] ?? {};

  useEffect(() => {
    if (Object.keys(saved).length || db.get('story', 'games')) db.set('story', 'games', saved); // a new player saves nothing yet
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
