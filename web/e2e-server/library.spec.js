import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

import { DRAWING, startProject } from './helpers.js';

const APP = { 'X-Punchlist-Request': '1' };
const SECOND = 'Mechanical set.pdf';

/**
 * The project's drawing library, where drawings are "opened by double-click"
 * (SRS 4.9.2).
 *
 * Testing report, defect D-03: with two drawings listed, double-clicking one
 * opened the OTHER. The first click started opening the drawing and the list
 * redrew under the pointer; the second click started opening whichever row was
 * then there, and the open that finished last won. Every session reproduced it.
 */
test('double-clicking a drawing opens that drawing when another is listed', async ({ page }) => {
  const { projectId } = await startProject(page, 'Library');

  // A second drawing: the sample under another title, so a different file.
  const pdf = await PDFDocument.load(readFileSync(`public/${DRAWING}`));
  pdf.setTitle('Mechanical set');
  const uploaded = await page.request.post(
    `/api/projects/${projectId}/documents?name=${encodeURIComponent(SECOND)}`,
    { headers: { ...APP, 'Content-Type': 'application/pdf' }, data: Buffer.from(await pdf.save()) },
  );
  expect(uploaded.ok(), await uploaded.text()).toBeTruthy();

  await page.reload();
  const library = page.getByRole('region', { name: /^Drawings in / });
  await expect(library.getByText(SECOND, { exact: true })).toBeVisible();

  await library.getByText(DRAWING, { exact: true }).dblclick();
  await expect(page.locator('.sheet-frame svg[viewBox]').first()).toBeVisible();

  // Long enough for a second open, had one started, to finish and take over.
  await page.waitForTimeout(2000);
  const topBar = page.getByRole('banner').first();
  await expect(topBar).toContainText(DRAWING);
  await expect(topBar).not.toContainText(SECOND);
});
