import { test, expect } from '@playwright/test';

import { DRAWING, placePin, selectPin, startProject } from './helpers.js';

// K-5: the question asked before an issue names the items still flagged
// "Sheet revised" — while the admin can still cancel — and stops once their
// locations are confirmed.
test('the issue question names items whose place on a revised sheet is unchecked', async ({ page }) => {
  await startProject(page);
  const description = 'E2E: check my place before issuing';
  const at = { x: 160, y: 160 };
  await placePin(page, description, at);

  // A revision of the set, and the item carried to it, as revisions.spec.js does.
  await page.getByRole('button', { name: 'Drawings', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Open a drawing' })
    .getByTitle(`Upload a revision of ${DRAWING}`)
    .locator('input[type=file]')
    .setInputFiles(`public/${DRAWING}`);
  const carry = page.getByRole('button', { name: 'Carry forward 1' });
  await expect(carry).toBeVisible();
  await page.getByRole('dialog', { name: 'Open a drawing' }).getByRole('button', { name: 'Close' }).click();
  await carry.click();
  await selectPin(page, description, at);
  const confirmLocation = page.getByRole('complementary').getByRole('button', { name: 'Confirm location' });
  await expect(confirmLocation).toBeVisible();

  // Asked first, above the explanation of what becomes permanent.
  await page.getByRole('button', { name: 'Issue PDF' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('1 item is still flagged “Sheet revised”.');
  await expect(question).toContainText('pressing “Confirm location” first');
  await question.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(question).toBeHidden();

  // Checked and confirmed: nothing left to raise.
  await confirmLocation.click();
  await expect(confirmLocation).toBeHidden();
  await page.getByRole('button', { name: 'Issue PDF' }).click();
  await expect(question).toContainText('will become permanent');
  await expect(question).not.toContainText('Sheet revised');
  await question.getByRole('button', { name: 'Cancel', exact: true }).click();
});
