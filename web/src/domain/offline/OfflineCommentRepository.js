import { Comment } from '../comments/Comment';
import { CommentRepository } from '../ports/CommentRepository';
import { IdGenerator } from '../ports/IdGenerator';
import { SheetScope } from '../projects/SheetScope';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';
import { PendingChange } from './PendingChange';

const { COMMENT } = PendingChange.KIND;

const commentOf = (change) =>
  Comment.fromRecord({
    id: change.data.id,
    annotationId: change.annotationId,
    sheetId: change.sheetId,
    detail: change.data.text,
    actor: change.data.author,
    at: change.data.at,
    replyTo: change.data.replyTo,
  });

/**
 * Comments and replies with no connection. A comment written offline is in
 * its thread straight away, and is sent with the id and the time it was
 * written: the server ignores a repeated id, so sending it twice is harmless,
 * and the thread keeps the order in which people actually spoke. A reply to a
 * comment that is itself still waiting is sent after it, as the server needs.
 */
export class OfflineCommentRepository extends CommentRepository {
  static REPLAYS = [COMMENT];

  /**
   * @param {CommentRepository} server
   * @param {OfflineWork} work
   * @param {{ ids: IdGenerator }} deps
   */
  constructor(server, work, { ids }) {
    super();
    assertInstanceOf(server, CommentRepository, 'server comments');
    assertInstanceOf(work, OfflineWork, 'offline work');
    assertInstanceOf(ids, IdGenerator, 'ids');
    this.server = server;
    this.work = work;
    this.ids = ids;
  }

  async listFor(annotationId) {
    const found = await this.work.read({ fetch: () => this.server.listFor(annotationId), fallback: () => [] });
    const waiting = await this.work.waiting((change) => change.kind === COMMENT && change.annotationId === annotationId);
    return [...found, ...waiting.map(commentOf)];
  }

  async post({ sheetId, annotationId, text, replyTo = '' }) {
    const comment = { sheetId, annotationId, text: String(text).trim(), replyTo, id: this.ids.next(), at: this.work.now().toISOString() };
    await this.work.write({
      send: () => this.server.post(comment),
      change: async () => ({ kind: COMMENT, sheetId, annotationId, data: { ...comment, author: this.work.actor.toJSON() } }),
    });
  }

  async counts(projectId) {
    const found = await this.work.read({ fetch: () => this.server.counts(projectId), fallback: () => new Map() });
    const counts = new Map(found);
    const inProject = (change) => change.kind === COMMENT && SheetScope.projectOf(change.sheetId) === Number(projectId);
    for (const change of await this.work.waiting(inProject)) {
      counts.set(change.annotationId, (counts.get(change.annotationId) ?? 0) + 1);
    }
    return counts;
  }

  /** @param {PendingChange} change */
  describe(change) {
    return `Comment “${String(change.data?.text ?? '').trim()}”`;
  }

  /** @param {PendingChange} change */
  async replay(change) {
    const { sheetId, annotationId, text, replyTo, id, at } = change.data;
    await this.server.post({ sheetId, annotationId, text, replyTo, id, at });
    return 'applied';
  }
}
