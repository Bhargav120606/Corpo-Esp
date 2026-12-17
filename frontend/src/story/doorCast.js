import { OFFICE_COWORKERS } from '../demo/suspects.js';

const INVESTIGATOR = 'E001'; // Michael asks the questions, so he is not in the cast

/**
 * The four people of a case: first the persons of interest, then coworkers who may have seen something.
 * The Door and the Corkboard both use this list, so they always show the same people.
 */
export function doorCast(c) {
  const leads = c.persons_of_interest.filter((p) => p.employee_id !== INVESTIGATOR).map((p) => ({ ...p, isLead: true, role: p.role || 'Case Lead' }));
  const known = new Set([INVESTIGATOR, ...leads.map((p) => p.employee_id)]);
  const coworkers = OFFICE_COWORKERS.filter((w) => !known.has(w.employee_id)).map((w) => ({ ...w, isLead: false }));
  return [...leads, ...coworkers].slice(0, 4);
}
