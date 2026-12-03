import { PinStatus } from '../annotations/Pin';

/**
 * Which items a report lists.
 *
 * Three, because those are the three questions asked of a punch list: "show
 * me everything" (the close-out record), "what is not signed off yet" (the
 * weekly meeting) and "what still needs work" (the list handed to a trade).
 */
export const ReportScope = Object.freeze({
  ALL: 'all',
  UNRESOLVED: 'unresolved',
  OPEN: 'open',
});

const STATUSES = Object.freeze({
  [ReportScope.ALL]: Object.freeze([PinStatus.OPEN, PinStatus.READY_FOR_REVIEW, PinStatus.CLOSED]),
  [ReportScope.UNRESOLVED]: Object.freeze([PinStatus.OPEN, PinStatus.READY_FOR_REVIEW]),
  [ReportScope.OPEN]: Object.freeze([PinStatus.OPEN]),
});

/** The choices, in the order they are offered, with the words for each. */
export const REPORT_SCOPES = Object.freeze([
  Object.freeze({ id: ReportScope.ALL, label: 'All items', hint: 'Open, ready for review and closed — the full record.' }),
  Object.freeze({ id: ReportScope.UNRESOLVED, label: 'Open and ready for review', hint: 'Everything not yet closed out.' }),
  Object.freeze({ id: ReportScope.OPEN, label: 'Open only', hint: 'What still needs work — for the trades.' }),
]);

/**
 * @param {string} scope One of ReportScope; anything else is treated as ALL.
 * @param {string} status A PinStatus.
 */
export function scopeIncludes(scope, status) {
  return (STATUSES[scope] ?? STATUSES[ReportScope.ALL]).includes(status);
}

/** "Open and ready for review" — printed on the cover. */
export function scopeLabel(scope) {
  return (REPORT_SCOPES.find((option) => option.id === scope) ?? REPORT_SCOPES[0]).label;
}
