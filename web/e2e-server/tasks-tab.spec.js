import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { startProject } from './helpers.js';

// SCRUM-55, 60–68: every task in one list, one made off the drawings, the CSV.
test('a task made off the drawings is in the Tasks list and its CSV', async ({ page }) => {
  await startProject(page);
  const description = 'E2E: replace the cracked tile at the lobby entrance';

  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  await page.getByRole('button', { name: 'New task', exact: true }).click();
  await page.getByText('Off a sheet', { exact: true }).click();
  await page.getByLabel('What needs doing?').fill(description);
  await page.getByRole('button', { name: 'Create task', exact: true }).click();

  const table = page.getByRole('table', { name: 'Tasks' });
  await expect(table.getByText(description)).toBeVisible();

  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  const csv = await readFile(await (await downloaded).path(), 'utf8');
  expect(csv).toContain(description);
});
