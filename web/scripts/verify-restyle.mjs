/**
 * Checks that a markup already on the sheet can be given a new colour or
 * weight (testing report, defect D-04).
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * SRS use case 4 lets the user select a markup "to move, resize, recolour or
 * delete" it. The palette only ever set the style of the NEXT markup drawn, so
 * choosing a colour with a box selected did nothing to the box. Recolouring is
 * now a capability on the markup (`withStyle`, like `scaledBy` for resizing)
 * and one more edit through EditorService — so it is checked against the same
 * policies, saved the same way and undone the same way as a move.
 *
 * Plain Node and `node:assert`. Run it with:
 *
 *     npm run verify -- restyle
 */
import assert from 'node:assert/strict';

import '../src/domain/annotations/index.js';
import { ArrowMarkup } from '../src/domain/annotations/ArrowMarkup.js';
import { CloudMarkup } from '../src/domain/annotations/CloudMarkup.js';
import { InkMarkup } from '../src/domain/annotations/InkMarkup.js';
import { MarkupStyle } from '../src/domain/annotations/MarkupStyle.js';
import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import { RectangleMarkup } from '../src/domain/annotations/RectangleMarkup.js';
import { TextMarkup } from '../src/domain/annotations/TextMarkup.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import {
  ActiveSeals,
  CompositeEditPolicy,
  EditNotPermittedError,
  SealedByExportPolicy,
} from '../src/domain/policy/index.js';
import { EditorService } from '../src/domain/services/EditorService.js';
import { InMemoryAnnotationRepository } from '../src/infrastructure/persistence/InMemoryAnnotationRepository.js';

const SHEET = 'drawing.pdf#0';
const WHEN = new Date('2026-12-01T14:00:00Z');
const RED = new MarkupStyle();
const BLUE = new MarkupStyle('#1f5fd4', MarkupStyle.DEFAULT_WIDTH);
const THICK = new MarkupStyle(MarkupStyle.DEFAULT_COLOR, 4);

const p = (x, y) => new PdfPoint(x, y);
const box = (id = 'box') => new RectangleMarkup(id, SHEET, p(120, 600), p(240, 510), RED, WHEN);
const everyStyledKind = () => [
  box(),
  new CloudMarkup('cloud', SHEET, p(400, 600), p(540, 500), RED, WHEN),
  new ArrowMarkup('arrow', SHEET, p(120, 300), p(250, 340), RED, WHEN),
  new InkMarkup('ink', SHEET, [p(300, 300), p(360, 315), p(420, 330)], RED, WHEN),
  new TextMarkup('text', SHEET, p(150, 420), 'SEE DETAIL 3/A-401', 12, RED, WHEN),
];

function build() {
  const repository = new InMemoryAnnotationRepository();
  const activeSeals = new ActiveSeals();
  const policy = new CompositeEditPolicy([new SealedByExportPolicy(() => activeSeals.ids)]);
  const editor = new EditorService(repository, { policy });
  return { repository, activeSeals, editor };
}

const stored = async (repository, id) => (await repository.listBySheet(SHEET)).find((a) => a.id === id);
const withoutStyle = (annotation) => {
  const { style, ...rest } = annotation.serializePayload();
  void style;
  return rest;
};

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// --- the capability ----------------------------------------------------------

check('box, cloud, arrow, freehand and callout each take a new style and keep everything else', () => {
  for (const original of everyStyledKind()) {
    const kind = original.getKind();
    assert.equal(typeof original.withStyle, 'function', `${kind} has no withStyle`);

    const restyled = original.withStyle(BLUE);
    assert.notEqual(restyled, original, `${kind}: a copy, not the same object`);
    assert.equal(restyled.constructor, original.constructor, `${kind}: keeps its own type`);
    assert.equal(restyled.id, original.id, `${kind}: same id, so it is the same item`);
    assert.equal(restyled.sheetId, original.sheetId);
    assert.equal(restyled.createdAt.getTime(), original.createdAt.getTime());
    assert.deepEqual(restyled.style.toJSON(), BLUE.toJSON(), `${kind}: the new style`);
    assert.deepEqual(withoutStyle(restyled), withoutStyle(original), `${kind}: same shape and place`);
    assert.deepEqual(original.style.toJSON(), RED.toJSON(), `${kind}: the original is untouched`);
  }
});

check('a pin has no style to change, so the editor offers no restyle', () => {
  const { editor } = build();
  const pin = new Pin('pin', SHEET, p(100, 200), 'Cracked tile', PinStatus.OPEN, WHEN);
  assert.equal(typeof pin.withStyle, 'undefined');
  assert.equal(editor.canRestyle(pin), false);
  assert.equal(editor.canRestyle(box()), true);
});

// --- through the editor --------------------------------------------------------

check('recolouring is saved and is one undoable step named for what changed', async () => {
  const { repository, editor } = build();
  await editor.add(box());

  await editor.restyle(box(), BLUE);
  assert.equal((await stored(repository, 'box')).style.color, BLUE.color);
  assert.equal(editor.peekUndo(), 'Recolour box');

  await editor.undo();
  assert.equal((await stored(repository, 'box')).style.color, RED.color, 'undo puts the old colour back');

  await editor.redo();
  assert.equal((await stored(repository, 'box')).style.color, BLUE.color, 'redo puts the new one back');
});

check('changing only the weight is named as a weight change', async () => {
  const { repository, editor } = build();
  await editor.add(box());

  await editor.restyle(box(), THICK);
  assert.equal((await stored(repository, 'box')).style.strokeWidth, 4);
  assert.equal(editor.peekUndo(), 'Change weight of box');
});

check('choosing the style a markup already has records nothing', async () => {
  const { editor } = build();
  await editor.add(box());
  const before = editor.peekUndo();

  const result = await editor.restyle(box(), new MarkupStyle(RED.color, RED.strokeWidth));
  assert.equal(result.style.color, RED.color);
  assert.equal(editor.peekUndo(), before, 'no undo step for a change that changed nothing');
});

check('an issued markup cannot be recoloured', async () => {
  const { repository, activeSeals, editor } = build();
  await editor.add(box());
  activeSeals.add(['box']);

  await assert.rejects(editor.restyle(box(), BLUE), EditNotPermittedError);
  assert.equal((await stored(repository, 'box')).style.color, RED.color, 'the issued colour stands');
});

// --- runner --------------------------------------------------------------------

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

console.log(failed === 0 ? `\nAll ${checks.length} restyle checks passed.` : `\n${failed} of ${checks.length} restyle checks FAILED.`);
process.exit(failed === 0 ? 0 : 1);
