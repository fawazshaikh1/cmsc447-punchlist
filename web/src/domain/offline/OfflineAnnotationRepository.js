import { AnnotationRegistry } from '../annotations/AnnotationRegistry';
import { AnnotationRepository } from '../ports/AnnotationRepository';
import { assertInstanceOf } from '../support/contracts';
import { Conflict } from './Conflict';
import { OfflineWork } from './OfflineWork';
import { canonicalMarkup } from './overlay';
import { markupName } from './markupName';
import { PendingChange } from './PendingChange';
import { ServerUnreachableError } from './ServerUnreachableError';

const { SAVE, DELETE } = PendingChange.KIND;

const toRows = (annotations) => annotations.map((annotation) => annotation.toJSON());
const fromRows = (rows) => rows.map((row) => AnnotationRegistry.tryFromJSON(row)).filter(Boolean);

/**
 * Markups that keep working with no connection (SCRUM-85, 86).
 *
 * A decorator, like the one-time upload's: the editor, the export and the
 * working-copy restore read and write an AnnotationRepository as before and
 * never learn whether a change went to the server or is waiting on this
 * device. See OfflineWork for the policy, and `replay` for how a waiting
 * change is sent — or not, when the server's copy has moved on.
 */
export class OfflineAnnotationRepository extends AnnotationRepository {
  static REPLAYS = [SAVE, DELETE];

  /**
   * @param {AnnotationRepository} server
   * @param {OfflineWork} work
   */
  constructor(server, work) {
    super();
    assertInstanceOf(server, AnnotationRepository, 'server repository');
    assertInstanceOf(work, OfflineWork, 'offline work');
    this.server = server;
    this.work = work;
  }

  async listBySheet(sheetId) {
    const found = await this.work.read({
      fetch: () => this.server.listBySheet(sheetId),
      copy: { name: 'sheet', id: sheetId, save: toRows, load: fromRows },
    });
    this.work.rememberSheets(found);
    return this.work.overlayMarkups(found, (change) => change.sheetId === sheetId);
  }

  async save(annotation) {
    const row = annotation.toJSON();
    this.work.rememberSheets([annotation]);
    await this.work.write({
      send: async () => {
        await this.server.save(annotation);
        await this.work.patchCopies(annotation.sheetId, annotation.id, row);
      },
      change: async () => ({
        kind: SAVE,
        sheetId: annotation.sheetId,
        annotationId: annotation.id,
        base: await this.work.knownCopy(annotation.sheetId, annotation.id),
        result: row,
      }),
    });
  }

  async delete(id) {
    const sheetId = await this.work.sheetOf(id);
    await this.work.write({
      send: async () => {
        await this.server.delete(id);
        if (sheetId) await this.work.patchCopies(sheetId, id, null);
      },
      change: async () => {
        if (!sheetId) {
          // Every delete follows a read of the sheet it is on, so this is a
          // markup this device never saw: there is nowhere to keep the change.
          throw new ServerUnreachableError('Cannot reach the Punch List server, and this markup is not on this device.');
        }
        return { kind: DELETE, sheetId, annotationId: id, base: await this.work.knownCopy(sheetId, id), result: null };
      },
    });
  }

  /**
   * As individual deletes, so each one is sent or kept like any other — the
   * editor clears a sheet the same way, to keep it undoable.
   */
  async clearSheet(sheetId) {
    for (const annotation of await this.listBySheet(sheetId)) await this.delete(annotation.id);
  }

  /**
   * @param {PendingChange} change
   * @returns {string} `Pin “Door hardware missing” added`
   */
  describe(change) {
    if (change.kind === DELETE) return `${markupName(change.base)} deleted`;
    return `${markupName(change.result)} ${change.base === null ? 'added' : 'changed'}`;
  }

  /**
   * Sends a waiting markup change — if the server still has the item as it
   * was when the change was made. SERVER WINS (FR-7.3):
   *
   *   server shows the result already     done; a retry, or another tab sent it
   *   server still has the base           applied, unless the item was issued
   *                                       since — an issue locks it
   *   anything else                       not applied: someone else changed or
   *                                       deleted it, and their copy stays
   *
   * @param {PendingChange} change
   * @param {import('./SyncRun').SyncRun} run
   * @returns {Promise<'applied'|'already'|'conflict'>}
   */
  async replay(change, run) {
    const now = await run.serverCopy(change.sheetId, change.annotationId);
    const current = now ? canonicalMarkup(now) : 'null';

    if (current === canonicalMarkup(change.result)) return 'already';
    if (current !== canonicalMarkup(change.base)) {
      return run.conflict(change, now ? Conflict.REASON.CHANGED : Conflict.REASON.DELETED, { serverCopy: now });
    }
    if (now && (await run.isIssued(change.sheetId, change.annotationId))) {
      return run.conflict(change, Conflict.REASON.ISSUED, { serverCopy: now });
    }

    if (change.kind === SAVE) await this.server.save(AnnotationRegistry.fromJSON(change.result));
    else await this.server.delete(change.annotationId);
    run.remember(change.sheetId, change.annotationId, change.result);
    await this.work.patchCopies(change.sheetId, change.annotationId, change.result);
    return 'applied';
  }
}
