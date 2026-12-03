import { test, expect } from '@playwright/test';
import { PDFDocument, PDFName } from 'pdf-lib';
import { readFile } from 'node:fs/promises';

import { details, PHOTO, placePin, serverMarkups, sheetIdOf, startProject } from './helpers.js';

/** What the server asks of every change (backend/access.go). */
const APP = { 'X-Punchlist-Request': '1' };

/** The subtypes of the XObjects a page draws — '/Form' for the drawing, '/Image' for a photo. */
function drawnObjects(pdfPage) {
  const objects = pdfPage.node.Resources()?.lookup(PDFName.of('XObject'));
  return (objects?.keys() ?? []).map((key) => objects.lookup(key).dict?.get(PDFName.of('Subtype'))?.toString());
}

// The punch list report: anyone's, any time, with each item's place on the
// drawing and its photos — and it locks nothing, unlike Issue PDF.
test('a punch list report with the item photo is made from the Reports page, and locks nothing', async ({ page }) => {
  await startProject(page);
  const description = 'E2E: cracked glazing at the stair 2 door';
  await placePin(page, description);

  const photos = page.getByRole('complementary').getByRole('region', { name: 'Photos' });
  await photos.getByRole('button', { name: 'Add photo', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Choose a file', { exact: true }).click();
  await (await chooser).setFiles({ name: 'glazing.png', mimeType: 'image/png', buffer: PHOTO });
  await page.getByRole('dialog').getByRole('button', { name: 'Add photo', exact: true }).click();
  await expect(photos.getByRole('img')).toHaveCount(1);

  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Punch list report' })).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Generate PDF report' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/punch-list-report-\d{4}-\d{2}-\d{2}\.pdf$/);

  // A cover, the list, and the one item's page — with the drawing and the photo on it.
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  expect(pdf.getPageCount()).toBe(3);
  const drawn = drawnObjects(pdf.getPage(2));
  expect(drawn).toContain('/Form');
  expect(drawn).toContain('/Image');
  await expect(page.getByRole('status').filter({ hasText: /punch-list-report/ })).toContainText('1 item on 3 pages');

  // Nothing was issued: the item is as editable as before.
  await page.getByRole('tab', { name: 'Sheets', exact: true }).click();
  await page.getByRole('complementary').getByRole('tab', { name: 'Punch list' }).click();
  await page.getByRole('complementary').getByText(description).click();
  await expect(details(page)).toBeEditable();
});

// Home is one tap from anywhere, and another project opens without signing out.
test('the mark goes home from any section, and the project menu opens another project', async ({ page }) => {
  await startProject(page, 'E2E first site');
  const created = await page.request.post('/api/projects', { headers: APP, data: { name: 'E2E second site' } });
  expect(created.ok(), await created.text()).toBeTruthy();
  await page.reload();

  // Signing in, or coming back, lands on the project's home.
  const home = (name) => page.getByRole('heading', { level: 1, name });
  await expect(home('E2E first site')).toBeVisible();

  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await page.getByRole('button', { name: 'Punch List — home' }).click();
  await expect(home('E2E first site')).toBeVisible();

  await page.getByRole('button', { name: /switch project$/ }).click();
  await page.getByRole('menuitemradio', { name: /^E2E second site/ }).click();
  await expect(home('E2E second site')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Drawings in E2E second site' })).toBeVisible();
});

// Any colour, from the picker: typed as a hex code here, drawn as a box, kept by the server.
test('a colour typed into the picker is the colour of the next markup, on the server', async ({ page }) => {
  const { projectId } = await startProject(page);

  await page.getByRole('button', { name: /^Colour and weight/ }).click();
  const hex = page.getByRole('dialog', { name: 'Markup style' }).getByLabel('Hex');
  await hex.fill('7c3aed');
  await hex.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Colour and weight: #7C3AED/ })).toBeVisible();

  await page.getByRole('radio', { name: 'Box', exact: true }).click();
  const sheet = page.locator('.sheet-frame svg[viewBox]').first();
  const box = await sheet.boundingBox();
  await page.mouse.move(box.x + 160, box.y + 160);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 230, { steps: 6 });
  await page.mouse.up();

  await expect
    .poll(async () => (await serverMarkups(page, sheetIdOf(projectId))).map((markup) => markup.payload?.style?.color))
    .toContain('#7c3aed');
});
