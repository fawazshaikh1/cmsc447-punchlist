/**
 * Checks working offline (SCRUM-59: SCRUM-85, 86, 87; FR-7.1 to FR-7.3, D9).
 *
 * ===========================================================================
 * WHAT THIS IS REALLY PROVING
 * ===========================================================================
 * 1. NOTHING IS LOST WHEN THE SERVER CANNOT BE REACHED. A change made then is
 *    kept on the device, in order, and the sheet, the punch list, the history
 *    and the thread all show it while it waits.
 * 2. WHAT WAS OPENED STAYS OPEN. A sheet read once — or written to since — is
 *    answered from this device when the server is not there.
 * 3. THE SERVER WINS. A waiting change to an item someone else changed,
 *    deleted or issued in the meantime is not applied; it is listed with the
 *    reason, and so is every later change to the same item. Everything else
 *    still goes through.
 * 4. A RETRY IS HARMLESS. Changes replay with the ids and times they were
 *    made with, and one the server already has counts as done.
 * 5. ISSUING WAITS FOR THE SERVER, so a PDF always matches what everyone sees.
 * 6. THE ADAPTERS say "unreachable" in a way the domain can tell apart from
 *    "refused".
 *
 * Run with: npm run verify -- offline
 */
import assert from 'node:assert/strict';

import '../src/domain/annotations/index.js';
import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import { AnnotationRegistry } from '../src/domain/annotations/AnnotationRegistry.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import { Actor } from '../src/domain/identity/Actor.js';
import { StaticIdentityProvider } from '../src/domain/identity/StaticIdentityProvider.js';
import { CounterIdGenerator } from '../src/domain/identity/CounterIdGenerator.js';
import { ChangeRecord } from '../src/domain/audit/ChangeRecord.js';
import { ExportRecord } from '../src/domain/export/ExportRecord.js';
import { Comment } from '../src/domain/comments/Comment.js';
import { ItemPhoto } from '../src/domain/itemphotos/index.js';
import { MediaRef } from '../src/domain/media/MediaRef.js';
import { EditNotPermittedError } from '../src/domain/policy/EditNotPermittedError.js';
import { EditDecision } from '../src/domain/policy/EditDecision.js';
import { AnnotationRepository } from '../src/domain/ports/AnnotationRepository.js';
import { ChangeLogRepository } from '../src/domain/ports/ChangeLogRepository.js';
import { ExportHistoryRepository } from '../src/domain/ports/ExportHistoryRepository.js';
import { ProjectRepository } from '../src/domain/ports/ProjectRepository.js';
import { CommentRepository } from '../src/domain/ports/CommentRepository.js';
import { ItemPhotoRepository } from '../src/domain/ports/ItemPhotoRepository.js';
import { MediaStore } from '../src/domain/ports/MediaStore.js';
import { UploadingMediaStore } from '../src/domain/upload/UploadingMediaStore.js';
import { OfflineMode, PendingChange, ServerUnreachableError, canonicalJson } from '../src/domain/offline/index.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';
import { InMemoryChangeLogRepository } from '../src/infrastructure/persistence/InMemoryChangeLogRepository.js';
import { InMemoryExportHistoryRepository } from '../src/infrastructure/persistence/InMemoryExportHistoryRepository.js';
import { InMemoryOfflineStore } from '../src/infrastructure/offline/InMemoryOfflineStore.js';
import { HttpJsonClient } from '../src/infrastructure/persistence/HttpJsonClient.js';
import { HttpCommentRepository } from '../src/infrastructure/comments/HttpCommentRepository.js';
import { HttpItemPhotoRepository } from '../src/infrastructure/itemphotos/HttpItemPhotoRepository.js';

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// =========================================================================
// A SERVER THAT CAN GO AWAY
// =========================================================================

/** The connection: `down` makes every server call fail as a dead network does. */
class Network {
  down = false;
  guard() {
    if (this.down) throw new ServerUnreachableError('Cannot reach the Punch List server at /api. Is the backend running?');
  }
}

class ServerAnnotations extends AnnotationRepository {
  constructor(net) {
    super();
    this.net = net;
    this.data = new InMemoryAnnotationRepository();
    this.writes = [];
    /** Set to a function to make the server refuse a write. */
    this.refuse = null;
  }
  async listBySheet(sheetId) {
    this.net.guard();
    return this.data.listBySheet(sheetId);
  }
  async save(annotation) {
    this.net.guard();
    this.refuse?.(annotation);
    this.writes.push(`save ${annotation.id}`);
    return this.data.save(annotation);
  }
  async delete(id) {
    this.net.guard();
    this.writes.push(`delete ${id}`);
    return this.data.delete(id);
  }
  async clearSheet(sheetId) {
    this.net.guard();
    return this.data.clearSheet(sheetId);
  }
}

class ServerChangeLog extends ChangeLogRepository {
  constructor(net) {
    super();
    this.net = net;
    this.data = new InMemoryChangeLogRepository();
  }
  async record(change) {
    this.net.guard();
    // Append-only and idempotent by id, as backend/history.go is.
    const rows = this.data.bySheet.get(change.sheetId) ?? [];
    if (rows.some((row) => row.id === change.id)) return;
    return this.data.record(change);
  }
  async listForAnnotation(sheetId, annotationId) {
    this.net.guard();
    return this.data.listForAnnotation(sheetId, annotationId);
  }
  async latestBySheet(sheetId) {
    this.net.guard();
    return this.data.latestBySheet(sheetId);
  }
}

class ServerExports extends ExportHistoryRepository {
  constructor(net) {
    super();
    this.net = net;
    this.data = new InMemoryExportHistoryRepository();
  }
  async record(record) {
    this.net.guard();
    return this.data.record(record);
  }
  async listForDocument(documentName) {
    this.net.guard();
    return this.data.listForDocument(documentName);
  }
  async sealedIdsForSheet(documentName, sheetId) {
    this.net.guard();
    return this.data.sealedIdsForSheet(documentName, sheetId);
  }
}

class ServerProjects extends ProjectRepository {
  constructor(net, annotations) {
    super();
    this.net = net;
    this.annotations = annotations;
  }
  async list() {
    this.net.guard();
    return [];
  }
  async create() {
    this.net.guard();
  }
  async members() {
    this.net.guard();
    return [];
  }
  async setMember() {
    this.net.guard();
  }
  async removeMember() {
    this.net.guard();
  }
  async items(projectId) {
    this.net.guard();
    return [...this.annotations.data.annotations.values()].filter((a) => a.sheetId.startsWith(`p${projectId}:`));
  }
}

class ServerComments extends CommentRepository {
  constructor(net) {
    super();
    this.net = net;
    this.rows = [];
  }
  async listFor(annotationId) {
    this.net.guard();
    return this.rows.filter((row) => row.annotationId === annotationId).map((row) => Comment.fromRecord(row));
  }
  async post({ sheetId, annotationId, text, replyTo = '', id, at }) {
    this.net.guard();
    if (this.rows.some((row) => row.id === id)) return;
    this.rows.push({ id, annotationId, sheetId, intent: 'comment', actor: SAM.toJSON(), at, detail: text, replyTo });
  }
  async counts() {
    this.net.guard();
    const counts = new Map();
    for (const row of this.rows) counts.set(row.annotationId, (counts.get(row.annotationId) ?? 0) + 1);
    return counts;
  }
}

class ServerItemPhotos extends ItemPhotoRepository {
  constructor(net) {
    super();
    this.net = net;
    this.rows = [];
  }
  async listFor(annotationId) {
    this.net.guard();
    return this.rows.filter((photo) => photo.annotationId === annotationId);
  }
  async listForProject() {
    this.net.guard();
    const byItem = new Map();
    for (const photo of this.rows) byItem.set(photo.annotationId, [...(byItem.get(photo.annotationId) ?? []), photo]);
    return byItem;
  }
  async add({ annotation, media, caption = '', id }) {
    this.net.guard();
    const photo = ItemPhoto.fromJSON({ id, annotationId: annotation.id, media: media.toJSON(), caption, addedBy: SAM.toJSON(), addedAt: '2026-11-28T15:00:00.000Z' });
    this.rows.push(photo);
    return photo;
  }
  async remove(photo) {
    this.net.guard();
    this.rows = this.rows.filter((row) => row.id !== photo.id);
  }
}

/** A photo store: the server's (with `upload`) or this device's. */
class FakeMedia extends MediaStore {
  constructor(net = null, prefix = 'photo') {
    super();
    this.net = net;
    this.prefix = prefix;
    this.blobs = new Map();
    this.count = 0;
  }
  async put(blob) {
    this.net?.guard();
    const key = `${this.prefix}_${++this.count}`;
    this.blobs.set(key, blob);
    return key;
  }
  async upload(key, blob) {
    this.net?.guard();
    this.blobs.set(key, blob);
  }
  async get(key) {
    this.net?.guard();
    return this.blobs.get(key) ?? null;
  }
  async remove(key) {
    this.net?.guard();
    this.blobs.delete(key);
  }
}

const SAM = new Actor({ id: '11', displayName: 'Sam Site', company: 'Apex GC', role: 'admin' });
const ROBIN = new Actor({ id: '12', displayName: 'Robin Field', company: 'Apex GC', role: 'power_collaborator' });

const SHEET = 'p7:Set.pdf#0';
const SHEET_2 = 'p7:Set.pdf#1';
const OTHER_PROJECT_SHEET = 'p8:Civil.pdf#0';

const pin = (id, label, sheetId = SHEET) =>
  new Pin(id, sheetId, new PdfPoint(100, 200), label, PinStatus.OPEN, new Date('2026-11-20T12:00:00Z'));

const history = (annotation, intent, at = '2026-11-28T14:00:00.000Z', id = `h-${annotation.id}-${intent}`) =>
  new ChangeRecord({ id, annotationId: annotation.id, sheetId: annotation.sheetId, intent, actor: SAM, at, detail: '' });

/** Everything wired as ServiceContainer wires it, over a server that can go away. */
function setup({ actor = SAM } = {}) {
  const net = new Network();
  const identity = new StaticIdentityProvider(actor);
  const store = new InMemoryOfflineStore();
  const server = {
    annotations: new ServerAnnotations(net),
    changeLog: new ServerChangeLog(net),
    exports: new ServerExports(net),
    comments: new ServerComments(net),
    itemPhotos: new ServerItemPhotos(net),
    media: new FakeMedia(net),
  };
  server.projects = new ServerProjects(net, server.annotations);
  const localMedia = new FakeMedia(null, 'photo_local');
  const offline = new OfflineMode({
    store,
    identity,
    ids: new CounterIdGenerator('off'),
    probe: { ping: async () => net.guard() },
    now: () => new Date('2026-11-28T14:30:00.000Z'),
  });
  const app = {
    annotations: offline.annotations(server.annotations),
    changeLog: offline.changeLog(server.changeLog),
    exports: offline.exportHistory(server.exports),
    projects: offline.projects(server.projects),
    comments: offline.comments(server.comments),
    itemPhotos: offline.itemPhotos(server.itemPhotos),
    media: offline.media(new UploadingMediaStore(server.media, localMedia), { server: server.media, local: localMedia }),
  };
  return { net, identity, store, server, offline, app, localMedia };
}

const ids = (list) => list.map((a) => a.id);
const labels = (list) => list.map((a) => a.label);
const rejectsAsUnreachable = (promise) => assert.rejects(promise, (error) => error instanceof ServerUnreachableError);

// =========================================================================
// 1. NOTHING IS LOST
// =========================================================================

check('with the server there, writes go straight to it and nothing waits', async () => {
  const { server, app, offline } = setup();
  await app.annotations.save(pin('a', 'Door hardware missing'));
  assert.deepEqual(server.annotations.writes, ['save a']);
  assert.equal(offline.status.state.waiting.length, 0);
  assert.equal(offline.status.state.online, true);
});

check('with the server gone, a new pin is kept on the device and the sheet shows it', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET); // the sheet was opened
  net.down = true;
  await app.annotations.save(pin('a', 'Door hardware missing'));
  assert.deepEqual(server.annotations.writes, [], 'nothing reached the server');
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Door hardware missing']);
  const { state } = offline.status;
  assert.equal(state.online, false);
  assert.deepEqual(state.waiting.map((c) => c.kind), [PendingChange.KIND.SAVE]);
});

check('while anything is waiting, new changes wait behind it even if the server is back', async () => {
  const { net, server, app } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'First'));
  net.down = false;
  await app.annotations.save(pin('b', 'Second'));
  assert.deepEqual(server.annotations.writes, [], 'the second did not jump the queue');
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['First', 'Second']);
});

check('edits and deletes made offline show in place, in order', async () => {
  const { net, server, app } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await server.annotations.data.save(pin('b', 'Paint touch-up'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Cracked tile at door 102'));
  await app.annotations.delete('b');
  await app.annotations.save(pin('c', 'Missing outlet cover'));
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Cracked tile at door 102', 'Missing outlet cover']);
});

check('a waiting change shows only on its own sheet, and in its own project\'s punch list', async () => {
  const { net, app } = setup();
  await app.annotations.listBySheet(SHEET);
  await app.annotations.listBySheet(SHEET_2);
  await app.projects.items(7);
  net.down = true;
  await app.annotations.save(pin('a', 'On sheet one'));
  await app.annotations.save(pin('z', 'Elsewhere', OTHER_PROJECT_SHEET));
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET_2)), []);
  assert.deepEqual(labels(await app.projects.items(7)), ['On sheet one']);
});

check('nobody signed in means nothing to queue: the failure is passed on', async () => {
  const { net, app } = setup({ actor: Actor.ANONYMOUS });
  net.down = true;
  await rejectsAsUnreachable(app.annotations.save(pin('a', 'x')));
});

check('a refusal is not mistaken for being offline', async () => {
  const { server, app, offline } = setup();
  server.annotations.refuse = () => {
    throw new EditNotPermittedError(EditDecision.deny('Your role on this project does not allow that change.', 'server'));
  };
  await assert.rejects(app.annotations.save(pin('a', 'x')), EditNotPermittedError);
  assert.equal(offline.status.state.waiting.length, 0);
});

// =========================================================================
// 2. WHAT WAS OPENED STAYS OPEN
// =========================================================================

check('a sheet opened before answers from this device when the server is gone', async () => {
  const { net, server, app } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Cracked tile']);
});

check('a pin saved online since the sheet was read is there offline too', async () => {
  const { net, app } = setup();
  await app.annotations.listBySheet(SHEET);
  await app.annotations.save(pin('a', 'Saved while online'));
  await app.projects.items(7);
  await app.annotations.save(pin('b', 'Also online'));
  net.down = true;
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Saved while online', 'Also online']);
  assert.deepEqual(labels(await app.projects.items(7)), ['Saved while online', 'Also online']);
});

check('a sheet never opened on this device still says it cannot be reached', async () => {
  const { net, app } = setup();
  net.down = true;
  await rejectsAsUnreachable(app.annotations.listBySheet(SHEET));
  await rejectsAsUnreachable(app.projects.items(7));
});

check('seals read online are known offline, and an issue made here is added to them', async () => {
  const { net, server, app } = setup();
  await server.exports.data.record(issueOf({ [SHEET]: ['a'] }));
  assert.deepEqual([...(await app.exports.sealedIdsForSheet('Set.pdf', SHEET))], ['a']);
  await app.exports.record(issueOf({ [SHEET]: ['b'] }, 'x2'));
  net.down = true;
  assert.deepEqual([...(await app.exports.sealedIdsForSheet('Set.pdf', SHEET))].sort(), ['a', 'b']);
  await rejectsAsUnreachable(app.exports.sealedIdsForSheet('Set.pdf', SHEET_2));
});

check('history waiting to be sent is in the item\'s history and its "last changed"', async () => {
  const { net, app } = setup();
  const a = pin('a', 'Cracked tile');
  net.down = true;
  await app.changeLog.record(history(a, 'create'));
  const listed = await app.changeLog.listForAnnotation(SHEET, 'a');
  assert.deepEqual(listed.map((r) => r.intent), ['create']);
  assert.ok(listed[0] instanceof ChangeRecord);
  assert.equal((await app.changeLog.latestBySheet(SHEET)).get('a')?.intent, 'create');
});

// =========================================================================
// 3. SYNCING — AND THE SERVER WINS
// =========================================================================

check('back online, waiting changes reach the server in order, with their history', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  const edited = pin('a', 'Cracked tile at door 102');
  await app.annotations.save(edited);
  await app.changeLog.record(history(edited, 'update', '2026-11-28T14:05:00.000Z'));
  await app.annotations.save(pin('c', 'Missing outlet cover'));
  net.down = false;

  const report = await offline.sync();
  assert.equal(report.applied, 3);
  assert.deepEqual(report.conflicts, []);
  assert.deepEqual(server.annotations.writes, ['save a', 'save c']);
  const [record] = await server.changeLog.data.listForAnnotation(SHEET, 'a');
  assert.equal(record.at, '2026-11-28T14:05:00.000Z', 'history keeps when the work was done');
  assert.equal(offline.status.state.waiting.length, 0);
  assert.equal(offline.status.state.online, true);
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Cracked tile at door 102', 'Missing outlet cover']);
});

check('an item someone else changed meanwhile keeps their version; mine is listed, with why', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await server.annotations.data.save(pin('b', 'Paint touch-up'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  const mine = pin('a', 'Mine: cracked tile at 102');
  await app.annotations.save(mine);
  await app.changeLog.record(history(mine, 'update'));
  await app.annotations.save(pin('a', 'Mine again'));
  await app.annotations.save(pin('b', 'Paint touch-up, second coat'));
  // Meanwhile, in the office:
  await server.annotations.data.save(pin('a', 'Theirs: replace tile'));
  net.down = false;

  const report = await offline.sync();
  assert.equal(report.conflicts.length, 1, 'one item, one conflict');
  const [conflict] = report.conflicts;
  assert.equal(conflict.annotationId, 'a');
  assert.equal(conflict.reason, 'changed');
  assert.equal(conflict.changes.length, 3, 'both edits and their history are in it');
  assert.equal(AnnotationRegistry.fromJSON(conflict.serverCopy).label, 'Theirs: replace tile');
  assert.deepEqual(server.annotations.writes, ['save b'], 'the other item still went through');
  assert.equal((await server.changeLog.data.listForAnnotation(SHEET, 'a')).length, 0, 'no history for a change that did not happen');
  assert.deepEqual(labels(await app.annotations.listBySheet(SHEET)), ['Theirs: replace tile', 'Paint touch-up, second coat']);
  assert.deepEqual(offline.status.state.conflicts.map((c) => c.annotationId), ['a']);
});

check('an item deleted on the server meanwhile stays deleted', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Edited offline'));
  await server.annotations.data.delete('a');
  net.down = false;
  const { conflicts } = await offline.sync();
  assert.deepEqual(conflicts.map((c) => c.reason), ['deleted']);
  assert.deepEqual(await server.annotations.data.listBySheet(SHEET), []);
});

check('an item issued meanwhile is not changed, though nothing else about it moved', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Edited offline'));
  await server.exports.data.record(issueOf({ [SHEET]: ['a'] }));
  net.down = false;
  const { conflicts } = await offline.sync();
  assert.deepEqual(conflicts.map((c) => c.reason), ['issued']);
  assert.equal((await server.annotations.data.listBySheet(SHEET))[0].label, 'Cracked tile');
});

check('a change the server refuses is listed with the server\'s own words', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Added offline'));
  net.down = false;
  server.annotations.refuse = () => {
    throw new EditNotPermittedError(EditDecision.deny('Your role on this project does not allow that change.', 'server'));
  };
  const { conflicts } = await offline.sync();
  assert.deepEqual(conflicts.map((c) => [c.reason, c.message]), [['refused', 'Your role on this project does not allow that change.']]);
  assert.equal(offline.status.state.waiting.length, 0);
});

check('a change the server already has counts as done, and is not sent twice', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  const a = pin('a', 'Added offline');
  await app.annotations.save(a);
  await server.annotations.data.save(a); // sent by another tab before this one finished
  net.down = false;
  const report = await offline.sync();
  assert.deepEqual([report.applied, report.conflicts.length], [1, 0]);
  assert.deepEqual(server.annotations.writes, []);
});

check('the server\'s copy is compared by content, not by the order of its keys', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [1, { f: 2, e: 3 }], c: 'x' } }), canonicalJson({ a: { c: 'x', d: [1, { e: 3, f: 2 }] }, b: 1 }));
  assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }));
});

check('a task edited offline from the Tasks tab, its sheet never opened here, is not a false conflict', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile', SHEET_2));
  await app.projects.items(7); // the Tasks tab was open; SHEET_2 itself never was
  net.down = true;
  await app.annotations.save(pin('a', 'Cracked tile, sent back to the tiler', SHEET_2));
  net.down = false;
  const { conflicts } = await offline.sync();
  assert.deepEqual(conflicts, []);
  assert.equal((await server.annotations.data.listBySheet(SHEET_2))[0].label, 'Cracked tile, sent back to the tiler');
});

check('a task moved to another sheet offline arrives there with the same id', async () => {
  const { net, server, app, offline } = setup();
  const a = pin('a', 'Off-sheet task');
  await server.annotations.data.save(a);
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.delete('a');
  await app.annotations.save(pin('a', 'Off-sheet task', SHEET_2));
  net.down = false;
  const { conflicts } = await offline.sync();
  assert.deepEqual(conflicts, []);
  assert.deepEqual(ids(await server.annotations.data.listBySheet(SHEET_2)), ['a']);
  assert.deepEqual(ids(await server.annotations.data.listBySheet(SHEET)), []);
});

check('losing the connection mid-sync stops there and keeps the rest, in order', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'First'));
  await app.annotations.save(pin('b', 'Second'));
  net.down = false;
  let saves = 0;
  server.annotations.refuse = () => {
    saves += 1;
    if (saves === 2) net.down = true;
    net.guard();
  };
  const report = await offline.sync();
  assert.equal(report.stopped, 'offline');
  assert.deepEqual(offline.status.state.waiting.map((c) => c.annotationId), ['b']);
  net.down = false;
  server.annotations.refuse = null;
  await offline.sync();
  assert.deepEqual(server.annotations.writes, ['save a', 'save b']);
});

check('a server error stops the sync and keeps the change, with the error shown', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'First'));
  net.down = false;
  server.annotations.refuse = () => {
    throw Object.assign(new Error('PUT /annotations/a failed: 500 Internal Server Error'), { status: 500 });
  };
  const report = await offline.sync();
  assert.equal(report.stopped, 'error');
  assert.equal(offline.status.state.waiting.length, 1);
  assert.match(offline.status.state.lastError, /500/);
});

check('two syncs at once send each change once', async () => {
  const { net, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'First'));
  await app.annotations.save(pin('b', 'Second'));
  net.down = false;
  await Promise.all([offline.sync(), offline.sync()]);
  assert.deepEqual(server.annotations.writes, ['save a', 'save b']);
});

check('a dismissed conflict is gone from the list', async () => {
  const { net, server, app, offline } = setup();
  await server.annotations.data.save(pin('a', 'Cracked tile'));
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Mine'));
  await server.annotations.data.delete('a');
  net.down = false;
  const { conflicts } = await offline.sync();
  await offline.dismiss(conflicts[0].id);
  assert.deepEqual(offline.status.state.conflicts, []);
});

check('each person\'s waiting changes are their own', async () => {
  const { net, identity, server, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await app.annotations.save(pin('a', 'Sam, offline'));
  identity.actor = ROBIN;
  await offline.refresh();
  assert.equal(offline.status.state.waiting.length, 0, 'Robin does not see Sam\'s');
  net.down = false;
  await offline.sync();
  assert.deepEqual(server.annotations.writes, [], 'and does not send them');
  identity.actor = SAM;
  await offline.sync();
  assert.deepEqual(server.annotations.writes, ['save a']);
});

check('the connection check notices the server coming back', async () => {
  const { net, offline } = setup();
  net.down = true;
  assert.equal(await offline.check(), false);
  assert.equal(offline.status.state.online, false);
  net.down = false;
  assert.equal(await offline.check(), true);
  assert.equal(offline.status.state.online, true);
});

check('the status tells its listeners when something starts waiting', async () => {
  const { net, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  const seen = [];
  const stop = offline.status.subscribe(() => seen.push(offline.status.state.waiting.length));
  net.down = true;
  await app.annotations.save(pin('a', 'x'));
  stop();
  assert.ok(seen.includes(1), `listeners saw ${JSON.stringify(seen)}`);
});

// =========================================================================
// 4. COMMENTS, PHOTOS, EXPORTS
// =========================================================================

check('a comment written offline is in the thread, then reaches the server with its own time', async () => {
  const { net, server, app, offline } = setup();
  net.down = true;
  await app.comments.post({ sheetId: SHEET, annotationId: 'a', text: 'Sub says Friday' });
  const [waiting] = await app.comments.listFor('a');
  assert.equal(waiting.text, 'Sub says Friday');
  assert.equal(waiting.at, '2026-11-28T14:30:00.000Z');
  assert.equal((await app.comments.counts(7)).get('a'), 1);
  net.down = false;
  await offline.sync();
  await offline.sync(); // a second run sends nothing more
  assert.deepEqual(server.comments.rows.map((r) => [r.detail, r.at, r.id === waiting.id]), [['Sub says Friday', '2026-11-28T14:30:00.000Z', true]]);
  assert.equal((await app.comments.counts(7)).get('a'), 1, 'not counted twice once it is on the server');
});

check('a photo added to an item offline is shown, then arrives with the same id after its picture', async () => {
  const { net, server, app, offline, localMedia } = setup();
  const a = pin('a', 'Cracked tile');
  net.down = true;
  const key = await app.media.put(new Blob(['jpeg bytes']));
  assert.ok(localMedia.blobs.has(key), 'the picture is kept on the device');
  const media = new MediaRef({ key, mimeType: 'image/jpeg', width: 40, height: 30 });
  const photo = await app.itemPhotos.add({ annotation: a, media });
  assert.deepEqual(ids(await app.itemPhotos.listFor('a')), [photo.id]);
  assert.deepEqual(ids((await app.itemPhotos.listForProject(7)).get('a') ?? []), [photo.id]);
  net.down = false;
  await offline.sync();
  assert.ok(server.media.blobs.has(key), 'the picture was uploaded under the key the item points to');
  assert.deepEqual(server.itemPhotos.rows.map((row) => row.id), [photo.id]);
});

check('a photo removed before it was sent is never sent at all', async () => {
  const { net, server, app, offline } = setup();
  net.down = true;
  const key = await app.media.put(new Blob(['jpeg bytes']));
  const media = new MediaRef({ key, mimeType: 'image/jpeg', width: 40, height: 30 });
  const photo = await app.itemPhotos.add({ annotation: pin('a', 'x'), media });
  await app.itemPhotos.remove(photo);
  await app.media.remove(key);
  assert.deepEqual(await app.itemPhotos.listFor('a'), []);
  net.down = false;
  await offline.sync();
  assert.deepEqual([server.itemPhotos.rows.length, server.media.blobs.size], [0, 0]);
});

check('issuing is refused offline, and while changes made offline are still waiting', async () => {
  const { net, app, offline } = setup();
  await app.annotations.listBySheet(SHEET);
  net.down = true;
  await assert.rejects(app.exports.record(issueOf({ [SHEET]: ['a'] })), /needs a connection/i);
  await app.annotations.save(pin('a', 'Waiting'));
  net.down = false;
  await assert.rejects(app.exports.record(issueOf({ [SHEET]: ['a'] })), /1 change made offline/i);
  await offline.sync();
  await app.exports.record(issueOf({ [SHEET]: ['a'] }));
});

check('a working copy exported offline is recorded once the server is back', async () => {
  const { net, server, app, offline } = setup();
  net.down = true;
  await app.exports.record(issueOf({ [SHEET]: ['a'] }, 'wc1', ExportRecord.MODE.NATIVE));
  net.down = false;
  await offline.sync();
  assert.deepEqual((await server.exports.data.listForDocument('Set.pdf')).map((r) => r.id), ['wc1']);
});

// =========================================================================
// 5. THE ADAPTERS
// =========================================================================

check('the HTTP client says "unreachable" for a dead network and a dead server behind a proxy', async () => {
  const dead = new HttpJsonClient('/api', async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(dead.request('/sheets/x/annotations'), (error) => {
    assert.ok(error instanceof ServerUnreachableError);
    assert.equal(error.message, 'Cannot reach the Punch List server at /api. Is the backend running?');
    return true;
  });
  for (const status of [502, 503, 504]) {
    const gateway = new HttpJsonClient('/api', async () => new Response('', { status, statusText: 'Bad Gateway' }));
    await rejectsAsUnreachable(gateway.request('/x'));
  }
  const broken = new HttpJsonClient('/api', async () => new Response('', { status: 500, statusText: 'Internal Server Error' }));
  await assert.rejects(broken.request('/x'), (error) => !(error instanceof ServerUnreachableError) && error.status === 500);
});

check('a comment and an item photo can be sent with the id and time they were made with', async () => {
  const bodies = [];
  const fetchFn = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: 'ph1', annotationId: 'a', media: { key: 'photo_1', mimeType: 'image/jpeg', width: 4, height: 3 }, caption: '', addedBy: SAM.toJSON(), addedAt: '2026-11-28T14:30:00Z' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  await new HttpCommentRepository('/api', fetchFn).post({ sheetId: SHEET, annotationId: 'a', text: 'Sub says Friday', id: 'c1', at: '2026-11-28T14:30:00.000Z' });
  await new HttpItemPhotoRepository('/api', fetchFn).add({ annotation: pin('a', 'x'), media: new MediaRef({ key: 'photo_1', mimeType: 'image/jpeg', width: 4, height: 3 }), id: 'ph1' });
  assert.deepEqual([bodies[0].id, bodies[0].at, bodies[1].id], ['c1', '2026-11-28T14:30:00.000Z', 'ph1']);
});

// --- helpers used above -------------------------------------------------

function issueOf(annotationIdsBySheet, id = 'x1', mode = ExportRecord.MODE.FLATTENED) {
  return new ExportRecord({
    id,
    documentName: 'Set.pdf',
    mode,
    exportedAt: '2026-11-28T14:10:00.000Z',
    exportedBy: SAM,
    annotationIdsBySheet,
  });
}

// --- run --------------------------------------------------------------------

let failed = 0;

for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error.message.split('\n').join('\n        ')}`);
  }
}

console.log(`\n${checks.length - failed}/${checks.length} offline checks passed.`);
process.exit(failed === 0 ? 0 : 1);
