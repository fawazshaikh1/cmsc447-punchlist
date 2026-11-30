/**
 * Checks the words drawn on an exported sheet (SCRUM-89: issued PDFs opened in
 * other viewers).
 *
 * ===========================================================================
 * WHAT THIS IS REALLY PROVING
 * ===========================================================================
 * Opened in Preview, a pin described "Café door — Ø 50 mm hinge" read
 * "Caf- door - - 50 mm hinge": the pin label and the photo caption turned every
 * character outside plain ASCII into a dash, though Helvetica draws é, Ø and
 * the em dash perfectly well. And a description with a character it cannot
 * draw — a ✓, an emoji — did worse: measuring it threw, and the whole export
 * failed for one pasted character.
 *
 * 1. WHAT THE FONT CAN DRAW IS DRAWN: accented Latin and Ø reach the page as
 *    themselves. Quotes and dashes are straightened first, as on screen — the
 *    canvas and the export draw the same text (see toDrawable in pinLabel).
 * 2. WHAT IT CANNOT DRAW BECOMES ONE "?", and the export goes ahead — for a
 *    pin and for a photo caption, issued or as a working copy.
 *
 * Run with: npm run verify -- pdf-text
 */
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';

import { PDFDocument } from 'pdf-lib';

import '../src/domain/annotations/index.js';
import { Pin, PinStatus } from '../src/domain/annotations/Pin.js';
import { PhotoMarkup } from '../src/domain/annotations/PhotoMarkup.js';
import { PdfPoint } from '../src/domain/geometry/PdfPoint.js';
import { MediaRef } from '../src/domain/media/MediaRef.js';
import { MediaStore } from '../src/domain/ports/MediaStore.js';
import { FlattenedSheetExporter } from '../src/infrastructure/export/FlattenedSheetExporter.js';
import { PdfLibSheetExporter } from '../src/infrastructure/export/PdfLibSheetExporter.js';

const SHEET = 'drawing.pdf#0';

/** A real 8×6 PNG, for a photo the exporter has to embed. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGM44aKNFTEMpAQANHU6Ue0yGhgAAAAASUVORK5CYII=',
  'base64',
);

class OnePhoto extends MediaStore {
  async put() {
    return 'photo_1';
  }
  async get() {
    return new Blob([PNG], { type: 'image/png' });
  }
  async remove() {}
}

const pin = (label) => new Pin('p1', SHEET, new PdfPoint(300, 400), label, PinStatus.OPEN, new Date('2026-11-29T12:00:00Z'));
const photo = (caption) =>
  new PhotoMarkup(
    'ph1',
    SHEET,
    new PdfPoint(100, 500),
    new MediaRef({ key: 'photo_1', mimeType: 'image/png', width: 8, height: 6 }),
    caption,
    120,
    new Date('2026-11-29T12:00:00Z'),
  );

async function blankSheet() {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  return doc.save();
}

const EXPORTERS = [
  ['issued (flattened)', () => new FlattenedSheetExporter({ media: new OnePhoto() })],
  ['working copy (native)', () => new PdfLibSheetExporter({ media: new OnePhoto() })],
];

async function exported(makeExporter, annotation) {
  const result = await makeExporter().exportAnnotated({
    sourceBytes: await blankSheet(),
    pages: [{ pageIndex: 0, annotations: [annotation] }],
    author: 'Verifier',
  });
  return result instanceof Uint8Array ? result : result.bytes;
}

/**
 * Every string a content stream draws with Tj, as the bytes it holds — read as
 * latin1, so a WinAnsi byte reads as its own value (0x97 for the em dash).
 */
async function drawnStrings(bytes) {
  const doc = await PDFDocument.load(bytes);
  const found = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const raw = object?.getContents?.();
    if (!raw) continue;
    let text;
    try {
      text = inflateSync(Buffer.from(raw)).toString('latin1');
    } catch {
      text = Buffer.from(raw).toString('latin1');
    }
    for (const match of text.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) found.push(match[1].replace(/\\([()\\])/g, '$1'));
  }
  return found.join('\n');
}

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

for (const [mode, makeExporter] of EXPORTERS) {
  check(`${mode}: a pin's accents and Ø reach the page as themselves`, async () => {
    const text = await drawnStrings(await exported(makeExporter, pin('Café door — “closer” slams, Ø 50 mm hinge')));
    assert.ok(text.includes('Café door - "closer" slams, Ø 50 mm hinge'), `drawn: ${JSON.stringify(text)}`);
  });

  check(`${mode}: a character the font cannot draw becomes "?" — and the export goes ahead`, async () => {
    const text = await drawnStrings(await exported(makeExporter, pin('Done ✓ and checked 🙂 by Zoë')));
    assert.ok(text.includes('Done ? and checked ? by Zoë'), `drawn: ${JSON.stringify(text)}`);
  });

  check(`${mode}: a photo caption keeps its accents, and an undrawable one does not stop the export`, async () => {
    const text = await drawnStrings(await exported(makeExporter, photo('Façade ✓ — east')));
    assert.ok(text.includes('Façade ? - east'), `drawn: ${JSON.stringify(text)}`);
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

console.log(`\n${checks.length - failed}/${checks.length} PDF text checks passed.`);
process.exit(failed === 0 ? 0 : 1);
