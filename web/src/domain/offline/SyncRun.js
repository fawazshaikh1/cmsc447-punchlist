import { documentNameOf } from '../documents/sheetNames';
import { AnnotationRepository } from '../ports/AnnotationRepository';
import { ExportHistoryRepository } from '../ports/ExportHistoryRepository';
import { assertInstanceOf } from '../support/contracts';

/**
 * One pass through the waiting changes: what the server has now, read once
 * per sheet and kept up to date as changes land, and the conflicts found so
 * far, one per item.
 *
 * The server's copy is read fresh from the server itself — never this
 * device's copy, and never the service worker's — because the whole point is
 * to compare against what everyone else sees right now.
 */
export class SyncRun {
  /** @type {Map<string, Map<string, object>>} sheet -> markup id -> row */
  #sheets = new Map();
  /** @type {Map<string, Set<string>>} sheet -> issued markup ids */
  #seals = new Map();
  /** @type {Map<string, object>} item or change -> the conflict being built */
  #conflicts = new Map();

  /**
   * @param {object} server
   * @param {AnnotationRepository} server.annotations
   * @param {ExportHistoryRepository} server.exportHistory
   */
  constructor({ annotations, exportHistory }) {
    assertInstanceOf(annotations, AnnotationRepository, 'server annotations');
    assertInstanceOf(exportHistory, ExportHistoryRepository, 'server export history');
    this.annotations = annotations;
    this.exportHistory = exportHistory;
  }

  /**
   * The markup as the server has it now.
   * @param {string} sheetId
   * @param {string} annotationId
   * @returns {Promise<object|null>} Its JSON, or null when it is not there.
   */
  async serverCopy(sheetId, annotationId) {
    if (!this.#sheets.has(sheetId)) {
      const rows = new Map();
      for (const annotation of await this.annotations.listBySheet(sheetId)) rows.set(annotation.id, annotation.toJSON());
      this.#sheets.set(sheetId, rows);
    }
    return this.#sheets.get(sheetId).get(annotationId) ?? null;
  }

  /** After a change lands: what the server has now, without asking again. */
  remember(sheetId, annotationId, row) {
    const rows = this.#sheets.get(sheetId);
    if (!rows) return;
    if (row === null) rows.delete(annotationId);
    else rows.set(annotationId, row);
  }

  /** True when an issued PDF has locked the markup. */
  async isIssued(sheetId, annotationId) {
    if (!this.#seals.has(sheetId)) {
      this.#seals.set(sheetId, new Set(await this.exportHistory.sealedIdsForSheet(documentNameOf(sheetId), sheetId)));
    }
    return this.#seals.get(sheetId).has(annotationId);
  }

  /**
   * Records that `change` was not applied. A change to an item starts that
   * item's conflict, and later changes to it are folded in (see `folds`).
   *
   * @param {import('./PendingChange').PendingChange} change
   * @param {string} reason One of Conflict.REASON.
   * @param {{ message?: string, serverCopy?: object|null }} [details]
   * @returns {'conflict'}
   */
  conflict(change, reason, { message = '', serverCopy = null } = {}) {
    const key = change.editsItem ? `item:${change.annotationId}` : `change:${change.id}`;
    const held = this.#conflicts.get(key);
    if (held) {
      held.changes.push(change);
    } else {
      this.#conflicts.set(key, {
        userId: change.userId,
        reason,
        message,
        sheetId: change.sheetId,
        annotationId: change.annotationId,
        changes: [change],
        serverCopy,
      });
    }
    return 'conflict';
  }

  /** True when an earlier change to the same item was not applied. */
  folds(change) {
    return change.editsItem && this.#conflicts.has(`item:${change.annotationId}`);
  }

  /** Adds `change` to its item's conflict, unsent. */
  fold(change) {
    this.#conflicts.get(`item:${change.annotationId}`).changes.push(change);
  }

  /** What was not applied, as fields for a Conflict. */
  get conflicts() {
    return [...this.#conflicts.values()];
  }
}
