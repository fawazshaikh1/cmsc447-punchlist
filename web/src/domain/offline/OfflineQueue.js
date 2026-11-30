import { OfflineStore } from '../ports/OfflineStore';
import { IdGenerator } from '../ports/IdGenerator';
import { assertInstanceOf } from '../support/contracts';
import { Conflict } from './Conflict';
import { PendingChange } from './PendingChange';

const CHANGE = 'change/';
const CONFLICT = 'conflict/';
const COPY = 'copy/';

/**
 * What this device keeps for working offline, over an OfflineStore:
 *
 *   change/<order>/<id>             a change waiting to be sent, oldest first
 *   conflict/<order>/<id>           a change the server's copy won against
 *   copy/<user>/<name>/<id>         the last copy the server gave — of a sheet's
 *                                   markups, a project's items, a sheet's seals
 *
 * ---------------------------------------------------------------------------
 * ONE KEY PER CHANGE
 * ---------------------------------------------------------------------------
 * Not one list under one key. Two saves a moment apart would each read the
 * list, add to it and write it back, and the second write would lose the
 * first change — the one thing this store must never do. Separate keys never
 * overwrite each other, and the store's sorted keys are the queue's order.
 *
 * The list for each person is also held in memory, because every read of a
 * sheet asks for it to lay waiting changes over the server's answer. A sync
 * reads the store afresh, so another tab's changes are not missed there.
 */
export class OfflineQueue {
  #store;
  #ids;
  #now;
  #counter = 0;
  /** @type {Map<string, PendingChange[]>} */
  #pending = new Map();

  /**
   * @param {OfflineStore} store
   * @param {object} deps
   * @param {IdGenerator} deps.ids
   * @param {() => Date} [deps.now]
   */
  constructor(store, { ids, now = () => new Date() }) {
    assertInstanceOf(store, OfflineStore, 'offline store');
    assertInstanceOf(ids, IdGenerator, 'ids');
    this.#store = store;
    this.#ids = ids;
    this.#now = now;
  }

  /**
   * Keeps a change. `at` defaults to now.
   * @param {Omit<ConstructorParameters<typeof PendingChange>[0], 'id'|'order'|'at'> & { at?: string }} fields
   * @returns {Promise<PendingChange>}
   */
  async add(fields) {
    const change = new PendingChange({
      ...fields,
      id: this.#ids.next(),
      order: this.#nextOrder(),
      at: fields.at ?? this.#now().toISOString(),
    });
    await this.#store.write(changeKey(change), change.toJSON());
    // Only if the list is already held: one loaded later reads this change
    // from the store, and adding it here too would list it twice.
    this.#pending.get(change.userId)?.push(change);
    return change;
  }

  /**
   * One person's waiting changes, oldest first.
   * @param {string} userId
   * @param {{ fresh?: boolean }} [options] Read the store again, not memory.
   * @returns {Promise<PendingChange[]>}
   */
  async pending(userId, { fresh = false } = {}) {
    if (fresh || !this.#pending.has(userId)) {
      const all = await this.#readAll(CHANGE, PendingChange);
      this.#pending.set(
        userId,
        all.filter((change) => change.userId === userId),
      );
    }
    return [...this.#pending.get(userId)];
  }

  /** @param {string} userId */
  async hasPending(userId) {
    return (await this.pending(userId)).length > 0;
  }

  /** @param {PendingChange} change Sent, folded into a conflict, or withdrawn. */
  async remove(change) {
    await this.#store.remove(changeKey(change));
    const held = this.#pending.get(change.userId);
    if (held) this.#pending.set(change.userId, held.filter((other) => other.id !== change.id));
  }

  /**
   * Records changes the server's copy won against.
   * @param {Omit<ConstructorParameters<typeof Conflict>[0], 'id'|'order'|'at'>} fields
   * @returns {Promise<Conflict>}
   */
  async addConflict(fields) {
    const conflict = new Conflict({ ...fields, id: this.#ids.next(), order: this.#nextOrder(), at: this.#now().toISOString() });
    await this.#store.write(`${CONFLICT}${conflict.order}/${conflict.id}`, conflict.toJSON());
    return conflict;
  }

  /**
   * @param {string} userId
   * @returns {Promise<Conflict[]>} Oldest first.
   */
  async conflicts(userId) {
    return (await this.#readAll(CONFLICT, Conflict)).filter((conflict) => conflict.userId === userId);
  }

  /** @param {string} conflictId Seen, and no longer listed. */
  async dismiss(conflictId) {
    for (const key of await this.#store.keys(CONFLICT)) {
      if (key.endsWith(`/${conflictId}`)) await this.#store.remove(key);
    }
  }

  /**
   * The last copy the server gave of something, as stored.
   * @param {string} userId
   * @param {string} name 'sheet', 'items', 'seals'.
   * @param {string} id
   */
  async readCopy(userId, name, id) {
    return this.#store.read(copyKey(userId, name, id));
  }

  /**
   * @param {string} userId
   * @param {string} name
   * @param {string} id
   * @param {unknown} value Plain JSON.
   */
  async writeCopy(userId, name, id, value) {
    await this.#store.write(copyKey(userId, name, id), value);
  }

  /** Sortable, and unique within this tab; the id in the key makes it unique everywhere. */
  #nextOrder() {
    this.#counter += 1;
    return `${String(this.#now().getTime()).padStart(15, '0')}.${String(this.#counter).padStart(6, '0')}`;
  }

  async #readAll(prefix, Type) {
    const keys = await this.#store.keys(prefix);
    const rows = await Promise.all(keys.map((key) => this.#store.read(key)));
    const read = [];
    for (const row of rows) {
      if (!row) continue;
      try {
        read.push(Type.fromJSON(row));
      } catch {
        // Written by a newer build, or damaged: skipped rather than stopping
        // every other change from being read.
      }
    }
    return read;
  }
}

const changeKey = (change) => `${CHANGE}${change.order}/${change.id}`;
const copyKey = (userId, name, id) => `${COPY}${userId}/${name}/${id}`;
