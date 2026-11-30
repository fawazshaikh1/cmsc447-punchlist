import { OfflineStore } from '../../domain/ports/OfflineStore';

/**
 * OfflineStore in a Map. TIER 3. For tests: everything the browser's store
 * does except survive a reload. Values are copied in and out, as IndexedDB's
 * are, so a test cannot pass by holding on to an object it wrote.
 */
export class InMemoryOfflineStore extends OfflineStore {
  #values = new Map();

  async read(key) {
    return this.#values.has(key) ? structuredClone(this.#values.get(key)) : undefined;
  }

  async write(key, value) {
    this.#values.set(key, structuredClone(value));
  }

  async remove(key) {
    this.#values.delete(key);
  }

  async keys(prefix) {
    return [...this.#values.keys()].filter((key) => key.startsWith(prefix)).sort();
  }
}
