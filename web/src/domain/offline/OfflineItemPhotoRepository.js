import { ItemPhoto } from '../itemphotos/ItemPhoto';
import { MediaRef } from '../media/MediaRef';
import { IdGenerator } from '../ports/IdGenerator';
import { ItemPhotoRepository } from '../ports/ItemPhotoRepository';
import { SheetScope } from '../projects/SheetScope';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';
import { PendingChange } from './PendingChange';

const { PHOTO_ADD, PHOTO_REMOVE } = PendingChange.KIND;
const isPhotoChange = (change) => change.kind === PHOTO_ADD || change.kind === PHOTO_REMOVE;
const photoOf = (change) => ItemPhoto.fromJSON(change.data);

/**
 * An item's photos with no connection (SCRUM-88's photos, offline). Added
 * offline, a photo is on the item at once and is sent after its picture, with
 * the id it was given here. Removed before it was ever sent, it is simply
 * never sent.
 */
export class OfflineItemPhotoRepository extends ItemPhotoRepository {
  static REPLAYS = [PHOTO_ADD, PHOTO_REMOVE];

  /**
   * @param {ItemPhotoRepository} server
   * @param {OfflineWork} work
   * @param {{ ids: IdGenerator }} deps
   */
  constructor(server, work, { ids }) {
    super();
    assertInstanceOf(server, ItemPhotoRepository, 'server item photos');
    assertInstanceOf(work, OfflineWork, 'offline work');
    assertInstanceOf(ids, IdGenerator, 'ids');
    this.server = server;
    this.work = work;
    this.ids = ids;
  }

  async listFor(annotationId) {
    const found = await this.work.read({ fetch: () => this.server.listFor(annotationId), fallback: () => [] });
    const byItem = applyWaiting(new Map([[annotationId, found]]), await this.work.waiting(isPhotoChange), (change) => change.annotationId === annotationId);
    return byItem.get(annotationId) ?? [];
  }

  async listForProject(projectId) {
    const found = await this.work.read({ fetch: () => this.server.listForProject(projectId), fallback: () => new Map() });
    const inProject = (change) => SheetScope.projectOf(change.sheetId) === Number(projectId);
    return applyWaiting(new Map(found), await this.work.waiting(isPhotoChange), inProject);
  }

  async add({ annotation, media, caption = '' }) {
    const photo = {
      id: this.ids.next(),
      annotationId: annotation.id,
      media: media.toJSON(),
      caption: String(caption).trim(),
      addedBy: this.work.actor?.toJSON(),
      addedAt: this.work.now().toISOString(),
    };
    const saved = await this.work.write({
      send: () => this.server.add({ annotation, media, caption, id: photo.id }),
      change: async () => ({ kind: PHOTO_ADD, sheetId: annotation.sheetId, annotationId: annotation.id, data: photo }),
    });
    return saved ?? ItemPhoto.fromJSON(photo);
  }

  async remove(photo) {
    const [unsent] = await this.work.waiting((change) => change.kind === PHOTO_ADD && change.data?.id === photo.id);
    if (unsent) {
      await this.work.withdraw(unsent);
      return;
    }
    await this.work.write({
      send: () => this.server.remove(photo),
      change: async () => ({ kind: PHOTO_REMOVE, annotationId: photo.annotationId, data: { id: photo.id } }),
    });
  }

  /** @param {PendingChange} change */
  describe(change) {
    return change.kind === PHOTO_ADD ? 'Photo added to an item' : 'Photo removed from an item';
  }

  /** @param {PendingChange} change */
  async replay(change) {
    if (change.kind === PHOTO_ADD) {
      const { id, media, caption } = change.data;
      await this.server.add({ annotation: { id: change.annotationId, sheetId: change.sheetId }, media: MediaRef.fromJSON(media), caption, id });
    } else {
      await this.server.remove({ id: change.data.id, annotationId: change.annotationId });
    }
    return 'applied';
  }
}

/**
 * Waiting adds that `belongs` accepts are appended to their item; waiting
 * removes take the photo off whichever item has it.
 */
function applyWaiting(byItem, changes, belongs) {
  const result = new Map([...byItem].map(([id, photos]) => [id, [...photos]]));
  for (const change of changes) {
    if (change.kind === PHOTO_ADD) {
      if (!belongs(change)) continue;
      const photo = photoOf(change);
      if (photo) result.set(photo.annotationId, [...(result.get(photo.annotationId) ?? []), photo]);
    } else {
      for (const [id, photos] of result) result.set(id, photos.filter((p) => p.id !== change.data.id));
    }
  }
  for (const [id, photos] of result) if (photos.length === 0) result.delete(id);
  return result;
}
