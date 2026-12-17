export const CASE_ID = 'CASE-001';
// The log lines that the answer shows
const CLUES = ['f-13473', 'e-13863', 'p-14734'];

/** Compares the player's pick with the strongest lead that detection found for the case. */
export function checkPick(caseFile, people, pickedId) {
  const [lead] = [...caseFile.persons_of_interest].sort((a, b) => b.confidence - a.confidence);
  const right = lead?.employee_id === pickedId;
  const person = people.find((p) => p.id === pickedId);
  return { right, name: person.name, clues: right ? person.logs.filter((l) => CLUES.includes(l.id)) : [] };
}
