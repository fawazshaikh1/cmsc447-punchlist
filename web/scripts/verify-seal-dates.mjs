/**
 * Checks that a locked markup says WHEN it was issued, and by whom (testing
 * report, defect D-05).
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * SRS use case 4: a change to a sealed markup is "refused, with the issue date
 * shown". The refusal was right but its words were fixed text, because the
 * seal knew only WHICH ids were locked — not the issue that locked them. The
 * export history has always recorded who issued what and when; these checks
 * hold that the first flattened issue holding a markup is found, remembered
 * beside the seal, and named in the refusal the panel shows.
 *
 * Plain Node and `node:assert`. Run it with:
 *
 *     npm run verify -- seal-dates
 */
import assert from 'node:assert/strict';

import '../src/domain/annotations/index.js';
import { MarkupStyle } from '../src/domain/annotations/MarkupStyle.js';
import { RectangleMarkup } from '../src/domain/annotations/RectangleMarkup.js';
import { ExportRecord } from '../src/domain/export/ExportRecord.js';
import { describeIssue, issuesThatSealed } from '../src/domain/export/sealingIssues.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import {
  ActiveSeals,
  CompositeEditPolicy,
  EditPolicy,
  SealedByExportPolicy,
} from '../src/domain/policy/index.js';
import { IdGenerator } from '../src/domain/ports/IdGenerator.js';
import { SheetExporter } from '../src/domain/ports/SheetExporter.js';
import { AnnotationService } from '../src/domain/services/AnnotationService.js';
import { EditorService } from '../src/domain/services/EditorService.js';
import { ExportService } from '../src/domain/services/ExportService.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';
import { InMemoryExportHistoryRepository } from '../src/infrastructure/persistence/InMemoryExportHistoryRepository.js';

const SHEET = 'drawing.pdf#0';
const DOCUMENT = 'drawing.pdf';
const { FLATTENED, NATIVE } = ExportRecord.MODE;

// Midday UTC, so the calendar day is the same in every American time zone.
const FIRST = { at: '2026-12-01T17:00:00.000Z', by: 'Avery Admin (Apex GC)' };
const LATER = { at: '2026-12-03T17:00:00.000Z', by: 'Robin Field (Rivera Electric)' };

const record = (id, mode, { at, by }, ids) =>
  new ExportRecord({ id, documentName: DOCUMENT, mode, exportedAt: at, exportedBy: by, annotationIdsBySheet: { [SHEET]: ids } });

const box = (id = 'box') =>
  new RectangleMarkup(id, SHEET, new PdfPoint(120, 600), new PdfPoint(240, 510), new MarkupStyle(), new Date(FIRST.at));

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// --- finding the issue ---------------------------------------------------------

check('the FIRST flattened issue holding a markup is the one that sealed it', () => {
  // Newest first, as listForDocument returns them. A re-issue holds the
  // markups an earlier issue locked; it must not take the credit for them.
  const issues = issuesThatSealed([
    record('e3', FLATTENED, LATER, ['a', 'b']),
    record('e2', NATIVE, { at: '2026-12-02T17:00:00.000Z', by: 'Sam Sub' }, ['c']),
    record('e1', FLATTENED, FIRST, ['a']),
  ]);

  assert.deepEqual(issues.get('a'), FIRST);
  assert.deepEqual(issues.get('b'), LATER);
  assert.equal(issues.has('c'), false, 'a working copy seals nothing');
});

check('an issue reads as its day, spelled out, and the person who issued it', () => {
  assert.equal(describeIssue(FIRST), 'on 1 Dec 2026 by Avery Admin (Apex GC)');
  assert.equal(describeIssue({ at: FIRST.at, by: '' }), 'on 1 Dec 2026');
});

// --- remembering it --------------------------------------------------------------

check('ActiveSeals keeps each seal\'s issue, and the first issue stays the first', () => {
  const seals = new ActiveSeals();
  seals.replace(['a'], new Map([['a', FIRST]]));
  assert.deepEqual(seals.issueOf('a'), FIRST);

  seals.add(['a', 'b'], LATER); // a re-issue: 'a' was locked before it
  assert.deepEqual(seals.issueOf('a'), FIRST);
  assert.deepEqual(seals.issueOf('b'), LATER);

  // Ids alone — another sheet, or the tasks list — leave what is known alone.
  seals.replace(['b']);
  assert.deepEqual(seals.issueOf('b'), LATER);
  assert.equal(seals.issueOf('never-issued'), undefined);
});

// --- saying it --------------------------------------------------------------------

check('the refusal names the day and the person when the issue is known', () => {
  const seals = new ActiveSeals();
  seals.replace(['a'], new Map([['a', FIRST]]));
  const policy = new SealedByExportPolicy(() => seals.ids, (id) => seals.issueOf(id));

  const decision = policy.check({ annotation: { id: 'a' }, intent: EditPolicy.INTENT.UPDATE });
  assert.equal(decision.denied, true);
  assert.equal(decision.code, 'sealed');
  assert.match(decision.reason, /issued in a flattened PDF on 1 Dec 2026 by Avery Admin \(Apex GC\)/);
});

check('without a known issue the markup is still locked, in the old words', () => {
  const seals = new ActiveSeals();
  seals.replace(['a']);
  for (const policy of [
    new SealedByExportPolicy(() => seals.ids, (id) => seals.issueOf(id)),
    new SealedByExportPolicy(() => seals.ids),
  ]) {
    const decision = policy.check({ annotation: { id: 'a' }, intent: EditPolicy.INTENT.MOVE });
    assert.equal(decision.denied, true);
    assert.match(decision.reason, /^This markup was included in a flattened PDF that has already been issued/);
  }
});

// --- end to end, through the real services ------------------------------------------

class SequentialIds extends IdGenerator {
  #n = 0;
  next() {
    this.#n += 1;
    return `id-${this.#n}`;
  }
}

class FlatteningExporter extends SheetExporter {
  async exportAnnotated() {
    return new Uint8Array([1, 2, 3]);
  }
  seals() {
    return true;
  }
}

check('issued through ExportService and read back from the history, the lock gives the date', async () => {
  const repository = new InMemoryAnnotationRepository();
  const history = new InMemoryExportHistoryRepository();
  const ids = new SequentialIds();
  const seals = new ActiveSeals();
  const editor = new EditorService(repository, {
    policy: new CompositeEditPolicy([new SealedByExportPolicy(() => seals.ids, (id) => seals.issueOf(id))]),
  });
  const issuing = new ExportService(new AnnotationService(repository, ids), new FlatteningExporter(), history, ids);

  await editor.add(box());
  await issuing.exportDocument({
    sourceBytes: new ArrayBuffer(8), pageCount: 1, sheetIdFor: () => SHEET, author: 'Verifier', documentName: DOCUMENT,
  });

  // What the editor does when the sheet opens.
  const [sealed, records] = await Promise.all([
    history.sealedIdsForSheet(DOCUMENT, SHEET),
    history.listForDocument(DOCUMENT),
  ]);
  seals.replace(sealed, issuesThatSealed(records));

  const decision = editor.canEdit(box());
  assert.equal(decision.denied, true);
  assert.ok(
    decision.reason.includes(describeIssue({ at: records[0].exportedAt, by: records[0].exportedBy })),
    `the reason should name the issue: ${decision.reason}`,
  );
});

// --- runner ---------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error.message}`);
  }
}

console.log(failed === 0 ? `\nAll ${checks.length} seal-date checks passed.` : `\n${failed} of ${checks.length} seal-date checks FAILED.`);
process.exit(failed === 0 ? 0 : 1);
