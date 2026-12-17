import { EMPLOYEE_DIRECTORY, OFFICE_COWORKERS } from '../demo/suspects.js';

const INVESTIGATOR = 'E001'; // Michael asks the questions, so he is not in the cast

// Problem statement 1 has a fixed cast, the same as in paperCut.json
const PAPER_CUT = ['E007', 'E008', 'E002', 'E003'].map((id) => ({ employee_id: id, ...EMPLOYEE_DIRECTORY[id] }));

/**
 * The four people of a case: first the persons of interest, then coworkers who may have seen something.
 * The Door and the Corkboard both use this list, so they always show the same people.
 */
export function doorCast(c) {
  const leads = c.persons_of_interest
    .filter((p) => p.employee_id !== INVESTIGATOR)
    .map((p) => ({ ...p, isLead: true, role: EMPLOYEE_DIRECTORY[p.employee_id]?.role || p.role || 'Staff' }));
  const known = new Set([INVESTIGATOR, ...leads.map((p) => p.employee_id)]);
  const office = c.case_id === 'CASE-001' ? PAPER_CUT : OFFICE_COWORKERS;
  const coworkers = office.filter((w) => !known.has(w.employee_id)).map((w) => ({ ...w, isLead: false }));
  return [...leads, ...coworkers].slice(0, 4);
}
