import { test, expect } from '@playwright/test';

import { openFromLibrary, placePin, startProject } from './helpers.js';

// SCRUM-57, 72–74: a thread under the task, kept on the server.
test('a comment and its reply stay with the task after a reload', async ({ page }) => {
  await startProject(page);
  const at = { x: 140, y: 140 };
  await placePin(page, 'E2E: door closer slams', at);

  const panel = page.getByRole('complementary');
  await panel.getByLabel('Add a comment').fill('Sub says Friday');
  await panel.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(panel.getByText('Sub says Friday')).toBeVisible();
  await panel.getByRole('button', { name: 'Reply', exact: true }).click();
  await panel.getByLabel('Reply', { exact: true }).fill('Friday works for us');
  await panel.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(panel.getByText('Friday works for us')).toBeVisible();

  await page.reload();
  await openFromLibrary(page);
  await page.locator('.sheet-frame svg[viewBox]').first().click({ position: at });
  await expect(panel.getByText('Sub says Friday')).toBeVisible();
  await expect(panel.getByText('Friday works for us')).toBeVisible();
});
