import { plainJson } from './canonicalJson';

const KIND = Object.freeze({
  SAVE: 'markup.save',
  DELETE: 'markup.delete',
  HISTORY: 'history',
  COMMENT: 'comment',
  PHOTO_ADD: 'item-photo.add',
  PHOTO_REMOVE: 'item-photo.remove',
  MEDIA_UPLOAD: 'media.upload',
  MEDIA_REMOVE: 'media.remove',
  EXPORT: 'export',
});

/**
 * Changes to the item itself. When one of them cannot be applied, the later
 * ones to the same item cannot be either — they were made on top of it — so
 * they are folded into the same conflict instead of being tried.
 */
const EDITS_ITEM = new Set([KIND.SAVE, KIND.DELETE, KIND.HISTORY]);

/**
 * What only accompanies another change: a history entry describes a markup
 * change, and a photo's bytes belong to the photo. Counting them would say
 * "4 waiting" for one edited pin with a photo.
 */
const COMPANION = new Set([KIND.HISTORY, KIND.MEDIA_UPLOAD, KIND.MEDIA_REMOVE]);

/**
 * One write made while the server could not be reached — kept on this device
 * until it can be sent (SCRUM-86).
 *
 * ===========================================================================
 * WHAT A CHANGE CARRIES
 * ===========================================================================
 *   kind          which store made it, and so which one replays it
 *   userId        who made it: a change is only ever sent as its own author
 *   at            when it was made — history keeps this, not when it synced
 *   order         sorts the queue, oldest first, across reloads and tabs
 *   sheetId,      where it applies, for showing it in the right place while
 *   annotationId  it waits and folding a conflict by item
 *   base, result  for a markup: the item as it was before this change, and
 *                 after (null for "not there"). The server must still have
 *                 `base` for the change to be applied — "server wins"
 *   data          whatever else the store needs to send it again
 */
export class PendingChange {
  static KIND = KIND;

  /**
   * @param {object} fields
   * @param {string} fields.id
   * @param {string} fields.order
   * @param {string} fields.kind One of PendingChange.KIND.
   * @param {string} fields.userId
   * @param {string} fields.at ISO-8601.
   * @param {string|null} [fields.sheetId]
   * @param {string|null} [fields.annotationId]
   * @param {object|null} [fields.base]
   * @param {object|null} [fields.result]
   * @param {object|null} [fields.data]
   */
  constructor({ id, order, kind, userId, at, sheetId = null, annotationId = null, base = null, result = null, data = null }) {
    if (!Object.values(KIND).includes(kind)) {
      throw new RangeError(`PendingChange kind must be one of ${Object.values(KIND).join(', ')} — received "${kind}".`);
    }
    if (typeof userId !== 'string' || userId.length === 0) {
      throw new TypeError('A PendingChange must say who made it.');
    }
    this.id = id;
    this.order = order;
    this.kind = kind;
    this.userId = userId;
    this.at = at;
    this.sheetId = sheetId;
    this.annotationId = annotationId;
    this.base = plainJson(base);
    this.result = plainJson(result);
    this.data = plainJson(data);
    Object.freeze(this);
  }

  /** True for a change to the item itself (see EDITS_ITEM). */
  get editsItem() {
    return EDITS_ITEM.has(this.kind) && this.annotationId !== null;
  }

  /** True for what the person would call "a change" — see COMPANION. */
  get isVisible() {
    return !COMPANION.has(this.kind);
  }

  toJSON() {
    return {
      id: this.id,
      order: this.order,
      kind: this.kind,
      userId: this.userId,
      at: this.at,
      sheetId: this.sheetId,
      annotationId: this.annotationId,
      base: this.base,
      result: this.result,
      data: this.data,
    };
  }

  /** @param {ReturnType<PendingChange['toJSON']>} dto */
  static fromJSON(dto) {
    return new PendingChange(dto);
  }
}
