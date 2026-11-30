import { ChangeRecord } from '../audit/ChangeRecord';
import { Actor } from '../identity/Actor';
import { ChangeLogRepository } from '../ports/ChangeLogRepository';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';
import { PendingChange } from './PendingChange';

const { HISTORY } = PendingChange.KIND;
const isHistory = (change) => change.kind === HISTORY;
const recordOf = (change) => ChangeRecord.fromJSON(change.data, Actor);

/**
 * Change history with no connection. A record made offline waits with the
 * change it describes and is sent after it, keeping the moment it was made —
 * so history says when the work was done, not when the tablet found signal.
 * If that change is not applied, the record is dropped with it: history must
 * not describe something that did not happen.
 */
export class OfflineChangeLogRepository extends ChangeLogRepository {
  static REPLAYS = [HISTORY];

  /**
   * @param {ChangeLogRepository} server
   * @param {OfflineWork} work
   */
  constructor(server, work) {
    super();
    assertInstanceOf(server, ChangeLogRepository, 'server change log');
    assertInstanceOf(work, OfflineWork, 'offline work');
    this.server = server;
    this.work = work;
  }

  async record(change) {
    await this.work.write({
      send: () => this.server.record(change),
      change: async () => ({ kind: HISTORY, sheetId: change.sheetId, annotationId: change.annotationId, data: change.toJSON() }),
    });
  }

  /** Newest first, so what is waiting — the newest — comes first. */
  async listForAnnotation(sheetId, annotationId) {
    const found = await this.work.read({
      fetch: () => this.server.listForAnnotation(sheetId, annotationId),
      fallback: () => [],
    });
    const waiting = await this.work.waiting((change) => isHistory(change) && change.annotationId === annotationId);
    return [...waiting.map(recordOf).reverse(), ...found];
  }

  async latestBySheet(sheetId) {
    const found = await this.work.read({
      fetch: () => this.server.latestBySheet(sheetId),
      fallback: () => new Map(),
    });
    const latest = new Map(found);
    for (const change of await this.work.waiting((c) => isHistory(c) && c.sheetId === sheetId)) {
      latest.set(change.annotationId, recordOf(change));
    }
    return latest;
  }

  /** Not listed on its own: it describes another change. */
  describe() {
    return null;
  }

  /** @param {PendingChange} change */
  async replay(change) {
    await this.server.record(recordOf(change));
    return 'applied';
  }
}
