import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * CONTRACT — runs one sync at a time, across every tab of the app on this
 * device.
 *
 * Two tabs replaying the same waiting changes would each check the server's
 * copy before the other had written it, and one would report a conflict with
 * itself. A lock makes the second wait, and by then the work is done.
 *
 *   InProcessSyncLock (domain/offline)    one tab: tests, and browsers without
 *                                         Web Locks
 *   WebLocksSyncLock (infrastructure)     navigator.locks, shared by every tab
 */
export class SyncLock {
  static REQUIRED = ['exclusive'];

  constructor() {
    enforceContract(this, new.target, SyncLock);
  }

  /**
   * Runs `work` once nothing else holds the lock.
   * @template T
   * @param {() => Promise<T>} work
   * @returns {Promise<T>}
   */
  exclusive(work) {
    return abstractMethod('SyncLock', 'exclusive', work);
  }
}
