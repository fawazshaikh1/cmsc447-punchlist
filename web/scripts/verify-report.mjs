/**
 * Checks the punch list report: the PDF anyone on a project can make, at any
 * time, of where the punch list stands.
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * The schedule and the photo pages were only ever produced by **Issue PDF**:
 * an admin's button that also makes every markup permanent. So the question a
 * superintendent asks every week — "send me the punch list, with photos" —
 * could only be answered by locking the drawing, and only by an admin.
 * Reported as "I can't get the button to generate report with pictures and
 * everything like a final punch list report".
 *
 * The report is its own document — a cover with the totals, the list of
 * items, then a page per item with where it is on the drawing, what is
 * recorded about it and its photos — and making it changes nothing: no seal,
 * no export record.
 *
 *     npm run verify -- report
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

import { PDFArray, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

import '../src/domain/annotations/index.js';
import '../src/domain/details/index.js';
import '../src/domain/flags/index.js';
import '../src/domain/punchlist/index.js';
import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import { RectangleMarkup } from '../src/domain/annotations/RectangleMarkup.js';
import { OffSheetTask } from '../src/domain/annotations/OffSheetTask.js';
import { MarkupStyle } from '../src/domain/annotations/MarkupStyle.js';
import { ItemDetails } from '../src/domain/details/index.js';
import { DueDateField } from '../src/domain/details/fields/DueDateField.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import { Actor } from '../src/domain/identity/Actor.js';
import { StaticIdentityProvider } from '../src/domain/identity/StaticIdentityProvider.js';
import { CounterIdGenerator } from '../src/domain/identity/CounterIdGenerator.js';
import { ItemPhoto } from '../src/domain/itemphotos/ItemPhoto.js';
import { ItemPhotoRepository } from '../src/domain/ports/ItemPhotoRepository.js';
import { MediaStore } from '../src/domain/ports/MediaStore.js';
import { ReportRenderer } from '../src/domain/ports/ReportRenderer.js';
import {
  ItemSummary,
  PunchListReport,
  REPORT_SCOPES,
  ReportScope,
  scopeIncludes,
} from '../src/domain/reports/index.js';
import { AnnotationService } from '../src/domain/services/AnnotationService.js';
import { ReportService } from '../src/domain/services/ReportService.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';
import { PdfLibReportRenderer } from '../src/infrastructure/reports/PdfLibReportRenderer.js';

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// --- fixtures -------------------------------------------------------------------

const DRAWING = 'A-set.pdf';
const sheet = (pageIndex) => `p7:${DRAWING}#${pageIndex}`;
const RAISED = new Date('2026-11-20T15:00:00Z');
const TODAY = new Date('2026-12-02T15:00:00Z');

const pin = (id, pageIndex, label, status = PinStatus.OPEN, { x = 300, y = 400, due } = {}) =>
  new Pin(
    id,
    sheet(pageIndex),
    new PdfPoint(x, y),
    label,
    status,
    RAISED,
    due ? ItemDetails.fromJSON({ [DueDateField.KEY]: due }) : undefined,
  );

const box = (id, pageIndex) =>
  new RectangleMarkup(id, sheet(pageIndex), new PdfPoint(10, 10), new PdfPoint(60, 60), new MarkupStyle('#e8342a', 2), RAISED);

const avery = new Actor({ id: '1', displayName: 'Avery Admin', company: 'Demo GC', role: 'admin' });

class CapturingRenderer extends ReportRenderer {
  constructor() {
    super();
    this.calls = [];
  }
  async render(report, options) {
    this.calls.push({ report, options });
    return { bytes: new Uint8Array([37, 80, 68, 70]), pageCount: 4 };
  }
}

async function serviceWith(annotations, { renderer = new CapturingRenderer(), identity = new StaticIdentityProvider(avery) } = {}) {
  const repository = new InMemoryAnnotationRepository();
  for (const annotation of annotations) await repository.save(annotation);
  const service = new ReportService(new AnnotationService(repository, new CounterIdGenerator()), renderer, {
    identity,
    now: () => TODAY,
  });
  return { service, renderer };
}

const request = (overrides = {}) => ({
  sourceBytes: new ArrayBuffer(8),
  pageCount: 3,
  sheetIdFor: sheet,
  sheetLabelFor: (index) => `A-10${index + 1}`,
  sheetTitleFor: (index) => `A-10${index + 1} · LEVEL ${index + 1} FLOOR PLAN`,
  documentName: DRAWING,
  projectName: 'Engineering Building',
  ...overrides,
});

// --- the scope ------------------------------------------------------------------

check('each scope takes the statuses its name says', () => {
  const statuses = [PinStatus.OPEN, PinStatus.READY_FOR_REVIEW, PinStatus.CLOSED];
  const taken = (scope) => statuses.filter((status) => scopeIncludes(scope, status));
  assert.deepEqual(taken(ReportScope.ALL), statuses);
  assert.deepEqual(taken(ReportScope.UNRESOLVED), [PinStatus.OPEN, PinStatus.READY_FOR_REVIEW]);
  assert.deepEqual(taken(ReportScope.OPEN), [PinStatus.OPEN]);
  assert.deepEqual(REPORT_SCOPES.map((scope) => scope.id), [ReportScope.ALL, ReportScope.UNRESOLVED, ReportScope.OPEN]);
});

// --- the summary ----------------------------------------------------------------

check('the summary counts punch items by status, and only punch items', () => {
  const summary = ItemSummary.of(
    [
      pin('a', 0, 'Open one'),
      pin('b', 0, 'Open two', PinStatus.OPEN, { due: '2026-11-25' }),
      pin('c', 1, 'Waiting', PinStatus.READY_FOR_REVIEW, { due: '2026-11-01' }),
      pin('d', 1, 'Done', PinStatus.CLOSED, { due: '2026-11-01' }),
      box('e', 0),
      new OffSheetTask('f', 'p7:~tasks#0', 'Off the drawings', PinStatus.OPEN, RAISED),
    ],
    { today: TODAY },
  );
  assert.equal(summary.open, 3, 'two pins and the task off the drawings');
  assert.equal(summary.readyForReview, 1);
  assert.equal(summary.closed, 1);
  assert.equal(summary.total, 5, 'the box is a markup, not an item');
  assert.equal(summary.overdue, 1, 'only an OPEN item past its due date is overdue');
  assert.equal(summary.percentClosed, 20);
});

check('an empty summary is zero everywhere, never NaN', () => {
  const summary = ItemSummary.of([], { today: TODAY });
  assert.equal(summary.total, 0);
  assert.equal(summary.percentClosed, 0);
});

// --- the service ----------------------------------------------------------------

check('items keep the numbers they have on the drawing, whatever is left out', async () => {
  const { service, renderer } = await serviceWith([
    pin('one', 0, 'Cracked tile', PinStatus.OPEN, { x: 100, y: 120 }),
    pin('two', 0, 'Paint touch-up', PinStatus.CLOSED, { x: 300, y: 120 }),
    pin('three', 1, 'Missing door stop', PinStatus.READY_FOR_REVIEW),
    box('box', 0),
  ]);

  const result = await service.generate(request({ scope: ReportScope.UNRESOLVED }));
  const { report } = renderer.calls[0];

  assert.deepEqual(report.entries.map((entry) => [entry.number, entry.description]), [
    [1, 'Cracked tile'],
    [3, 'Missing door stop'],
  ]);
  assert.equal(result.itemCount, 2);
  assert.equal(result.totalCount, 3);
  assert.equal(report.summary.total, 3, 'the cover describes the whole set, not just what is listed');
  assert.equal(report.scopeLabel, 'Open and ready for review');
});

check('each listed item knows where it is: its sheet, its point and its sheet title', async () => {
  const { service, renderer } = await serviceWith([
    pin('one', 0, 'Cracked tile', PinStatus.OPEN, { x: 111, y: 222 }),
    pin('three', 2, 'Missing door stop'),
  ]);

  await service.generate(request());
  const { report } = renderer.calls[0];

  assert.deepEqual(report.locationOf(report.entries[0]), { pageIndex: 0, x: 111, y: 222 });
  assert.deepEqual(report.locationOf(report.entries[1]), { pageIndex: 2, x: 300, y: 400 });
  assert.equal(report.entries[1].sheetLabel, 'A-103');
  assert.equal(report.sheetTitleOf(report.entries[1]), 'A-103 · LEVEL 3 FLOOR PLAN');
});

check('the report says who made it, when, for which project and drawing', async () => {
  const { service, renderer } = await serviceWith([pin('one', 0, 'Cracked tile')]);
  const result = await service.generate(request());
  const { report, options } = renderer.calls[0];

  assert.equal(report.generatedBy, 'Avery Admin (Demo GC)');
  assert.equal(report.generatedAt.toISOString(), TODAY.toISOString());
  assert.equal(report.projectName, 'Engineering Building');
  assert.equal(report.projectId, 7, 'read from the sheet ids, for the item photos');
  assert.equal(report.documentName, DRAWING);
  assert.ok(options.sourceBytes instanceof ArrayBuffer, 'the drawing is handed over for the location views');
  assert.equal(result.fileName, 'A-set-punch-list-report-2026-12-02.pdf');
  assert.deepEqual(Array.from(result.bytes), [37, 80, 68, 70]);
});

check('nobody signed in is named as the product, not as "this device"', async () => {
  const { service, renderer } = await serviceWith([pin('one', 0, 'Cracked tile')], { identity: new StaticIdentityProvider() });
  await service.generate(request());
  assert.equal(renderer.calls[0].report.generatedBy, 'Punch List');
});

check('overdue items are marked on the report', async () => {
  const { service, renderer } = await serviceWith([
    pin('late', 0, 'Late', PinStatus.OPEN, { due: '2026-11-30' }),
    pin('fine', 0, 'Fine', PinStatus.OPEN, { due: '2026-12-30' }),
  ]);
  await service.generate(request());
  const { report } = renderer.calls[0];
  assert.deepEqual(report.entries.map((entry) => report.isOverdue(entry)), [true, false]);
});

check('a drawing with no punch items makes no report', async () => {
  const { service, renderer } = await serviceWith([box('box', 0)]);
  const result = await service.generate(request());
  assert.equal(renderer.calls.length, 0);
  assert.equal(result.bytes, null);
  assert.equal(result.totalCount, 0);
});

check('progress is reported sheet by sheet', async () => {
  const { service } = await serviceWith([pin('one', 0, 'Cracked tile')]);
  const seen = [];
  await service.generate(request({ onProgress: (done, total) => seen.push(`${done}/${total}`) }));
  assert.deepEqual(seen, ['1/3', '2/3', '3/3']);
});

check('the options are carried to the renderer as chosen', async () => {
  const { service, renderer } = await serviceWith([pin('one', 0, 'Cracked tile')]);
  await service.generate(request({ includePhotos: false, includeLocations: false }));
  const { report } = renderer.calls[0];
  assert.equal(report.includePhotos, false);
  assert.equal(report.includeLocations, false);
});

check('a renderer must implement render', () => {
  class Hollow extends ReportRenderer {}
  assert.throws(() => new Hollow(), TypeError);
  assert.throws(() => new ReportService({}, new CapturingRenderer()), TypeError, 'and the service checks what it is given');
});

// --- the PDF ----------------------------------------------------------------------

// A 1x1 PNG: real image bytes, so pdf-lib embeds it as it would a photo.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

class FakePhotos extends ItemPhotoRepository {
  constructor(byItem) {
    super();
    this.byItem = byItem;
  }
  async listFor(annotationId) {
    return this.byItem.get(annotationId) ?? [];
  }
  async listForProject() {
    return this.byItem;
  }
  async add() {
    throw new Error('not used');
  }
  async remove() {
    throw new Error('not used');
  }
}

class FakeMedia extends MediaStore {
  async put() {
    throw new Error('not used');
  }
  async get(key) {
    return key === 'photo-1' ? new Blob([PNG], { type: 'image/png' }) : null;
  }
  async remove() {}
}

const photo = (id, annotationId, key, caption) =>
  ItemPhoto.fromJSON({
    id,
    annotationId,
    media: { key, mimeType: 'image/png', width: 1600, height: 1200, byteSize: 70 },
    caption,
    addedBy: avery.toJSON(),
    addedAt: '2026-11-21T10:00:00Z',
  });

function decodeStream(stream) {
  if (!stream) return '';
  const raw = stream.getContents?.();
  if (!raw) return '';
  try {
    return Buffer.from(inflateSync(Buffer.from(raw))).toString('latin1');
  } catch {
    return Buffer.from(raw).toString('latin1');
  }
}

/** The text drawn on each page, one string per page. */
async function pageTexts(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const contents = page.node.get(PDFName.of('Contents'));
    const resolved = doc.context.lookup(contents);
    const streams = resolved instanceof PDFArray
      ? Array.from({ length: resolved.size() }, (_, i) => doc.context.lookup(resolved.get(i)))
      : [resolved];
    const found = [];
    for (const stream of streams) {
      const text = decodeStream(stream);
      for (const match of text.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) found.push(match[1].replace(/\\([()\\])/g, '$1'));
      for (const match of text.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
        found.push(Buffer.from(match[1].replace(/\s+/g, ''), 'hex').toString('latin1'));
      }
    }
    return found.join('\n');
  });
}

/** How many objects of a subtype the file holds — forms (the drawing) or images (photos). */
async function countOf(bytes, subtype) {
  const doc = await PDFDocument.load(bytes);
  let count = 0;
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = object?.dict;
    if (dict && dict.get(PDFName.of('Subtype')) === PDFName.of(subtype)) count += 1;
  }
  return count;
}

async function realReport(items, { includeLocations = true, includePhotos = true, photos = new Map(), scope } = {}) {
  const file = await readFile('public/sample-drawing-set.pdf');
  const sourceBytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const source = await PDFDocument.load(sourceBytes);
  const { service } = await serviceWith(items, {
    renderer: new PdfLibReportRenderer({ media: new FakeMedia(), itemPhotos: new FakePhotos(photos) }),
  });
  return service.generate(
    request({ sourceBytes, pageCount: source.getPageCount(), includeLocations, includePhotos, ...(scope ? { scope } : {}) }),
  );
}

check('the PDF is a cover, the item list, then a page for each item', async () => {
  const result = await realReport(
    [
      pin('one', 0, 'Cracked floor tile at the lobby entrance', PinStatus.OPEN, { x: 200, y: 300, due: '2026-11-25' }),
      pin('two', 0, 'Paint touch-up beside door 104', PinStatus.READY_FOR_REVIEW, { x: 420, y: 260 }),
      pin('three', 1, 'Missing door stop', PinStatus.CLOSED, { x: 150, y: 500 }),
    ],
    { photos: new Map([['one', [photo('ph1', 'one', 'photo-1', 'Tile by the mat')]]]) },
  );

  const doc = await PDFDocument.load(result.bytes);
  assert.equal(doc.getPageCount(), 5);
  assert.equal(result.pageCount, 5);
  assert.equal(doc.getTitle(), 'Punch list report - Engineering Building');

  const pages = await pageTexts(result.bytes);
  assert.match(pages[0], /Punch list report/i, 'the cover names itself');
  assert.match(pages[0], /Engineering Building/);
  assert.match(pages[0], /Avery Admin/);
  assert.match(pages[1], /Cracked floor tile at the lobby entrance/, 'the list has every item');
  assert.match(pages[1], /Missing door stop/);
  assert.match(pages[2], /Item 1/);
  assert.match(pages[2], /Tile by the mat/, 'a photo has its caption under it');
  assert.match(pages[2], /OVERDUE/i);
  assert.match(pages[4], /Item 3/);
  assert.match(pages[4], /Page 5 of 5/, 'every page after the cover is numbered');
});

check('the drawing is embedded once per sheet, however many items are on it', async () => {
  const result = await realReport([
    pin('one', 0, 'First', PinStatus.OPEN, { x: 100, y: 100 }),
    pin('two', 0, 'Second', PinStatus.OPEN, { x: 300, y: 300 }),
    pin('four', 0, 'Third', PinStatus.OPEN, { x: 500, y: 200 }),
    pin('three', 1, 'Fourth', PinStatus.OPEN, { x: 150, y: 500 }),
  ]);
  assert.equal(await countOf(result.bytes, 'Form'), 2, 'two sheets with items, two embedded sheets');
});

check('a photo is embedded in the item page', async () => {
  const result = await realReport([pin('one', 0, 'First')], {
    photos: new Map([['one', [photo('ph1', 'one', 'photo-1', 'Close-up')]]]),
  });
  assert.ok((await countOf(result.bytes, 'Image')) >= 1);
});

check('a photo whose bytes are gone is a named gap, not a failed report', async () => {
  const result = await realReport([pin('one', 0, 'First')], {
    photos: new Map([['one', [photo('ph1', 'one', 'missing', 'Lost one')]]]),
  });
  const pages = await pageTexts(result.bytes);
  assert.match(pages[2], /Photo not available/);
});

check('without locations or photos the item pages carry neither', async () => {
  const result = await realReport([pin('one', 0, 'First')], {
    includeLocations: false,
    includePhotos: false,
    photos: new Map([['one', [photo('ph1', 'one', 'photo-1', 'Close-up')]]]),
  });
  assert.equal(await countOf(result.bytes, 'Form'), 0);
  assert.equal(await countOf(result.bytes, 'Image'), 0);
});

check('text a standard font cannot draw is written, not thrown', async () => {
  const result = await realReport([pin('one', 0, 'Seal “gap” ✓ — 2½″ at grid C/4 → see RFI №12')]);
  const pages = await pageTexts(result.bytes);
  assert.match(pages[1], /Seal/);
});

check('a long list runs onto more pages and every item is still there', async () => {
  const many = Array.from({ length: 40 }, (_, index) =>
    pin(`p${index}`, index % 2, `Item number ${index + 1} needs attention near grid line ${index}`, PinStatus.OPEN, {
      x: 60 + (index % 10) * 50,
      y: 80 + Math.floor(index / 10) * 120,
    }),
  );
  const result = await realReport(many, { includeLocations: false, includePhotos: false });
  const pages = await pageTexts(result.bytes);
  const listPages = pages.slice(1, pages.length - 40);
  assert.ok(listPages.length >= 2, `40 items should not fit on one list page (got ${listPages.length})`);
  for (let index = 0; index < 40; index++) {
    assert.ok(listPages.some((text) => text.includes(`Item number ${index + 1} needs`)), `item ${index + 1} is listed`);
  }
});

check('the report model is plain data the renderer can read', () => {
  const report = new PunchListReport({ documentName: 'X.pdf', generatedAt: TODAY, generatedBy: 'Someone' });
  assert.equal(report.scope, ReportScope.ALL);
  assert.equal(report.fileName, 'X-punch-list-report-2026-12-02.pdf');
  assert.equal(report.entries.length, 0);
});

// --- runner -------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error.stack ?? error.message}`);
  }
}

console.log(failed === 0 ? `\nAll ${checks.length} report checks passed.` : `\n${failed} of ${checks.length} report checks FAILED.`);
process.exit(failed === 0 ? 0 : 1);
