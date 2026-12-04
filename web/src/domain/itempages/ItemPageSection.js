import { abstractMethod, enforceContract } from '../support/contracts';

/**
 * @typedef {object} ItemPageEntry
 * @property {string} lead Who and when — "Casey Collab (Metro Drywall),
 *           2026-12-01" — printed in bold.
 * @property {string} text What was said, wrapped under the lead.
 * @property {number} depth 0, or 1 for an answer to the entry before it,
 *           which is printed indented.
 */

/**
 * @typedef {object} ItemPageContent
 * @property {string} heading e.g. "Comments (3)".
 * @property {ItemPageEntry[]} entries In the order they are printed.
 */

/**
 * Something printed on each item's own page, after what is recorded about
 * it — CONTRACT.
 *
 * ===========================================================================
 * WHY A SECTION IS A CLASS OF ITS OWN
 * ===========================================================================
 * An item has a page in two documents: the issued PDF (PunchListDetailWriter)
 * and the punch list report (PdfLibReportRenderer). Each prints the same
 * things in its own style — the description, the details, the photos — and
 * each was written by hand. Comment threads would have been the fourth thing
 * each printed by hand, in two places, with two copies of how a thread is read
 * and worded.
 *
 * A section instead says WHAT to print — a heading and some entries — and the
 * two documents print it in their own style, with page breaks. The next one
 * (an item's history, a sign-off) is a new class and one line in the
 * composition root; neither document changes.
 *
 * Sections are given to the documents in ServiceContainer, not registered,
 * because they read from a server that only exists in server mode.
 */
export class ItemPageSection {
  /** Methods a concrete section must provide. @see enforceContract */
  static REQUIRED = ['getId', 'load'];

  constructor() {
    enforceContract(this, new.target, ItemPageSection);
  }

  /** @returns {string} Lowercase, hyphenated, e.g. 'comments'. Stable. */
  getId() {
    return abstractMethod('ItemPageSection', 'getId');
  }

  /**
   * Reads what the section prints, once for a whole document rather than
   * once per page — a 500-item issue must not make 500 trips to the server
   * for a section most items leave empty.
   *
   * @param {{ projectId: number|null, itemIds: string[] }} scope The project
   *        and every item the document has a page for.
   * @returns {Promise<Map<string, ItemPageContent>>} By item id. An item with
   *          nothing to print is left out, and its page has no such section.
   */
  async load(scope) {
    return abstractMethod('ItemPageSection', 'load', scope);
  }
}
