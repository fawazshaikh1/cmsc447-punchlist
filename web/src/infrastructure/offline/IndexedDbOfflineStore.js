import { OfflineStore } from '../../domain/ports/OfflineStore';

const DB_NAME = 'punchlist-offline';
const DB_VERSION = 1;
const STORE = 'kv';

/**
 * OfflineStore on IndexedDB. TIER 3.
 *
 * IndexedDB rather than localStorage for the reason in the port: a share of
 * free disk, not five megabytes, so a sheet of freehand ink or a long day of
 * waiting changes fits. Its own database, separate from the photo store, so
 * clearing one never takes the other with it.
 *
 * Every write resolves when its transaction COMMITS, not when the request
 * succeeds — the same rule as IndexedDbMediaStore, for the same reason: a
 * change reported as kept must survive the tab being closed a moment later.
 */
export class IndexedDbOfflineStore extends OfflineStore {
  /** @param {IDBFactory} [factory] Injectable for tests. */
  constructor(factory = globalThis.indexedDB) {
    super();
    this.factory = factory;
    /** @type {Promise<IDBDatabase>|null} */
    this.connection = null;
  }

  async read(key) {
    const db = await this.#open();
    return this.#transact(db, 'readonly', (store) => store.get(key));
  }

  async write(key, value) {
    const db = await this.#open();
    await this.#transact(db, 'readwrite', (store) => store.put(value, key));
  }

  async remove(key) {
    const db = await this.#open();
    await this.#transact(db, 'readwrite', (store) => store.delete(key));
  }

  async keys(prefix) {
    const db = await this.#open();
    // Keys sort as strings, so everything with the prefix sits between it and
    // the prefix followed by the highest character.
    const range = IDBKeyRange.bound(prefix, `${prefix}￿`);
    const keys = await this.#transact(db, 'readonly', (store) => store.getAllKeys(range));
    return keys.map(String).sort();
  }

  // --- internals ----------------------------------------------------------

  /** Opens once; a failed open is not cached (see IndexedDbMediaStore). */
  #open() {
    if (this.connection) return this.connection;

    this.connection = new Promise((resolve, reject) => {
      if (!this.factory) {
        reject(new Error('IndexedDB is not available in this browser, so work cannot be kept offline.'));
        return;
      }
      const request = this.factory.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open the offline store.'));
      request.onblocked = () => reject(new Error('The offline store is blocked by another tab.'));
    });

    this.connection.catch(() => {
      this.connection = null;
    });
    return this.connection;
  }

  #transact(db, mode, operate) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = operate(tx.objectStore(STORE));
      let result;
      request.onsuccess = () => {
        result = request.result;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error('The offline store rejected the operation.'));
      tx.onabort = () => reject(tx.error ?? new Error('The offline store ran out of space.'));
    });
  }
}
