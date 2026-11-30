import { ExportRecord } from '../export/ExportRecord';
import { ExportHistoryRepository } from '../ports/ExportHistoryRepository';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';
import { PendingChange } from './PendingChange';
import { ServerUnreachableError } from './ServerUnreachableError';

const { EXPORT } = PendingChange.KIND;

const ISSUE_OFFLINE =
  'Issuing needs a connection. An issue locks its items for everyone, so the server has to record it ' +
  'first. Your markups are saved on this device — issue again once you are back online.';

const issueWaits = (n) =>
  `${n} ${n === 1 ? 'change' : 'changes'} made offline ${n === 1 ? "hasn't" : "haven't"} reached the server yet. ` +
  `Issue once ${n === 1 ? 'it has' : 'they have'} synced, so the PDF matches what everyone else sees.`;

/**
 * Export history and seals with no connection.
 *
 * ===========================================================================
 * ISSUING WAITS FOR THE SERVER
 * ===========================================================================
 * An issue locks its items for everyone (D5). Issued from a device the server
 * cannot hear, a teammate could edit an item after it was issued, and the PDF
 * in the client's hands would no longer match. And while changes made offline
 * are still waiting, the PDF would show them before anyone else could. So an
 * issue is refused in both cases, with what to do instead. The refusal comes
 * after the PDF is built and before it is handed over — ExportService records
 * first — so no unrecorded issue ever leaves the app.
 *
 * A working copy locks nothing, so its record simply waits like any change.
 *
 * Seals are kept per sheet as the server last gave them, and an issue made
 * here is added to them, so an issued markup stays locked offline.
 */
export class OfflineExportHistoryRepository extends ExportHistoryRepository {
  static REPLAYS = [EXPORT];

  /**
   * @param {ExportHistoryRepository} server
   * @param {OfflineWork} work
   */
  constructor(server, work) {
    super();
    assertInstanceOf(server, ExportHistoryRepository, 'server export history');
    assertInstanceOf(work, OfflineWork, 'offline work');
    this.server = server;
    this.work = work;
  }

  async record(exportRecord) {
    if (!exportRecord.seals) {
      await this.work.write({
        send: () => this.server.record(exportRecord),
        change: async () => ({
          kind: EXPORT,
          sheetId: Object.keys(exportRecord.annotationIdsBySheet)[0] ?? null,
          data: exportRecord.toJSON(),
        }),
      });
      return;
    }

    const waiting = (await this.work.waiting((change) => change.isVisible)).length;
    if (waiting > 0) throw new Error(issueWaits(waiting));
    try {
      await this.server.record(exportRecord);
      this.work.status.markOnline();
    } catch (error) {
      if (!ServerUnreachableError.is(error)) throw error;
      this.work.status.markOffline();
      throw new Error(ISSUE_OFFLINE, { cause: error });
    }
    await this.#addSeals(exportRecord);
  }

  async listForDocument(documentName) {
    const found = await this.work.read({
      fetch: () => this.server.listForDocument(documentName),
      fallback: () => [],
    });
    const waiting = await this.work.waiting((change) => change.kind === EXPORT && change.data?.documentName === documentName);
    return [...waiting.map((change) => ExportRecord.fromJSON(change.data)).reverse(), ...found];
  }

  async sealedIdsForSheet(documentName, sheetId) {
    return this.work.read({
      fetch: () => this.server.sealedIdsForSheet(documentName, sheetId),
      copy: { name: 'seals', id: sheetId, save: (ids) => [...ids], load: (ids) => new Set(ids) },
    });
  }

  describe() {
    return 'Working copy exported';
  }

  /** @param {PendingChange} change */
  async replay(change) {
    await this.server.record(ExportRecord.fromJSON(change.data));
    return 'applied';
  }

  /** Only into seals this device already has: a partial set would pass for the whole. */
  async #addSeals(exportRecord) {
    for (const [sheetId, ids] of Object.entries(exportRecord.annotationIdsBySheet)) {
      const known = await this.work.readCopy('seals', sheetId);
      if (Array.isArray(known)) await this.work.writeCopy('seals', sheetId, [...new Set([...known, ...ids])]);
    }
  }
}
