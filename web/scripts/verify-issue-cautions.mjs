/**
 * Checks what the issue question raises before markups are locked (K-5).
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * Carrying items forward to a revised sheet flags each one "Sheet revised"
 * until someone checks it still sits in the right place. Issuing locks a pin
 * where it is. The question asked before an issue used to say nothing about
 * those items, so an admin could lock a pin the revision had moved out from
 * under — and nothing could move it afterwards.
 *
 * These checks run the real ExportService with the real registry, so if they
 * pass, the question counts exactly what the issue would lock.
 *
 *     npm run verify -- cautions
 */
import assert from 'node:assert/strict';

import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import '../src/domain/annotations/index.js';
import '../src/domain/details/index.js';
import '../src/domain/rules/index.js';
import { IssueCaution, IssueCautionRegistry, RevisedSheetCaution } from '../src/domain/cautions/index.js';
import { LocationCheckField } from '../src/domain/details/index.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import { AnnotationService } from '../src/domain/services/AnnotationService.js';
import { ExportService } from '../src/domain/services/ExportService.js';
import { IdGenerator } from '../src/domain/ports/IdGenerator.js';
import { SheetExporter } from '../src/domain/ports/SheetExporter.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';
import { InMemoryExportHistoryRepository } from '../src/infrastructure/persistence/InMemoryExportHistoryRepository.js';

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// --- fixtures ---------------------------------------------------------------

const SHEET = 'drawing.pdf#0';
const DOCUMENT = 'drawing.pdf';
const OLD_SET = 'A-set rev 0.pdf';

class SequentialIds extends IdGenerator {
  #n = 0;
  next() {
    this.#n += 1;
    return `ann-${this.#n}`;
  }
}

/** Flattens, so it seals: the only kind of export the question is asked for. */
class SealingExporter extends SheetExporter {
  async exportAnnotated() {
    return new Uint8Array([1, 2, 3]);
  }
  seals() {
    return true;
  }
}

const pin = (id, label = 'Cracked tile') =>
  new Pin(id, SHEET, new PdfPoint(100, 200), label, PinStatus.OPEN, new Date('2026-11-18T12:00:00Z'));

/** As a revision leaves it: carried forward, its place not yet checked. */
const carried = (id, label) => pin(id, label).withDetail(LocationCheckField.KEY, OLD_SET);

function build() {
  const repository = new InMemoryAnnotationRepository();
  const ids = new SequentialIds();
  const service = new ExportService(
    new AnnotationService(repository, ids),
    new SealingExporter(),
    new InMemoryExportHistoryRepository(),
    ids,
  );
  const ask = () => service.summarize({ pageCount: 1, sheetIdFor: () => SHEET, documentName: DOCUMENT });
  const issue = () =>
    service.exportDocument({ sourceBytes: new ArrayBuffer(8), pageCount: 1, sheetIdFor: () => SHEET, author: 'Verifier', documentName: DOCUMENT });
  return { repository, ask, issue };
}

// =========================================================================
// 1. THE CAUTION
// =========================================================================

check('an item carried to a revised sheet is cautioned about; a checked one is not', () => {
  const caution = new RevisedSheetCaution();
  assert.equal(caution.appliesTo(carried('a')), true);
  assert.equal(caution.appliesTo(carried('a').withDetail(LocationCheckField.KEY, '')), false, 'confirmed: nothing to raise');
  assert.equal(caution.appliesTo(pin('b')), false, 'never carried forward');
});

check('the caution never throws on an odd markup', () => {
  const caution = new RevisedSheetCaution();
  assert.equal(caution.appliesTo(null), false);
  assert.equal(caution.appliesTo({}), false);
  assert.equal(caution.appliesTo({ details: { get: () => { throw new Error('broken'); } } }), false);
});

check('it says how many, that they cannot be moved once issued, and what to do', () => {
  const one = new RevisedSheetCaution().describe(1);
  assert.equal(one.headline, '1 item is still flagged “Sheet revised”.');
  assert.match(one.detail, /locked where it is and cannot be moved/);
  assert.match(one.detail, /pressing “Confirm location”/, 'names the button that clears the flag');

  const three = new RevisedSheetCaution().describe(3);
  assert.equal(three.headline, '3 items are still flagged “Sheet revised”.');
  assert.match(three.detail, /locked where they are and cannot be moved/);
  assert.match(three.detail, /each one on the sheet and pressing its “Confirm location”/);
});

// =========================================================================
// 2. THE REGISTRY
// =========================================================================

check('a caution must say what it is, when it applies and what to tell the user', () => {
  class Unfinished extends IssueCaution {
    getId() {
      return 'unfinished';
    }
  }
  assert.throws(() => new Unfinished(), /appliesTo/);
});

check('only cautions, with a lowercase hyphenated id, can be registered', () => {
  assert.throws(() => IssueCautionRegistry.register({ getId: () => 'fake' }), TypeError);
  class Shouting extends IssueCaution {
    getId() {
      return 'NOT OK';
    }
    appliesTo() {
      return false;
    }
    describe() {
      return { headline: '', detail: '' };
    }
  }
  assert.throws(() => IssueCautionRegistry.register(new Shouting()), /lowercase/);
});

check('the product raises the revised-sheet caution', () => {
  assert.ok(IssueCautionRegistry.all().some((caution) => caution.getId() === RevisedSheetCaution.ID));
});

check('a caution counts the markups it applies to, and one that applies to none is left out', () => {
  const found = IssueCautionRegistry.cautionsFor([carried('a'), pin('b'), carried('c')]);
  assert.deepEqual(found.map(({ id, count }) => ({ id, count })), [{ id: 'sheet-revised', count: 2 }]);
  assert.equal(found[0].headline, '2 items are still flagged “Sheet revised”.');

  assert.deepEqual(IssueCautionRegistry.cautionsFor([pin('b')]), []);
  assert.deepEqual(IssueCautionRegistry.cautionsFor([]), []);
});

// =========================================================================
// 3. THE ISSUE QUESTION
// =========================================================================

check('K-5: the question counts the items still flagged "Sheet revised"', async () => {
  const app = build();
  await app.repository.save(carried('a', 'Door frame out of plumb'));
  await app.repository.save(carried('b', 'Missing outlet cover'));
  await app.repository.save(pin('c', 'Paint touch-up'));

  const summary = await app.ask();
  assert.equal(summary.annotationCount, 3);
  assert.deepEqual(summary.cautions.map(({ id, count }) => ({ id, count })), [{ id: 'sheet-revised', count: 2 }]);
  assert.equal(summary.cautions[0].headline, '2 items are still flagged “Sheet revised”.');
});

check('once the locations are confirmed there is nothing to raise', async () => {
  const app = build();
  await app.repository.save(carried('a').withDetail(LocationCheckField.KEY, ''));
  await app.repository.save(pin('b'));
  assert.deepEqual((await app.ask()).cautions, []);
});

check('an item an earlier issue locked is not raised again: this issue does not change it', async () => {
  const app = build();
  await app.repository.save(carried('a'));
  await app.issue();

  await app.repository.save(pin('b'));
  const summary = await app.ask();
  assert.equal(summary.annotationCount, 1);
  assert.equal(summary.alreadyLockedCount, 1);
  assert.deepEqual(summary.cautions, []);
});

// =========================================================================
// 4. A BROKEN CAUTION — last, because a registration cannot be taken back
// =========================================================================

check('a caution that throws is left out rather than taking the question down', () => {
  class Broken extends IssueCaution {
    getId() {
      return 'broken-for-this-check';
    }
    appliesTo() {
      throw new Error('broken');
    }
    describe() {
      return { headline: 'never', detail: 'never' };
    }
  }
  const warn = console.warn;
  console.warn = () => {};
  try {
    IssueCautionRegistry.register(new Broken());
    const found = IssueCautionRegistry.cautionsFor([carried('a')]);
    assert.deepEqual(found.map(({ id }) => id), ['sheet-revised']);
  } finally {
    console.warn = warn;
  }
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

console.log(`\n${checks.length - failed}/${checks.length} issue caution checks passed.`);
process.exit(failed === 0 ? 0 : 1);
