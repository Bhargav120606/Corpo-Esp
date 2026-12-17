// A small database in the browser's localStorage, so the game is still there after a reload.
// Each table is one localStorage entry: an object of rows by key.
// When the browser blocks storage, the tables live in memory until the page closes.

const VERSION = 1;
const PREFIX = `corpoesp:v${VERSION}:`;
const EVENT = 'corpoesp-db';

const memory = new Map(); // table -> rows, also the cache when storage works

function storage() {
  try {
    const s = globalThis.localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null; // a browser setting can block storage, and reading it then throws
  }
}

function read(table) {
  if (memory.has(table)) return memory.get(table);
  let rows = {};
  try {
    const raw = JSON.parse(storage()?.getItem(PREFIX + table) ?? '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) rows = raw;
  } catch { /* a damaged table starts again empty */ }
  memory.set(table, rows);
  return rows;
}

function write(table, rows, key) {
  memory.set(table, rows);
  try { storage()?.setItem(PREFIX + table, JSON.stringify(rows)); } catch { /* storage is full or blocked: memory keeps it */ }
  globalThis.dispatchEvent?.(new CustomEvent(EVENT, { detail: { table, key } }));
}

/** One row, or the fallback when there is none. */
export function get(table, key, fallback = undefined) {
  const rows = read(table);
  return Object.hasOwn(rows, key) ? rows[key] : fallback;
}

export function set(table, key, value) {
  write(table, { ...read(table), [key]: value }, key);
  return value;
}

/** Saves fn(old row). Returns the new row. */
export function update(table, key, fn, fallback = undefined) {
  return set(table, key, fn(get(table, key, fallback)));
}

export function remove(table, key) {
  const { [key]: _gone, ...rest } = read(table);
  write(table, rest, key);
}

/** Every row of a table, as an object by key. */
export const all = (table) => ({ ...read(table) });

/** The names of the tables that hold something. */
export function tables() {
  const names = new Set([...memory.keys()].filter((t) => Object.keys(memory.get(t)).length));
  const s = storage();
  for (let i = 0; s && i < s.length; i += 1) {
    const k = s.key(i);
    if (k?.startsWith(PREFIX)) names.add(k.slice(PREFIX.length));
  }
  return [...names].sort();
}

/** Deletes every table: a new game. */
export function reset() {
  for (const t of tables()) {
    try { storage()?.removeItem(PREFIX + t); } catch { /* blocked: nothing was saved */ }
  }
  memory.clear();
  globalThis.dispatchEvent?.(new CustomEvent(EVENT, { detail: { table: null } }));
}

/** Calls cb when a table changes here or in another tab. Returns the unsubscribe. */
export function onChange(table, cb) {
  const here = (e) => { if (!e.detail.table || e.detail.table === table) cb(); };
  const otherTab = (e) => {
    if (e.key === null || e.key === PREFIX + table) {
      memory.delete(table);
      cb();
    }
  };
  globalThis.addEventListener?.(EVENT, here);
  globalThis.addEventListener?.('storage', otherTab);
  return () => {
    globalThis.removeEventListener?.(EVENT, here);
    globalThis.removeEventListener?.('storage', otherTab);
  };
}

/**
 * Moves a value from the old sessionStorage or localStorage key into a row, once.
 * Older builds kept the game in sessionStorage, which a closed tab lost.
 */
export function adopt(table, key, oldKey, parse = JSON.parse) {
  if (Object.hasOwn(read(table), key)) return;
  for (const place of ['sessionStorage', 'localStorage']) {
    try {
      const s = globalThis[place];
      const raw = s?.getItem(oldKey);
      if (raw === null || raw === undefined) continue;
      set(table, key, parse(raw));
      s.removeItem(oldKey);
      return;
    } catch { /* blocked or damaged: start empty */ }
  }
}

export const db = { get, set, update, remove, all, tables, reset, onChange, adopt };
export default db;
