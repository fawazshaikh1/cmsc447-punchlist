import { CalendarDate } from '../details/CalendarDate';
import { DueDateField } from '../details/fields/DueDateField';

/**
 * Which issue sealed each markup, so a locked markup can say when it was issued
 * and by whom — SRS use case 4: a change to a sealed markup is "refused, with
 * the issue date shown" (testing report, defect D-05).
 *
 * ===========================================================================
 * WHY THIS IS READ FROM THE EXPORT HISTORY
 * ===========================================================================
 * The seal is still just the set of locked ids (ActiveSeals) — a markup is
 * sealed because a flattened export held it, not because of a field on the
 * markup. The same records have always said who issued what and when; this
 * reads that answer back out of them rather than storing a second copy.
 *
 * A re-issue carries the markups an earlier issue locked ("issued again as
 * they are"), so the issue that SEALED a markup is the FIRST flattened one
 * holding it, not the latest.
 */

/**
 * @typedef {object} SealingIssue
 * @property {string} at ISO-8601 time of the issue, as ExportRecord keeps it.
 * @property {string} by Who issued it: `Name (Company)`.
 */

/** The application's one way of writing a day: "1 Dec 2026". */
const DAY = new DueDateField();

/**
 * @param {import('./ExportRecord').ExportRecord[]} records In any order.
 * @returns {Map<string, SealingIssue>} Annotation id -> the issue that sealed it.
 */
export function issuesThatSealed(records) {
  const earliestFirst = records
    .filter((exported) => exported.seals)
    .sort((a, b) => Date.parse(a.exportedAt) - Date.parse(b.exportedAt));

  const sealedBy = new Map();
  for (const exported of earliestFirst) {
    for (const ids of Object.values(exported.annotationIdsBySheet)) {
      for (const id of ids) {
        if (!sealedBy.has(id)) sealedBy.set(id, { at: exported.exportedAt, by: exported.exportedBy });
      }
    }
  }
  return sealedBy;
}

/**
 * "on 1 Dec 2026 by Avery Admin (Apex GC)". The day is the one on the reader's
 * own calendar, the same way a due date is written.
 *
 * @param {SealingIssue} issue
 * @returns {string} Empty when there is nothing to say.
 */
export function describeIssue({ at, by }) {
  const when = new Date(at);
  const day = Number.isNaN(when.getTime()) ? '' : DAY.format(CalendarDate.fromLocalDate(when).toString());
  return [day && `on ${day}`, by && `by ${by}`].filter(Boolean).join(' ');
}
