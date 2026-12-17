// What the boss says in problem statement 1, so the player always knows the next step.
const people = (n) => (n === 1 ? '1 person' : `${n} people`);

/** In the office. goal is the place with the arrow, ask shows the "Who did it?" button. */
export function officeGuide({ total, checked, talked, solved }) {
  if (solved) return { text: 'Case solved. We found out who it was!', mood: 'calm' };
  if (talked >= total) return { text: 'I talked to everyone. Now I know who did it.', goal: null, ask: true, mood: 'angry' };
  if (talked) return { text: `I still have ${people(total - talked)} to talk to. Or do I already know who did it?`, goal: 'door', ask: true, mood: 'angry' };
  if (checked) return { text: 'Okay, now I think I should go talk to them one on one. Go to the door and press E.', goal: 'door', mood: 'angry' };
  return { text: 'I should go check the emails on the computer. Walk there and press E.', goal: 'computer', mood: 'worried' };
}

/** At the computer. Reading one person's emails is enough. point is the part of the page that lights up: people, emails or back. */
export function computerGuide({ checked, name }) {
  if (checked) return { text: 'Done. Press Back to office when you are ready.', point: 'back' };
  if (name) return { text: 'Now press Emails.', point: 'emails' };
  return { text: 'Check the emails. Pick a person to start.', point: 'people' };
}
