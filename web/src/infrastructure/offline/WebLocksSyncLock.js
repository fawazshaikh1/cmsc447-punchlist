import { SyncLock } from '../../domain/ports/SyncLock';
import { InProcessSyncLock } from '../../domain/offline/InProcessSyncLock';

const NAME = 'punchlist-offline-sync';

/**
 * SyncLock over the Web Locks API, which every tab of this site shares.
 * TIER 3. Safari has it from 15.4; where it is missing this falls back to a
 * lock within the tab, which the sync survives (see InProcessSyncLock).
 */
export class WebLocksSyncLock extends SyncLock {
  /** @param {LockManager|undefined} [locks] Injectable for tests. */
  constructor(locks = globalThis.navigator?.locks) {
    super();
    this.locks = locks;
    this.fallback = new InProcessSyncLock();
  }

  exclusive(work) {
    if (typeof this.locks?.request !== 'function') return this.fallback.exclusive(work);
    return this.locks.request(NAME, { mode: 'exclusive' }, () => work());
  }
}
