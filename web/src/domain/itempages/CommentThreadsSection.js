import { threadsOf } from '../comments/threadsOf';
import { CalendarDate } from '../details/CalendarDate';
import { CommentRepository } from '../ports/CommentRepository';
import { assertInstanceOf } from '../support/contracts';
import { ItemPageSection } from './ItemPageSection';

/**
 * An item's comment threads, on its page in the issued PDF and the report
 * (SRS 4.9.2, spec 7.1): who said what and when, oldest first, each reply
 * under the comment it answers — as the item's panel shows them.
 *
 * Reads the project's comment counts first, in one request, and then only
 * the items something was said about. A 500-item set with comments on a
 * dozen items costs thirteen reads, not five hundred.
 */
export class CommentThreadsSection extends ItemPageSection {
  static ID = 'comments';

  /**
   * @param {CommentRepository|null} comments Null in browser mode, where
   *        nobody comments, and the section prints nothing.
   */
  constructor(comments) {
    super();
    if (comments !== null) assertInstanceOf(comments, CommentRepository, 'comments');
    this.comments = comments;
  }

  getId() {
    return CommentThreadsSection.ID;
  }

  async load({ projectId, itemIds }) {
    const found = new Map();
    if (!this.comments || projectId === null || projectId === undefined) return found;

    const counts = await this.comments.counts(projectId);
    for (const itemId of new Set(itemIds)) {
      if (!((counts.get(itemId) ?? 0) > 0)) continue;
      const comments = await this.comments.listFor(itemId);
      if (comments.length === 0) continue;
      found.set(itemId, {
        heading: `Comments (${comments.length})`,
        entries: threadsOf(comments).flatMap(({ comment, replies }) => [
          entryOf(comment, 0),
          ...replies.map((reply) => entryOf(reply, 1)),
        ]),
      });
    }
    return found;
  }
}

/** @returns {import('./ItemPageSection').ItemPageEntry} */
function entryOf(comment, depth) {
  const at = new Date(comment.at);
  // The day as the person reading the PDF counts days, like every other date
  // printed on the item's page.
  const when = Number.isNaN(at.valueOf()) ? '' : `, ${CalendarDate.fromLocalDate(at)}`;
  return { lead: `${comment.author}${when}`, text: comment.text, depth };
}
