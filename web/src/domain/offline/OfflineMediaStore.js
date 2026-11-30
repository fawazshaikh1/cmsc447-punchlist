import { MediaStore } from '../ports/MediaStore';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';
import { PendingChange } from './PendingChange';

const { MEDIA_UPLOAD, MEDIA_REMOVE } = PendingChange.KIND;

/**
 * Photos taken with no connection.
 *
 * The picture is kept in this browser's store under the key its markup or
 * item photo will point to, and uploaded under that same key once the server
 * answers — before the photo that shows it, because the queue keeps order and
 * the server only accepts an item photo of a picture it has.
 *
 * Reads go to the store this wraps (UploadingMediaStore), which already shows
 * a picture from this device when the server does not answer.
 */
export class OfflineMediaStore extends MediaStore {
  static REPLAYS = [MEDIA_UPLOAD, MEDIA_REMOVE];

  /**
   * @param {MediaStore} inner The store the app reads and writes through.
   * @param {object} parts
   * @param {MediaStore} parts.server Must offer `upload(key, blob, projectId)`.
   * @param {MediaStore} parts.local This browser's store.
   * @param {OfflineWork} work
   */
  constructor(inner, { server, local }, work) {
    super();
    assertInstanceOf(inner, MediaStore, 'media store');
    assertInstanceOf(server, MediaStore, 'server media store');
    assertInstanceOf(local, MediaStore, 'local media store');
    assertInstanceOf(work, OfflineWork, 'offline work');
    if (typeof server.upload !== 'function') {
      throw new TypeError('The server media store must be able to upload under an existing key.');
    }
    this.inner = inner;
    this.server = server;
    this.local = local;
    this.work = work;
  }

  async put(blob) {
    let kept = null;
    const sent = await this.work.write({
      send: () => this.inner.put(blob),
      change: async () => {
        kept = await this.local.put(blob);
        // The project is noted now: by the time it syncs, another one may be open.
        return { kind: MEDIA_UPLOAD, data: { key: kept, projectId: this.work.projectId } };
      },
    });
    return kept ?? sent;
  }

  async get(key) {
    return this.inner.get(key);
  }

  async remove(key) {
    const [unsent] = await this.work.waiting((change) => change.kind === MEDIA_UPLOAD && change.data?.key === key);
    if (unsent) {
      await this.work.withdraw(unsent);
      await this.local.remove(key);
      return;
    }
    await this.work.write({
      send: () => this.inner.remove(key),
      change: async () => ({ kind: MEDIA_REMOVE, data: { key } }),
    });
  }

  /** Not listed on its own: the bytes belong to a photo that is. */
  describe() {
    return null;
  }

  /** @param {PendingChange} change */
  async replay(change) {
    const { key, projectId = null } = change.data;
    if (change.kind === MEDIA_REMOVE) {
      await this.server.remove(key);
      return 'applied';
    }
    const blob = await this.local.get(key);
    // Nothing left on this device to send — cleared by the browser. The markup
    // will say the photo is missing, which is the truth.
    if (!blob) return 'already';
    await this.server.upload(key, blob, projectId ?? undefined);
    return 'applied';
  }
}
