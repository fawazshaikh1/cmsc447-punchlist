import { test, expect } from '@playwright/test';

import { DRAWING, placePin, serverMarkups, sheetIdOf, startProject } from './helpers.js';

const REVISION = 'sample-drawing-set (rev 2).pdf';

// SCRUM-90, 91: a revised set arrives, and open items move to the same sheet.
test('open items move to the same sheet of a revised set, flagged until someone confirms', async ({ page }) => {
  const { projectId } = await startProject(page);
  const description = 'E2E: carry me to the revised set';
  const at = { x: 160, y: 160 };
  await placePin(page, description, at);

  await page.getByRole('button', { name: 'Drawings', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Open a drawing' })
    .getByTitle(`Upload a revision of ${DRAWING}`)
    .locator('input[type=file]')
    .setInputFiles(`public/${DRAWING}`);

  // The revision opens behind the Drawings dialog, with its offer to carry.
  const carry = page.getByRole('button', { name: 'Carry forward 1' });
  await expect(carry).toBeVisible();
  await page.getByRole('dialog', { name: 'Open a drawing' }).getByRole('button', { name: 'Close' }).click();
  await carry.click();
  await page.locator('.sheet-frame svg[viewBox]').first().click({ position: at });
  const confirm = page.getByRole('complementary').getByRole('button', { name: 'Confirm location' });
  await expect(confirm).toBeVisible();
  await confirm.click();
  await expect(confirm).toBeHidden();

  await expect
    .poll(async () => (await serverMarkups(page, sheetIdOf(projectId, 0, REVISION))).map((m) => m.payload?.label))
    .toContain(description);
});
