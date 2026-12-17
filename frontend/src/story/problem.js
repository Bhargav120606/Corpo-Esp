// Which problem statement the player opened. The board and the computer in the office depend on it.
const KEY = 'branch_shield_problem';

export function setProblem(name) {
  try { window.sessionStorage.setItem(KEY, name); } catch { /* storage is blocked: the first problem is used */ }
}

export function getProblem() {
  try { return window.sessionStorage.getItem(KEY) ?? 'paper-cut'; } catch { return 'paper-cut'; }
}
