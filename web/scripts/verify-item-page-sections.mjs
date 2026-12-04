/**
 * Checks that an item's comment threads are printed on its page — in the
 * issued PDF and in the punch list report (SRS 4.9.2, spec 7.1).
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * A conversation about an item — "is this the north door or the south one?",
 * "replaced, please re-inspect" — is part of what the person holding the PDF
 * needs to act on it. Until now it lived only in the app: the issued PDF and
 * the report printed an item's details and photos, and none of what had been
 * said about it.
 *
 * Both documents now print "item page sections" after the details, and the
 * comment threads are the first. These checks read the text of real PDFs, so
 * if they pass, the words are on the page.
 *
 *     npm run verify -- sections
 */
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';

import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';

import '../src/domain/annotations/index.js';
import '../src/domain/details/index.js';
import '../src/domain/flags/index.js';
import '../src/domain/punchlist/index.js';
import '../src/domain/rules/index.js';
import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import { Comment } from '../src/domain/comments/index.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import { Actor } from '../src/domain/identity/Actor.js';
import { CounterIdGenerator } from '../src/domain/identity/CounterIdGenerator.js';
import { StaticIdentityProvider } from '../src/domain/identity/StaticIdentityProvider.js';
import { CommentThreadsSection, ItemPageSection } from '../src/domain/itempages/index.js';
import { CommentRepository } from '../src/domain/ports/CommentRepository.js';
import { AnnotationService } from '../src/domain/services/AnnotationService.js';
import { ReportService } from '../src/domain/services/ReportService.js';
import { FlattenedSheetExporter } from '../src/infrastructure/export/FlattenedSheetExporter.js';
import { PunchListDetailWriter } from '../src/infrastructure/export/PunchListDetailWriter.js';
import { PunchListPageWriter } from '../src/infrastructure/export/PunchListPageWriter.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';
import { PdfLibReportRenderer } from '../src/infrastructure/reports/PdfLibReportRenderer.js';

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// --- fixtures ---------------------------------------------------------------

const PROJECT = 7;
const SHEET = `p${PROJECT}:drawing.pdf#0`;
const casey = new Actor({ id: '3', displayName: 'Casey Collab', company: 'Metro Drywall', role: 'collaborator' });
const avery = new Actor({ id: '1', displayName: 'Avery Admin', company: 'Demo GC', role: 'admin' });

const pin = (id, label, status = PinStatus.OPEN) =>
  new Pin(id, SHEET, new PdfPoint(300, 400), label, status, new Date('2026-11-02T12:00:00Z'));

const said = (id, annotationId, text, author, at, replyTo = '') =>
  new Comment({ id, annotationId, sheetId: SHEET, text, author, at, replyTo });

/** Comments as the server keeps them, and a record of what was asked. */
class FakeComments extends CommentRepository {
  constructor(byItem = new Map()) {
    super();
    this.byItem = byItem;
    this.asked = { counts: [], listFor: [] };
  }
  async listFor(annotationId) {
    this.asked.listFor.push(annotationId);
    return this.byItem.get(annotationId) ?? [];
  }
  async counts(projectId) {
    this.asked.counts.push(projectId);
    return new Map([...this.byItem].map(([id, comments]) => [id, comments.length]));
  }
  async post() {
    throw new Error('not used');
  }
}

/** A question, its answer, and a second question — given out of order. */
const conversation = () => [
  said('c3', 'a', 'Also: is the closer on the order?', avery, '2026-12-02T09:00:00Z'),
  said('c2', 'a', 'South door. Replaced, please re-inspect.', casey, '2026-12-01T16:30:00Z', 'c1'),
  said('c1', 'a', 'Is this the north door or the south one?', avery, '2026-12-01T10:00:00Z'),
];

async function blankSheet() {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  return doc.save();
}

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

/** Issues a drawing with these items and these comments; the text of each page. */
async function issued(items, comments) {
  const exporter = new FlattenedSheetExporter({
    reports: [new PunchListPageWriter(), new PunchListDetailWriter({ sections: [new CommentThreadsSection(comments)] })],
  });
  const { bytes } = await exporter.exportAnnotated({
    sourceBytes: await blankSheet(),
    pages: [{ pageIndex: 0, annotations: items, sheetLabel: 'A-101' }],
    author: 'Verifier',
    documentName: 'drawing.pdf',
  });
  return pageTexts(bytes);
}

/** A report of these items, without the drawing or photos; the text of each page. */
async function reported(items, sections) {
  const repository = new InMemoryAnnotationRepository();
  for (const item of items) await repository.save(item);
  const service = new ReportService(
    new AnnotationService(repository, new CounterIdGenerator()),
    new PdfLibReportRenderer({ sections }),
    { identity: new StaticIdentityProvider(avery), now: () => new Date('2026-12-03T15:00:00Z') },
  );
  const result = await service.generate({
    sourceBytes: null,
    pageCount: 1,
    sheetIdFor: () => SHEET,
    sheetLabelFor: () => 'A-101',
    documentName: 'drawing.pdf',
    projectName: 'Engineering Building',
    includeLocations: false,
    includePhotos: false,
  });
  return pageTexts(result.bytes);
}

// =========================================================================
// 1. THE SECTION
// =========================================================================

check('a section must say what it is and how it reads what it prints', () => {
  class Unfinished extends ItemPageSection {
    getId() {
      return 'unfinished';
    }
  }
  assert.throws(() => new Unfinished(), /load/);
});

check('the threads are read once for the project, then only for items with something said', async () => {
  const comments = new FakeComments(new Map([['a', conversation()], ['z', [said('z1', 'z', 'Not in this document', casey, '2026-12-01T10:00:00Z')]]]));
  const found = await new CommentThreadsSection(comments).load({ projectId: PROJECT, itemIds: ['a', 'b'] });

  assert.deepEqual(comments.asked.counts, [PROJECT], 'one read for the whole project');
  assert.deepEqual(comments.asked.listFor, ['a'], 'b has no comments and z is not in the document');
  assert.deepEqual([...found.keys()], ['a']);
});

check('a thread is printed oldest first, each reply under the comment it answers', async () => {
  const found = await new CommentThreadsSection(new FakeComments(new Map([['a', conversation()]]))).load({ projectId: PROJECT, itemIds: ['a'] });
  const content = found.get('a');

  assert.equal(content.heading, 'Comments (3)');
  assert.deepEqual(
    content.entries.map(({ lead, text, depth }) => [lead, text, depth]),
    [
      ['Avery Admin (Demo GC), 2026-12-01', 'Is this the north door or the south one?', 0],
      ['Casey Collab (Metro Drywall), 2026-12-01', 'South door. Replaced, please re-inspect.', 1],
      ['Avery Admin (Demo GC), 2026-12-02', 'Also: is the closer on the order?', 0],
    ],
  );
});

check('with nowhere to read comments from, or no project, nothing is read and nothing printed', async () => {
  assert.equal((await new CommentThreadsSection(null).load({ projectId: PROJECT, itemIds: ['a'] })).size, 0);

  const comments = new FakeComments(new Map([['a', conversation()]]));
  assert.equal((await new CommentThreadsSection(comments).load({ projectId: null, itemIds: ['a'] })).size, 0);
  assert.deepEqual(comments.asked.counts, []);
});

check('a section is required to be one', () => {
  assert.throws(() => new CommentThreadsSection({ listFor() {} }), TypeError);
  assert.throws(() => new PunchListDetailWriter({ sections: [{ load: async () => new Map() }] }), TypeError);
  assert.throws(() => new PdfLibReportRenderer({ sections: [{ load: async () => new Map() }] }), TypeError);
});

// =========================================================================
// 2. THE ISSUED PDF
// =========================================================================

check('the issued PDF prints an item’s comment threads on its own page', async () => {
  const texts = await issued([pin('a', 'Fire door closer missing'), pin('b', 'Ceiling tile stained')], new FakeComments(new Map([['a', conversation()]])));

  assert.equal(texts.length, 4, 'the drawing, the schedule, then one page for each item');
  assert.match(texts[2], /ITEM 1/);
  assert.match(texts[2], /Comments \(3\)/);
  assert.match(texts[2], /Avery Admin \(Demo GC\), 2026-12-01/);
  assert.match(texts[2], /Is this the north door or the south one\?/);
  assert.match(texts[2], /South door. Replaced, please re-inspect./);
  assert.match(texts[2], /Also: is the closer on the order\?/);
  assert.ok(
    texts[2].indexOf('north door') < texts[2].indexOf('South door') && texts[2].indexOf('South door') < texts[2].indexOf('closer on the order'),
    'in the order people spoke',
  );
  assert.doesNotMatch(texts[3], /Comments/, 'nothing was said about item 2, so it has no comments section');
});

check('a long conversation continues on the next page, and every word of it is printed', async () => {
  const long = Array.from({ length: 40 }, (_, i) =>
    said(`c${i}`, 'a', `Comment ${i + 1}: the frame is still out of plumb by about five millimetres at the head.`, casey, `2026-12-01T10:${String(i).padStart(2, '0')}:00Z`),
  );
  const texts = await issued([pin('a', 'Door frame out of plumb')], new FakeComments(new Map([['a', long]])));

  assert.ok(texts.length >= 4, 'the drawing, the schedule and at least two pages for the item');
  assert.match(texts.at(-1), /ITEM 1 \(continued\)/);
  const item = texts.slice(2).join('\n');
  for (let i = 1; i <= 40; i++) assert.match(item, new RegExp(`Comment ${i}:`), `comment ${i} is printed`);
});

check('text a standard font cannot draw is written, not thrown', async () => {
  const texts = await issued(
    [pin('a', 'Seal gap')],
    new FakeComments(new Map([['a', [said('c1', 'a', 'Gap is 2½″ — see RFI №12 ✓', casey, '2026-12-01T10:00:00Z')]]])),
  );
  assert.match(texts[2], /Gap is 2/);
});

// =========================================================================
// 3. THE REPORT
// =========================================================================

check('the report prints an item’s comment threads on its own page', async () => {
  const texts = await reported(
    [pin('a', 'Fire door closer missing'), pin('b', 'Ceiling tile stained')],
    [new CommentThreadsSection(new FakeComments(new Map([['a', conversation()]])))],
  );

  assert.equal(texts.length, 4, 'the cover, the item list, then one page for each item');
  assert.match(texts[2], /Item 1/);
  assert.match(texts[2], /COMMENTS \(3\)/);
  assert.match(texts[2], /Casey Collab \(Metro Drywall\), 2026-12-01/);
  assert.match(texts[2], /South door. Replaced, please re-inspect./);
  assert.doesNotMatch(texts[3], /COMMENTS/);
});

check('in the report too, a long conversation continues and nothing is lost', async () => {
  const long = Array.from({ length: 45 }, (_, i) =>
    said(`c${i}`, 'a', `Remark ${i + 1}: still waiting on the hardware supplier for the replacement closer.`, avery, `2026-12-01T10:${String(i).padStart(2, '0')}:00Z`),
  );
  const texts = await reported([pin('a', 'Closer missing')], [new CommentThreadsSection(new FakeComments(new Map([['a', long]])))]);

  assert.ok(texts.length >= 4, 'the cover, the list and at least two pages for the item');
  assert.match(texts.at(-1), /Item 1 \(continued\)/);
  assert.match(texts.at(-1), /COMMENTS \(45\), CONTINUED/);
  const item = texts.slice(2).join('\n');
  for (let i = 1; i <= 45; i++) assert.match(item, new RegExp(`Remark ${i}:`), `remark ${i} is printed`);
});

check('a report is still made when comments cannot be read — they are worth having, not worth failing it over', async () => {
  class Unreachable extends ItemPageSection {
    getId() {
      return 'unreachable';
    }
    async load() {
      throw new Error('server unreachable');
    }
  }
  const texts = await reported([pin('a', 'Fire door closer missing')], [new Unreachable()]);
  assert.equal(texts.length, 3);
  assert.match(texts[2], /Fire door closer missing/);
});

// --- run --------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${String(error.stack ?? error.message).split('\n').join('\n        ')}`);
  }
}

console.log(`\n${checks.length - failed}/${checks.length} item page section checks passed.`);
process.exit(failed === 0 ? 0 : 1);
