import { test, expect } from '@playwright/test';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

import { placePin, startProject } from './helpers.js';

/**
 * The text drawn on one page. pdf-lib compresses page content and writes text
 * in the standard fonts as hex strings, so both are undone here.
 */
function textOn(pdf, pageIndex) {
  const contents = pdf.context.lookup(pdf.getPage(pageIndex).node.get(PDFName.of('Contents')));
  const streams = contents instanceof PDFArray
    ? Array.from({ length: contents.size() }, (_, i) => pdf.context.lookup(contents.get(i)))
    : [contents];
  const found = [];
  for (const stream of streams) {
    const raw = Buffer.from(stream.getContents());
    let text;
    try {
      text = inflateSync(raw).toString('latin1');
    } catch {
      text = raw.toString('latin1');
    }
    for (const match of text.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) found.push(Buffer.from(match[1].replace(/\s+/g, ''), 'hex').toString('latin1'));
    for (const match of text.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) found.push(match[1]);
  }
  return found.join('\n');
}

async function downloadedPdf(page, click) {
  const downloaded = page.waitForEvent('download');
  await click();
  return PDFDocument.load(await readFile(await (await downloaded).path()));
}

// SRS 4.9.2: what was said about an item is printed on its page — in the
// report anyone can make, and in the PDF an admin issues.
test("an item's comment thread is printed on its page in the report and in the issued PDF", async ({ page }) => {
  await startProject(page);
  await placePin(page, 'E2E: hold-open missing at door 104');

  const panel = page.getByRole('complementary');
  await panel.getByLabel('Add a comment').fill('Which leaf, left or right?');
  await panel.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(panel.getByText('Which leaf, left or right?')).toBeVisible();
  await panel.getByRole('button', { name: 'Reply', exact: true }).click();
  await panel.getByLabel('Reply', { exact: true }).fill('Left leaf, fitted this morning');
  await panel.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(panel.getByText('Left leaf, fitted this morning')).toBeVisible();

  // The report: the cover, the list, then the item's page with the thread.
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  const report = await downloadedPdf(page, () => page.getByRole('button', { name: 'Generate PDF report' }).click());
  const reported = textOn(report, report.getPageCount() - 1);
  expect(reported).toContain('COMMENTS (2)');
  expect(reported).toContain('Avery Tester (Test GC)');
  expect(reported).toContain('Which leaf, left or right?');
  expect(reported).toContain('Left leaf, fitted this morning');

  // The issued PDF: the item's page, after the drawing and the schedule.
  await page.getByRole('tab', { name: 'Sheets', exact: true }).click();
  await page.getByRole('button', { name: 'Issue PDF' }).click();
  const issued = await downloadedPdf(page, () => page.getByRole('button', { name: /^Issue and lock/ }).click());
  const itemPage = textOn(issued, issued.getPageCount() - 1);
  expect(itemPage).toContain('ITEM 1');
  expect(itemPage).toContain('Comments (2)');
  expect(itemPage).toContain('Which leaf, left or right?');
  expect(itemPage).toContain('Left leaf, fitted this morning');
});
