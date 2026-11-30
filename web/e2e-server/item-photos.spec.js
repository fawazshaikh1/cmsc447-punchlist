import { test, expect } from '@playwright/test';
import { PDFDocument, PDFName } from 'pdf-lib';
import { readFile } from 'node:fs/promises';

import { PHOTO, placePin, startProject } from './helpers.js';

const SHEETS_IN_THE_SAMPLE = 4;

// SCRUM-88: a photo on the item itself, and a page per item in the issued PDF.
test("a photo added to an item is on the item's own page in the issued PDF", async ({ page }) => {
  await startProject(page);
  await placePin(page, 'E2E: chipped door frame at 106');

  const photos = page.getByRole('complementary').getByRole('region', { name: 'Photos' });
  await photos.getByRole('button', { name: 'Add photo', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Choose a file', { exact: true }).click();
  await (await chooser).setFiles({ name: 'frame.png', mimeType: 'image/png', buffer: PHOTO });
  await page.getByRole('dialog').getByRole('button', { name: 'Add photo', exact: true }).click();
  await expect(photos.getByRole('img')).toHaveCount(1);

  await page.getByRole('button', { name: 'Issue PDF' }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Issue and lock/ }).click();
  const pdf = await PDFDocument.load(await readFile(await (await downloaded).path()));

  // The sheets, then the schedule, then one page for the one item.
  const pages = pdf.getPages();
  expect(pages).toHaveLength(SHEETS_IN_THE_SAMPLE + 2);
  const objects = pages.at(-1).node.Resources()?.lookup(PDFName.of('XObject'));
  // An image is a stream; its Subtype is on the stream's dictionary.
  const images = (objects?.keys() ?? []).filter((key) => objects.lookup(key).dict?.get(PDFName.of('Subtype'))?.toString() === '/Image');
  expect(images.length).toBeGreaterThan(0);
});
