import { SyncLock } from '../ports/SyncLock';

/**
 * One sync at a time within this tab. The lock for tests, and for a browser
 * without Web Locks — where two tabs could still overlap, which the sync
 * survives (a change the server already has counts as done) at the cost of a
 * wasted request.
 */
export class InProcessSyncLock extends SyncLock {
  #tail = Promise.resolve();

  exclusive(work) {
    const run = this.#tail.then(() => work());
    this.#tail = run.catch(() => {});
    return run;
  }
}
