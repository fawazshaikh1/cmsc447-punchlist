import { test, expect } from '@playwright/test';

import { placePin, serverMarkups, sheetIdOf, startProject } from './helpers.js';

// SCRUM-59, 85–87: work goes on with no connection, and reaches the server after.
test('a pin added with no connection waits on the device, then reaches the server', async ({ page, context }) => {
  const { projectId } = await startProject(page);
  await placePin(page, 'E2E: placed with signal', { x: 100, y: 100 });

  await context.setOffline(true);
  const description = 'E2E: placed in the stairwell, no signal';
  await placePin(page, description, { x: 220, y: 220 });
  const status = page.getByRole('button', { name: /^Offline/ });
  await expect(status).toHaveAttribute('aria-label', /1 change is kept on this device/);

  await context.setOffline(false);
  await expect
    .poll(async () => (await serverMarkups(page, sheetIdOf(projectId))).map((m) => m.payload?.label), { timeout: 30_000 })
    .toContain(description);
});
