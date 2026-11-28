import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * CONTRACT — a small key-value store on this device, for working offline
 * (SCRUM-59).
 *
 * Holds the changes waiting to reach the server, the ones the server did not
 * accept, and the last copy the server gave of each sheet. Values are plain
 * JSON; anything richer is rebuilt by the domain that wrote it.
 *
 * Asynchronous because the real one is IndexedDB: localStorage's few
 * megabytes would be filled by one sheet of freehand ink, and a full store
 * that silently drops a waiting change is the one failure this exists to
 * prevent.
 *
 * ---------------------------------------------------------------------------
 * IMPLEMENTATIONS (infrastructure/offline/)
 *   InMemoryOfflineStore     tests
 *   IndexedDbOfflineStore    the browser
 */
export class OfflineStore {
  static REQUIRED = ['read', 'write', 'remove', 'keys'];

  constructor() {
    enforceContract(this, new.target, OfflineStore);
  }

  /**
   * @param {string} key
   * @returns {Promise<any>} The value, or undefined for an unknown key.
   */
  read(key) {
    return abstractMethod('OfflineStore', 'read', key);
  }

  /**
   * @param {string} key
   * @param {any} value Plain JSON.
   * @returns {Promise<void>}
   */
  write(key, value) {
    return abstractMethod('OfflineStore', 'write', key, value);
  }

  /**
   * Removing an unknown key succeeds quietly.
   * @param {string} key
   * @returns {Promise<void>}
   */
  remove(key) {
    return abstractMethod('OfflineStore', 'remove', key);
  }

  /**
   * Every key starting with `prefix`, sorted.
   * @param {string} prefix
   * @returns {Promise<string[]>}
   */
  keys(prefix) {
    return abstractMethod('OfflineStore', 'keys', prefix);
  }
}
