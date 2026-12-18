// Whether a Mystery Spy case is the one being played. The Mail app reads this to show the spy's mail.
const KEY = 'branch_shield_mystery_active';

export function isMysteryActive() {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setMysteryActive(active) {
  try {
    if (active) sessionStorage.setItem(KEY, '1');
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the Mail app simply shows the normal mailbox
  }
}
