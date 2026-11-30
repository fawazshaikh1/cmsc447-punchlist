import { IdentityProvider } from '../ports/IdentityProvider';
import { SheetScope } from '../projects/SheetScope';
import { assertInstanceOf } from '../support/contracts';
import { plainJson } from './canonicalJson';
import { OfflineQueue } from './OfflineQueue';
import { OfflineStatus } from './OfflineStatus';
import { isMarkupChange, overlayMarkups, overlayRows } from './overlay';
import { ServerUnreachableError } from './ServerUnreachableError';

/**
 * The one policy every offline store follows, written once (SCRUM-85, 86).
 *
 * ===========================================================================
 * WRITES
 * ===========================================================================
 *   1. Nobody signed in: send it, and let any failure through. There is no one
 *      to send it as later.
 *   2. Something of theirs already waiting: queue this behind it, even if the
 *      server is back. Sent first, it would overtake changes made before it —
 *      an edit could reach the server ahead of the item it edits.
 *   3. Otherwise send it. If nothing answers, queue it and carry on as if it
 *      had worked. If the server REFUSED it, that is an answer: let it through.
 *
 * ===========================================================================
 * READS
 * ===========================================================================
 * Ask the server, and keep what it says as this device's copy. If nothing
 * answers, answer from that copy — or say it cannot be reached, when this
 * device never had one. Either way, lay the person's waiting changes over the
 * result (see overlay.js), so their work is on screen whether or not it has
 * been sent.
 */
export class OfflineWork {
  /** @type {Map<string, string>} markup id -> sheet id, from every read and write */
  #sheets = new Map();

  /**
   * @param {object} deps
   * @param {OfflineQueue} deps.queue
   * @param {OfflineStatus} deps.status
   * @param {IdentityProvider} deps.identity
   * @param {() => Date} [deps.now]
   */
  constructor({ queue, status, identity, now = () => new Date() }) {
    assertInstanceOf(queue, OfflineQueue, 'queue');
    assertInstanceOf(status, OfflineStatus, 'status');
    assertInstanceOf(identity, IdentityProvider, 'identity');
    this.queue = queue;
    this.status = status;
    this.identity = identity;
    this.now = now;
  }

  /** The signed-in person, or null. */
  get actor() {
    const actor = this.identity.current();
    return actor && !actor.isAnonymous ? actor : null;
  }

  /** @returns {string|null} */
  get userId() {
    return this.actor?.id ?? null;
  }

  /** The open project, where the identity knows it (server mode). */
  get projectId() {
    return this.identity.projectId ?? null;
  }

  /**
   * @template T
   * @param {object} how
   * @param {() => Promise<T>} how.send Writes to the server.
   * @param {() => Promise<object>} how.change The change to queue instead —
   *        called only when it is queued, so its work (finding the copy it
   *        was made from, keeping a photo's bytes here) is only done then.
   * @returns {Promise<T|undefined>} What `send` returned; undefined when queued.
   */
  async write({ send, change }) {
    const userId = this.userId;
    if (!userId) return send();
    if (await this.queue.hasPending(userId)) {
      await this.#enqueue(userId, change);
      return undefined;
    }
    try {
      const sent = await send();
      this.status.markOnline();
      return sent;
    } catch (error) {
      if (!ServerUnreachableError.is(error)) throw error;
      this.status.markOffline();
      await this.#enqueue(userId, change);
      return undefined;
    }
  }

  /**
   * @template T
   * @param {object} how
   * @param {() => Promise<T>} how.fetch Reads from the server.
   * @param {{ name: string, id: string, save: (value: T) => unknown, load: (stored: any) => T }} [how.copy]
   *        Keep the answer, and answer from it when the server cannot.
   * @param {() => T} [how.fallback] When there is no copy: what to answer
   *        instead of failing. For what is context (a count, a history), not
   *        the work itself.
   * @returns {Promise<T>}
   */
  async read({ fetch, copy = null, fallback = null }) {
    const userId = this.userId;
    try {
      const value = await fetch();
      this.status.markOnline();
      if (copy && userId) await this.queue.writeCopy(userId, copy.name, copy.id, plainJson(copy.save(value)));
      return value;
    } catch (error) {
      if (!ServerUnreachableError.is(error) || !userId) throw error;
      this.status.markOffline();
      if (copy) {
        const stored = await this.queue.readCopy(userId, copy.name, copy.id);
        if (stored !== undefined && stored !== null) return copy.load(stored);
      }
      if (fallback) return fallback();
      throw error;
    }
  }

  /**
   * The signed-in person's waiting changes, oldest first.
   * @param {(change: import('./PendingChange').PendingChange) => boolean} [which]
   */
  async waiting(which = () => true) {
    const userId = this.userId;
    if (!userId) return [];
    return (await this.queue.pending(userId)).filter(which);
  }

  /** True when anything of the signed-in person's is waiting. */
  async hasWaiting() {
    const userId = this.userId;
    return userId ? this.queue.hasPending(userId) : false;
  }

  /**
   * Takes back a change that has not been sent — a photo removed before it
   * ever reached the server need not be sent at all.
   * @param {import('./PendingChange').PendingChange} change
   */
  async withdraw(change) {
    await this.queue.remove(change);
    await this.refresh();
  }

  /**
   * Lays the waiting markup changes that `belongs` accepts over `annotations`.
   * @param {import('../annotations/Annotation').Annotation[]} annotations
   * @param {(change: import('./PendingChange').PendingChange) => boolean} belongs
   */
  async overlayMarkups(annotations, belongs) {
    const changes = await this.waiting((change) => isMarkupChange(change) && belongs(change));
    return changes.length === 0 ? annotations : overlayMarkups(annotations, changes);
  }

  /**
   * A markup as this device knows it — the server's last copy of its sheet
   * with the waiting changes laid over — or null. What a new change is made
   * FROM, and so what the server must still have for it to be applied.
   *
   * @param {string} sheetId
   * @param {string} annotationId
   * @returns {Promise<object|null>}
   */
  async knownCopy(sheetId, annotationId) {
    const userId = this.userId;
    if (!userId) return null;
    const changes = await this.waiting((change) => isMarkupChange(change) && change.sheetId === sheetId);
    return overlayRows(await this.#knownRows(userId, sheetId), changes).get(annotationId) ?? null;
  }

  /**
   * Keeps this device's copies current after a write the server accepted, so
   * a reload with no connection shows it — the sheet's copy and the project's
   * items, where this device has them. Neither is started here: a partial
   * copy would pass for the whole sheet.
   *
   * @param {string} sheetId
   * @param {string} annotationId
   * @param {object|null} row The markup now, or null when it is gone.
   */
  async patchCopies(sheetId, annotationId, row) {
    const userId = this.userId;
    if (!userId) return;
    await this.#patch(userId, 'sheet', sheetId, annotationId, row);
    const projectId = SheetScope.projectOf(sheetId);
    if (projectId !== null) await this.#patch(userId, 'items', String(projectId), annotationId, row);
  }

  /** @param {string} name @param {string} id */
  async readCopy(name, id) {
    const userId = this.userId;
    return userId ? this.queue.readCopy(userId, name, id) : undefined;
  }

  /** @param {string} name @param {string} id @param {unknown} value */
  async writeCopy(name, id, value) {
    const userId = this.userId;
    if (userId) await this.queue.writeCopy(userId, name, id, plainJson(value));
  }

  /** Notes which sheet each markup is on: a delete is by id alone. */
  rememberSheets(annotations) {
    for (const annotation of annotations) this.#sheets.set(annotation.id, annotation.sheetId);
  }

  /**
   * @param {string} annotationId
   * @returns {Promise<string|null>}
   */
  async sheetOf(annotationId) {
    if (this.#sheets.has(annotationId)) return this.#sheets.get(annotationId);
    const latest = (await this.waiting((change) => change.annotationId === annotationId && change.sheetId)).at(-1);
    return latest?.sheetId ?? null;
  }

  /** Re-reads what is waiting and what was not applied, for the status. */
  async refresh() {
    const userId = this.userId;
    if (!userId) {
      this.status.update({ waiting: [], conflicts: [] });
      return;
    }
    const [waiting, conflicts] = await Promise.all([this.queue.pending(userId), this.queue.conflicts(userId)]);
    this.status.update({ waiting, conflicts });
  }

  async #enqueue(userId, change) {
    const fields = await change();
    await this.queue.add({ ...fields, userId });
    await this.refresh();
  }

  /**
   * The server's last copy of a sheet's markups: the sheet's own, or — for a
   * sheet only ever seen in the Tasks tab — its part of the project's items.
   * Without the second, an edit made there would be compared with "not
   * there" and called someone else's change.
   */
  async #knownRows(userId, sheetId) {
    const sheet = await this.queue.readCopy(userId, 'sheet', sheetId);
    if (Array.isArray(sheet)) return sheet;
    const projectId = SheetScope.projectOf(sheetId);
    const items = projectId === null ? null : await this.queue.readCopy(userId, 'items', String(projectId));
    return Array.isArray(items) ? items.filter((row) => row?.sheetId === sheetId) : [];
  }

  async #patch(userId, name, id, annotationId, row) {
    const rows = await this.queue.readCopy(userId, name, id);
    if (!Array.isArray(rows)) return;
    const at = rows.findIndex((stored) => stored?.id === annotationId);
    const next = [...rows];
    if (row === null) {
      if (at === -1) return;
      next.splice(at, 1);
    } else if (at === -1) {
      next.push(plainJson(row));
    } else {
      next[at] = plainJson(row);
    }
    await this.queue.writeCopy(userId, name, id, next);
  }
}
