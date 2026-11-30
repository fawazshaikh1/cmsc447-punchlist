import { expect } from '@playwright/test';

/** What the server asks of every change (backend/access.go). */
const APP = { 'X-Punchlist-Request': '1' };

export const DRAWING = 'sample-drawing-set.pdf';

/** A sheet of the sample set, as the server names it. */
export const sheetIdOf = (projectId, pageIndex = 0, drawing = DRAWING) => `p${projectId}:${drawing}#${pageIndex}`;

/**
 * Signs up a new admin, starts a project and opens the sample drawing in it —
 * which, for an admin, also saves it to the project's library.
 *
 * Signing up through the API rather than the form keeps each test about its
 * own feature; the form has its own coverage.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ projectId: number, accountId: string }>}
 */
export async function startProject(page, name = 'E2E project') {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const signedUp = await page.request.post('/api/auth/register', {
    headers: APP,
    data: { email, password: 'scaffold ledger rebar conduit', displayName: 'Avery Tester', company: 'Test GC', title: 'Project manager' },
  });
  expect(signedUp.ok(), await signedUp.text()).toBeTruthy();
  const account = await signedUp.json();

  const created = await page.request.post('/api/projects', { headers: APP, data: { name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const project = await created.json();

  // Straight into the project, as a returning user would land.
  await page.addInitScript(
    ([accountId, projectId]) => localStorage.setItem('punchlist.lastProject', JSON.stringify({ [accountId]: projectId })),
    [account.id, project.id],
  );
  await page.goto('/');
  await page.locator('header input[type=file]').setInputFiles(`public/${DRAWING}`);
  await expect(page.locator('.sheet-frame svg[viewBox]').first()).toBeVisible();
  return { projectId: project.id, accountId: account.id };
}

/**
 * Places a pin with a description at `position` on the open sheet, and waits
 * for it to be saved and selected.
 */
export async function placePin(page, description, position = { x: 120, y: 120 }) {
  await page.getByRole('radio', { name: 'Pin', exact: true }).click();
  await page.locator('.sheet-frame svg[viewBox]').first().click({ position });
  await page.getByLabel('Description', { exact: true }).fill(description);
  await page.getByRole('button', { name: 'Add pin', exact: true }).click();
  await expect(details(page)).toHaveValue(description);
}

/**
 * Selects the pin at `position` once it is on the sheet. The sheet takes the
 * tap and finds the markup under it, so the tap goes to the spot — but only
 * after the pin's marker ("Punch item 1: …") is drawn: on a slow machine a tap
 * straight after a load or a move landed on an empty spot.
 */
export async function selectPin(page, description, position) {
  await expect(page.getByRole('button', { name: new RegExp(`^Punch item \\d+: ${description}`) })).toBeVisible();
  await page.locator('.sheet-frame svg[viewBox]').first().click({ position });
  await expect(details(page)).toHaveValue(description);
}

/** The selected item's description in the side panel. */
export const details = (page) => page.getByRole('complementary').getByRole('textbox', { name: 'Description', exact: true });

/** The project's markups on a sheet, as the server has them. */
export async function serverMarkups(page, sheetId) {
  const response = await page.request.get(`/api/sheets/${encodeURIComponent(sheetId)}/annotations`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

/** Opens a drawing from the project's library, as after a reload. */
export async function openFromLibrary(page, name = DRAWING) {
  await page.getByRole('region', { name: /^Drawings in / }).getByText(name, { exact: true }).dblclick();
  await expect(page.locator('.sheet-frame svg[viewBox]').first()).toBeVisible();
}

/** A real 8×6 PNG — enough for the photo pipeline to decode, resize and store. */
export const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGM44aKNFTEMpAQANHU6Ue0yGhgAAAAASUVORK5CYII=',
  'base64',
);
