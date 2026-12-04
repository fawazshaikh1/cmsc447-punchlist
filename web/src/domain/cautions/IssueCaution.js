import { abstractMethod, enforceContract } from '../support/contracts';

/**
 * Something worth raising about a markup before it is issued — CONTRACT.
 *
 * ===========================================================================
 * WHY THIS IS NEITHER A RULE NOR A FLAG
 * ===========================================================================
 * A rule (AnnotationRuleRegistry) says whether a markup is complete, and the
 * issue question already counts the incomplete ones. A flag (MarkupFlagRegistry)
 * is worth a second look on the sheet, at any time — overdue, say, which is no
 * reason to hold an issue back.
 *
 * A caution sits between the two. It does not stop the issue, but it is
 * something that can still be put right now and cannot be once the markup is
 * locked — a pin carried to a revised sheet whose place nobody has checked.
 * So the question names it above the explanation of permanence, while the
 * user can still cancel (K-5).
 *
 * The question shows every registered caution that applies, in registration
 * order, without naming any of them. The next one is a class in this folder
 * and one line in its index.js.
 */
export class IssueCaution {
  /** Methods a concrete caution must provide. @see enforceContract */
  static REQUIRED = ['getId', 'appliesTo', 'describe'];

  constructor() {
    enforceContract(this, new.target, IssueCaution);
  }

  /** @returns {string} Lowercase, hyphenated, e.g. 'sheet-revised'. Stable. */
  getId() {
    return abstractMethod('IssueCaution', 'getId');
  }

  /**
   * Whether this caution applies to one markup the issue is about to lock.
   * Should not throw; the registry treats one that does as not applying.
   *
   * @param {import('../annotations/Annotation').Annotation} annotation
   * @returns {boolean}
   */
  appliesTo(annotation) {
    return abstractMethod('IssueCaution', 'appliesTo', annotation);
  }

  /**
   * What the question says. Only called with a count of 1 or more.
   *
   * @param {number} count How many of the markups it applies to.
   * @returns {{ headline: string, detail: string }} The headline is shown in
   *          bold — the fact — and the detail after it: why it matters once
   *          issued, and what to do instead.
   */
  describe(count) {
    return abstractMethod('IssueCaution', 'describe', count);
  }
}
