// What the boss says in problem statement 1, so the player always knows the next step.
const people = (n) => (n === 1 ? '1 person' : `${n} people`);

/** In the office. goal is the place with the arrow, ask shows the "Who did it?" button. */
export function officeGuide({ total, checked, talked, solved }) {
  if (solved) return { text: 'Case solved. We found out who it was!', mood: 'calm' };
  if (talked >= total) return { text: 'I talked to everyone. Now I know who did it.', goal: null, ask: true, mood: 'angry' };
  if (talked) return { text: `I still have ${people(total - talked)} to talk to. Or do I already know who did it?`, goal: 'door', ask: true, mood: 'angry' };
  if (checked >= total) return { text: 'Okay, now I think I should go talk to them one on one. Go to the door and press E.', goal: 'door', mood: 'angry' };
  if (checked) return { text: `I still have to check ${people(total - checked)}. Back to the computer.`, goal: 'computer', mood: 'worried' };
  return { text: 'I think I should go check the computer. That is where the logs are. Walk there and press E.', goal: 'computer', mood: 'worried' };
}

/** At the computer. point is the part of the page that lights up: people, emails or back. */
export function computerGuide({ total, checked, name, emailsOpen, isChecked }) {
  if (name && !emailsOpen && !isChecked) return { text: `So this is what ${name} did that day. Now press Emails. I should check what emails they are sending.`, point: 'emails' };
  if (checked >= total) return { text: 'I have seen everyone. Press Back to office when you are ready.', point: 'back' };
  if (!name) return { text: 'Pick a person and read their logs. I should check each and every one.', point: 'people' };
  return { text: `Look closely. Is anything strange here? Then pick the next person. ${people(total - checked)} left.`, point: 'people' };
}
