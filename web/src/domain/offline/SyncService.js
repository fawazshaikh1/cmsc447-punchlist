import { EditNotPermittedError } from '../policy/EditNotPermittedError';
import { AnnotationRepository } from '../ports/AnnotationRepository';
import { ExportHistoryRepository } from '../ports/ExportHistoryRepository';
import { SyncLock } from '../ports/SyncLock';
import { assertInstanceOf } from '../support/contracts';
import { Conflict } from './Conflict';
import { OfflineWork } from './OfflineWork';
import { ServerUnreachableError } from './ServerUnreachableError';
import { SyncRun } from './SyncRun';

/**
 * Sends the waiting changes, oldest first (SCRUM-86), and lists what the
 * server's copy won against (SCRUM-87).
 *
 * ===========================================================================
 * WHO SENDS WHAT
 * ===========================================================================
 * Each offline store replays its own kinds of change — it knows what it
 * queued (`static REPLAYS`, `replay(change, run)`). This service owns only
 * what is common: one sync at a time, the order, and what an outcome means:
 *
 *   replayed, or the server already had it   done; off the queue
 *   the server's copy won                    a conflict, with the reason
 *   refused (4xx)                            a conflict, in the server's words
 *   nothing answered                         stop; the rest waits, in order
 *   signed out (401), or a server error      stop; said in the status, and
 *                                            tried again next time
 *
 * A refusal is final, so it is not kept. Silence and server errors are not,
 * so the change stays exactly where it was in the queue.
 */
export class SyncService {
  /** @type {Map<string, { replay: Function }>} */
  #byKind = new Map();
  /** @type {Promise<object>|null} */
  #running = null;

  /**
   * @param {object} deps
   * @param {OfflineWork} deps.work
   * @param {{ replay: Function, constructor: { REPLAYS: string[] } }[]} deps.stores
   * @param {AnnotationRepository} deps.annotations The server's, for the server's copy.
   * @param {ExportHistoryRepository} deps.exportHistory The server's, for seals.
   * @param {SyncLock} deps.lock
   */
  constructor({ work, stores, annotations, exportHistory, lock }) {
    assertInstanceOf(work, OfflineWork, 'offline work');
    assertInstanceOf(lock, SyncLock, 'sync lock');
    assertInstanceOf(annotations, AnnotationRepository, 'server annotations');
    assertInstanceOf(exportHistory, ExportHistoryRepository, 'server export history');
    for (const store of stores) {
      for (const kind of store.constructor.REPLAYS ?? []) this.#byKind.set(kind, store);
    }
    this.work = work;
    this.annotations = annotations;
    this.exportHistory = exportHistory;
    this.lock = lock;
  }

  /**
   * Sends what is waiting. A second call while one runs gets the same run.
   * @returns {Promise<{ applied: number, conflicts: Conflict[], stopped: null|'offline'|'error' }>}
   */
  run() {
    if (!this.#running) {
      this.#running = this.#run().finally(() => {
        this.#running = null;
      });
    }
    return this.#running;
  }

  async #run() {
    const userId = this.work.userId;
    if (!userId) return { applied: 0, conflicts: [], stopped: null };

    this.work.status.update({ syncing: true });
    try {
      return await this.lock.exclusive(() => this.#replayAll(userId));
    } finally {
      this.work.status.update({ syncing: false });
      await this.work.refresh();
    }
  }

  async #replayAll(userId) {
    const { queue, status } = this.work;
    const run = new SyncRun({ annotations: this.annotations, exportHistory: this.exportHistory });
    let applied = 0;
    let stopped = null;

    for (const change of await queue.pending(userId, { fresh: true })) {
      if (run.folds(change)) {
        run.fold(change);
        await queue.remove(change);
        continue;
      }
      const store = this.#byKind.get(change.kind);
      try {
        if (!store) throw Object.assign(new Error('This version of the app cannot send this change.'), { status: 400 });
        const outcome = await store.replay(change, run);
        status.markOnline();
        if (outcome !== 'conflict') applied += 1;
        await queue.remove(change);
      } catch (error) {
        if (ServerUnreachableError.is(error)) {
          status.markOffline();
          stopped = 'offline';
          break;
        }
        const code = typeof error?.status === 'number' ? error.status : null;
        if (error instanceof EditNotPermittedError || (code !== null && code >= 400 && code < 500 && code !== 401)) {
          run.conflict(change, Conflict.REASON.REFUSED, { message: error.message });
          await queue.remove(change);
          continue;
        }
        status.update({
          lastError:
            code === 401
              ? 'Your session ended. Sign in again to send the changes waiting on this device.'
              : `Could not send a waiting change: ${error?.message ?? error}`,
        });
        stopped = 'error';
        break;
      }
    }

    const conflicts = [];
    for (const fields of run.conflicts) conflicts.push(await queue.addConflict(fields));
    if (!stopped) status.update({ lastError: null, lastSyncedAt: this.work.now().toISOString() });
    return { applied, conflicts, stopped };
  }
}
