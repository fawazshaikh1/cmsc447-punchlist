import { AppShell } from '../ports/AppShell';
import { IdGenerator } from '../ports/IdGenerator';
import { IdentityProvider } from '../ports/IdentityProvider';
import { OfflineStore } from '../ports/OfflineStore';
import { SyncLock } from '../ports/SyncLock';
import { assertInstanceOf } from '../support/contracts';
import { InProcessSyncLock } from './InProcessSyncLock';
import { OfflineAnnotationRepository } from './OfflineAnnotationRepository';
import { OfflineChangeLogRepository } from './OfflineChangeLogRepository';
import { OfflineCommentRepository } from './OfflineCommentRepository';
import { OfflineExportHistoryRepository } from './OfflineExportHistoryRepository';
import { OfflineItemPhotoRepository } from './OfflineItemPhotoRepository';
import { OfflineMediaStore } from './OfflineMediaStore';
import { OfflineProjectRepository } from './OfflineProjectRepository';
import { OfflineQueue } from './OfflineQueue';
import { OfflineStatus } from './OfflineStatus';
import { OfflineWork } from './OfflineWork';
import { ServerUnreachableError } from './ServerUnreachableError';
import { SyncService } from './SyncService';

/**
 * Working offline, assembled (SCRUM-59). The composition root hands each
 * server store to the matching method and uses what comes back in its place;
 * the presentation reads `status` and calls `sync`, `check` and `dismiss`.
 *
 * Nothing here knows about service workers, IndexedDB or fetch: those arrive
 * through the ports, which is what lets all of it be checked in Node
 * (scripts/verify-offline.mjs).
 */
export class OfflineMode {
  #stores = [];
  #server = {};
  /** @type {SyncService|null} */
  #sync = null;

  /**
   * @param {object} deps
   * @param {OfflineStore} deps.store What this device keeps.
   * @param {IdentityProvider} deps.identity Whose work it is.
   * @param {IdGenerator} deps.ids
   * @param {import('../ports/ServerProbe').ServerProbe} deps.probe
   * @param {SyncLock} [deps.lock] One sync at a time.
   * @param {AppShell|null} [deps.shell] Keeps the app itself on the device.
   * @param {() => Date} [deps.now]
   */
  constructor({ store, identity, ids, probe, lock = new InProcessSyncLock(), shell = null, now = () => new Date() }) {
    assertInstanceOf(store, OfflineStore, 'offline store');
    assertInstanceOf(identity, IdentityProvider, 'identity');
    assertInstanceOf(ids, IdGenerator, 'ids');
    if (typeof probe?.ping !== 'function') throw new TypeError('OfflineMode needs a ServerProbe.');
    assertInstanceOf(lock, SyncLock, 'sync lock');
    if (shell !== null) assertInstanceOf(shell, AppShell, 'app shell');

    this.status = new OfflineStatus();
    this.work = new OfflineWork({ queue: new OfflineQueue(store, { ids, now }), status: this.status, identity, now });
    this.ids = ids;
    this.probe = probe;
    this.lock = lock;
    this.shell = shell;
  }

  /** @param {import('../ports/AnnotationRepository').AnnotationRepository} server */
  annotations(server) {
    this.#server.annotations = server;
    return this.#keep(new OfflineAnnotationRepository(server, this.work));
  }

  /** @param {import('../ports/ChangeLogRepository').ChangeLogRepository} server */
  changeLog(server) {
    return this.#keep(new OfflineChangeLogRepository(server, this.work));
  }

  /** @param {import('../ports/ExportHistoryRepository').ExportHistoryRepository} server */
  exportHistory(server) {
    this.#server.exportHistory = server;
    return this.#keep(new OfflineExportHistoryRepository(server, this.work));
  }

  /** @param {import('../ports/ProjectRepository').ProjectRepository} server */
  projects(server) {
    return new OfflineProjectRepository(server, this.work);
  }

  /** @param {import('../ports/CommentRepository').CommentRepository} server */
  comments(server) {
    return this.#keep(new OfflineCommentRepository(server, this.work, { ids: this.ids }));
  }

  /** @param {import('../ports/ItemPhotoRepository').ItemPhotoRepository} server */
  itemPhotos(server) {
    return this.#keep(new OfflineItemPhotoRepository(server, this.work, { ids: this.ids }));
  }

  /**
   * @param {import('../ports/MediaStore').MediaStore} inner What the app uses for photos.
   * @param {{ server: import('../ports/MediaStore').MediaStore, local: import('../ports/MediaStore').MediaStore }} parts
   */
  media(inner, parts) {
    return this.#keep(new OfflineMediaStore(inner, parts, this.work));
  }

  /** Keeps the app on this device and reads what is waiting. */
  async start() {
    await this.shell?.keep();
    await this.work.refresh();
  }

  /** Sends what is waiting; see SyncService. */
  sync() {
    if (!this.#sync) {
      this.#sync = new SyncService({
        work: this.work,
        stores: this.#stores,
        annotations: this.#server.annotations,
        exportHistory: this.#server.exportHistory,
        lock: this.lock,
      });
    }
    return this.#sync.run();
  }

  /**
   * Asks whether the server is there, for when nothing else would notice.
   * Any answer at all — even an error page — means it is.
   * @returns {Promise<boolean>}
   */
  async check() {
    try {
      await this.probe.ping();
    } catch (error) {
      if (ServerUnreachableError.is(error)) {
        this.status.markOffline();
        return false;
      }
    }
    this.status.markOnline();
    return true;
  }

  /**
   * What a waiting change did, as a person would say it — asked of the store
   * that made it. Null for one that only accompanies another (a history
   * entry, a photo's bytes), which is not listed on its own.
   *
   * @param {import('./PendingChange').PendingChange} change
   * @returns {string|null}
   */
  describe(change) {
    const store = this.#stores.find((candidate) => candidate.constructor.REPLAYS.includes(change.kind));
    return store ? store.describe(change) : null;
  }

  /** @param {string} conflictId Seen; no longer listed. */
  async dismiss(conflictId) {
    await this.work.queue.dismiss(conflictId);
    await this.work.refresh();
  }

  /** Re-reads what is waiting — after the person signed in or switched. */
  refresh() {
    return this.work.refresh();
  }

  #keep(store) {
    this.#stores.push(store);
    return store;
  }
}
