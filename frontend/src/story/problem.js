import db from '../localDb.js';

// Which problem statement the player opened, and how far they are in problem statement 1.
// Kept in the local database (table "game"), so a reload keeps the place.
const save = (key, value) => db.set('game', key, value);
const load = (key) => {
  db.adopt('game', key, `branch_shield_${key}`, String);
  return db.get('game', key);
};

/** Opens a problem statement from its start, so nobody is checked yet. */
export function setProblem(name) {
  save('problem', name);
  save('checked', '');
}
export const getProblem = () => load('problem') ?? 'paper-cut';

/** The IDs of the people whose logs and emails were both opened. */
export const getChecked = () => (load('checked') || '').split(',').filter(Boolean);
export function addChecked(id) {
  const all = [...new Set([...getChecked(), id])];
  save('checked', all.join(','));
  return all;
}
