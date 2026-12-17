import { CORRECT } from '../demo/scoring.js';
import { personFile } from './personFile.js';

/** The choice at the coffee table that means: nobody here did it. */
export const NOBODY = 'nobody';

/**
 * Who really did it: the known answer for the built-in cases, else the strongest lead.
 * Returns an employee id, or NOBODY when the person in the logs was not to blame.
 */
export function culpritOf(c) {
  const known = CORRECT[c.case_id];
  if (known) return known.verdict === 'clear' ? NOBODY : known.employee_id;
  const [lead] = [...(c.persons_of_interest ?? [])].sort((a, b) => b.confidence - a.confidence);
  return lead?.employee_id ?? NOBODY;
}

/** Why the answer is right, in one sentence. */
export function reasonOf(c) {
  return CORRECT[c.case_id]?.why ?? 'The logs and the emails point to them, and nobody else did all of it.';
}

/**
 * What each person did, for their card at the table.
 * A person of interest shows the reasons detection found; anyone else shows what is in their file.
 */
export function activityOf(c, person) {
  if (person.isLead && person.reasons?.length) return person.reasons.slice(0, 3);
  const file = personFile(c, person.employee_id);
  const counts = `${file.emails.length} email${file.emails.length === 1 ? '' : 's'}, ${file.logs.length} log entr${file.logs.length === 1 ? 'y' : 'ies'} in the case`;
  const last = file.logs.at(-1)?.text;
  return last ? [counts, `Last seen: ${last}`] : [counts, 'Nothing unusual found'];
}

/** Checks a pick at the coffee table. */
export function checkDecision(c, pickedId) {
  return { right: pickedId === culpritOf(c), why: reasonOf(c) };
}
