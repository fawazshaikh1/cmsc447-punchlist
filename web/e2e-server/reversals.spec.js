import { test, expect } from '@playwright/test';

import { details, placePin, startProject } from './helpers.js';

// SCRUM-58, 78–81: send a task back with a reason; bring back a deleted one.
test('a task sent back asks why, and a deleted pin comes back from Recently deleted', async ({ page }) => {
  await startProject(page);
  const description = 'E2E: missing outlet cover in corridor 104';
  await placePin(page, description);

  const panel = page.getByRole('complementary');
  const status = panel.getByRole('combobox', { name: 'Status', exact: true });
  await status.selectOption({ label: 'Closed' });
  await page.getByRole('button', { name: 'Close item', exact: true }).click();
  await expect(status).toHaveValue('closed');
  await status.selectOption({ label: 'Open' });
  const why = page.getByRole('dialog', { name: 'Why is it going back?' });
  await why.getByRole('textbox').fill('Cover is cracked, replace it');
  await why.getByRole('button', { name: 'Send back to Open' }).click();
  await expect(status).toHaveValue('open');
  await expect(panel.getByText(/Cover is cracked, replace it/)).toBeVisible();

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Delete');
  await expect(details(page)).toBeHidden();

  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  await page.getByRole('button', { name: 'Recently deleted', exact: true }).click();
  const bin = page.getByRole('dialog', { name: 'Recently deleted' });
  await expect(bin.getByText(description)).toBeVisible();
  await bin.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(bin.getByText(/Restored/)).toBeVisible();
  await bin.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('table', { name: 'Tasks' }).getByText(description)).toBeVisible();
});
