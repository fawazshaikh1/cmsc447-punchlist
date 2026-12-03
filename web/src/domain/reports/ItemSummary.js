import { PinStatus } from '../annotations/Pin';
import { CalendarDate } from '../details/CalendarDate';
import { MarkupFlagRegistry } from '../flags/MarkupFlagRegistry';
import { OverdueFlag } from '../flags/OverdueFlag';
import { PunchListRegistry } from '../punchlist/PunchListRegistry';

/**
 * Where a punch list stands: how many items are open, waiting for review and
 * closed, and how many are overdue.
 *
 * Shown on the project's home page and on a report's cover. One class for
 * both, so the dashboard and the PDF handed to the owner cannot disagree.
 *
 * An ITEM is whatever the punch list schedules — a kind registered with
 * PunchListRegistry (a pin, a task off the drawings). A box or a cloud is a
 * markup, not an item, and is not counted. Overdue is whatever the overdue
 * flag says, so the rule for it lives in one place (OverdueFlag).
 */
export class ItemSummary {
  /** @param {{ open?: number, readyForReview?: number, closed?: number, overdue?: number }} [counts] */
  constructor({ open = 0, readyForReview = 0, closed = 0, overdue = 0 } = {}) {
    this.open = open;
    this.readyForReview = readyForReview;
    this.closed = closed;
    this.overdue = overdue;
    Object.freeze(this);
  }

  /** Every item, whatever its status. */
  get total() {
    return this.open + this.readyForReview + this.closed;
  }

  /** Closed as a whole percentage of all items — 0 when there are none. */
  get percentClosed() {
    return this.total === 0 ? 0 : Math.round((this.closed / this.total) * 100);
  }

  /**
   * @param {import('../annotations/Annotation').Annotation[]} annotations
   *        Any markups; only the items among them are counted.
   * @param {{ today?: CalendarDate|Date }} [context] Today, for what is
   *        overdue. A Date is read as the day it is where the app runs.
   * @returns {ItemSummary}
   */
  static of(annotations, { today } = {}) {
    let open = 0;
    let readyForReview = 0;
    let closed = 0;
    let overdue = 0;

    for (const annotation of annotations ?? []) {
      if (!isItem(annotation)) continue;
      if (annotation.status === PinStatus.CLOSED) closed += 1;
      else if (annotation.status === PinStatus.READY_FOR_REVIEW) readyForReview += 1;
      else open += 1;
      if (isOverdue(annotation, { today })) overdue += 1;
    }

    return new ItemSummary({ open, readyForReview, closed, overdue });
  }
}

/** Whether a markup is a punch item — something the schedule lists. */
export function isItem(annotation) {
  return typeof annotation?.getKind === 'function' && PunchListRegistry.has(annotation.getKind());
}

/**
 * Whether an item is overdue today, by the registered overdue flag.
 * @param {import('../annotations/Annotation').Annotation} annotation
 * @param {{ today?: CalendarDate|Date }} context
 */
export function isOverdue(annotation, { today } = {}) {
  const day = today instanceof Date ? CalendarDate.fromLocalDate(today) : today;
  if (!day) return false;
  return MarkupFlagRegistry.flagsFor(annotation, { today: day }).some((flag) => flag.getId() === OverdueFlag.ID);
}
