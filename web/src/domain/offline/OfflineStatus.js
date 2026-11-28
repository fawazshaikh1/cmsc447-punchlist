/**
 * What the person is told about working offline (SCRUM-87): whether the
 * server is there, whether a sync is running, what is waiting, what was not
 * applied, and the last thing that went wrong.
 *
 * Observable rather than stored in React state, because the stores that know
 * — every offline decorator, the sync — are not components. `state` is one
 * frozen object that is replaced, never changed, so `useSyncExternalStore`
 * can compare it by identity.
 */
export class OfflineStatus {
  #state = Object.freeze({
    online: true,
    syncing: false,
    /** @type {import('./PendingChange').PendingChange[]} */
    waiting: [],
    /** @type {import('./Conflict').Conflict[]} */
    conflicts: [],
    /** @type {string|null} */
    lastError: null,
    /** @type {string|null} */
    lastSyncedAt: null,
  });

  #listeners = new Set();

  get state() {
    return this.#state;
  }

  /**
   * @param {() => void} listener
   * @returns {() => void} Unsubscribes.
   */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** @param {Partial<OfflineStatus['state']>} changes */
  update(changes) {
    const next = { ...this.#state, ...changes };
    if (Object.keys(next).every((key) => Object.is(next[key], this.#state[key]))) return;
    this.#state = Object.freeze(next);
    for (const listener of [...this.#listeners]) listener();
  }

  markOnline() {
    this.update({ online: true });
  }

  markOffline() {
    this.update({ online: false });
  }
}
