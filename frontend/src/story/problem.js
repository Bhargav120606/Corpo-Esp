// Which problem statement the player opened, and how far they are in problem statement 1.
const PROBLEM = 'branch_shield_problem';
const CHECKED = 'branch_shield_checked';

// The same page keeps working when the browser blocks storage.
const memory = new Map();
const save = (key, value) => {
  memory.set(key, value);
  try { window.sessionStorage.setItem(key, value); } catch { /* memory is enough until a reload */ }
};
const load = (key) => {
  try { return window.sessionStorage.getItem(key) ?? memory.get(key); } catch { return memory.get(key); }
};

/** Opens a problem statement from its start, so nobody is checked yet. */
export function setProblem(name) {
  save(PROBLEM, name);
  save(CHECKED, '');
}
export const getProblem = () => load(PROBLEM) ?? 'paper-cut';

/** The IDs of the people whose logs and emails were both opened. */
export const getChecked = () => (load(CHECKED) || '').split(',').filter(Boolean);
export function addChecked(id) {
  const all = [...new Set([...getChecked(), id])];
  save(CHECKED, all.join(','));
  return all;
}
