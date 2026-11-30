import { test, expect } from '@playwright/test';

import { startProject } from './helpers.js';

// SCRUM-56, 69–71: a starred sheet, and finding any sheet by its number.
test('a starred sheet is one tap away, and any sheet is found by its number', async ({ page }) => {
  await startProject(page);
  const picker = page.getByRole('combobox', { name: 'Sheet', exact: true });
  // Numbers and titles are read from the title blocks in the background.
  await expect(picker.locator('option:checked')).toHaveText(/A-101/);

  await page.getByRole('button', { name: 'Bookmark this sheet' }).click();
  await expect(page.getByRole('button', { name: 'Remove this sheet from your bookmarks' })).toBeVisible();

  await page.getByRole('button', { name: 'Bookmarks', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Bookmarks' });
  await expect(menu.getByRole('list', { name: 'Bookmarked sheets' })).toContainText('A-101');

  await menu.getByLabel('Find a sheet by number or title').fill('a201');
  await menu.getByRole('list', { name: 'Sheets found' }).getByRole('button', { name: /A-201/ }).click();
  await expect(picker.locator('option:checked')).toHaveText(/A-201/);
});
