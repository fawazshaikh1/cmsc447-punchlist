import { PendingChange } from './PendingChange';
import { plainJson } from './canonicalJson';

const REASON = Object.freeze({
  /** Someone else changed the item while this device was offline. */
  CHANGED: 'changed',
  /** The item was deleted on the server meanwhile. */
  DELETED: 'deleted',
  /** The item was issued meanwhile, which locks it. */
  ISSUED: 'issued',
  /** The server refused the change — a role, a rule; `message` says which. */
  REFUSED: 'refused',
});

/**
 * Changes made offline that were NOT applied, because the server's copy won
 * (FR-7.3, D9) — kept so the person can see what did not happen, and why.
 *
 * One conflict per item: an edit that could not be applied takes every later
 * change to the same item with it, and they are listed together.
 */
export class Conflict {
  static REASON = REASON;

  /**
   * @param {object} fields
   * @param {string} fields.id
   * @param {string} fields.order
   * @param {string} fields.userId
   * @param {string} fields.at When it was found, ISO-8601.
   * @param {string} fields.reason One of Conflict.REASON.
   * @param {string} [fields.message] The server's own words, for a refusal.
   * @param {string|null} [fields.sheetId]
   * @param {string|null} [fields.annotationId]
   * @param {(PendingChange|object)[]} fields.changes What was not applied, in order.
   * @param {object|null} [fields.serverCopy] The item as the server has it — what is shown now.
   */
  constructor({ id, order, userId, at, reason, message = '', sheetId = null, annotationId = null, changes, serverCopy = null }) {
    if (!Object.values(REASON).includes(reason)) {
      throw new RangeError(`Conflict reason must be one of ${Object.values(REASON).join(', ')} — received "${reason}".`);
    }
    this.id = id;
    this.order = order;
    this.userId = userId;
    this.at = at;
    this.reason = reason;
    this.message = message;
    this.sheetId = sheetId;
    this.annotationId = annotationId;
    this.changes = Object.freeze(changes.map((change) => (change instanceof PendingChange ? change : PendingChange.fromJSON(change))));
    this.serverCopy = plainJson(serverCopy);
    Object.freeze(this);
  }

  toJSON() {
    return {
      id: this.id,
      order: this.order,
      userId: this.userId,
      at: this.at,
      reason: this.reason,
      message: this.message,
      sheetId: this.sheetId,
      annotationId: this.annotationId,
      changes: this.changes.map((change) => change.toJSON()),
      serverCopy: this.serverCopy,
    };
  }

  /** @param {ReturnType<Conflict['toJSON']>} dto */
  static fromJSON(dto) {
    return new Conflict(dto);
  }
}
