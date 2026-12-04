import { test, expect } from '@playwright/test';

import { placePin, startProject } from './helpers.js';

// An iPad in landscape, held as on site: a touch screen, no mouse.
test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true });

/**
 * Every control on screen that a finger could aim at and is smaller than
 * 44 by 44 CSS pixels (SRS 8.3.1).
 *
 * A checkbox, radio or file input inside a label is measured by its label,
 * which is what takes the tap. A pin on the drawing is measured by what it
 * answers to: a tap 21 px from its centre, up, down, left and right, must
 * still reach it.
 */
function smallTargets(page) {
  return page.evaluate(() => {
    const controls = 'button, [role=button], [role=tab], [role=radio], [role=menuitem], [role=menuitemradio], [role=checkbox], a[href], input:not([type=hidden]), select, textarea';
    const onScreen = (r) => r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    const small = [];
    for (const element of document.querySelectorAll(controls)) {
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const name = (element.getAttribute('aria-label') || element.textContent || element.getAttribute('placeholder') || element.tagName).trim().slice(0, 50);

      if (element.closest('svg')) {
        // Drawn on the sheet: probe where a fingertip would land.
        const disc = element.querySelector('circle');
        if (!disc) continue;
        const r = disc.getBoundingClientRect();
        if (!onScreen(r)) continue;
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        // Under the side panel or another control: not something a finger can reach.
        if (document.elementFromPoint(x, y)?.closest('[role=button]') !== element) continue;
        const reached = [[21, 0], [-21, 0], [0, 21], [0, -21]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest('[role=button]') === element);
        if (!reached) small.push(`${name} (drawn ${Math.round(r.width)} px across)`);
        continue;
      }

      const label = element.closest('label');
      const r = label && ['checkbox', 'radio', 'file'].includes(element.type) ? label.getBoundingClientRect() : element.getBoundingClientRect();
      if (!onScreen(r)) continue;
      if (Math.min(r.width, r.height) < 43.5) small.push(`${name} (${Math.round(r.width)}x${Math.round(r.height)})`);
    }
    return small;
  });
}

const noSidewaysScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('on a touch screen every control is at least 44 px, and so is what a pin answers to', async ({ page }) => {
  await startProject(page);
  await placePin(page, 'E2E: outlet cover missing', { x: 140, y: 140 });
  await placePin(page, 'E2E: paint touch-up at door', { x: 260, y: 200 });

  // The sheet opens fitted to the screen — about a third of full size here —
  // which is where its pins are smallest.
  expect(await smallTargets(page), 'the sheet').toEqual([]);
  expect(await noSidewaysScroll(page)).toBe(true);

  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Tasks' })).toBeVisible();
  expect(await smallTargets(page), 'the Tasks tab').toEqual([]);
  expect(await noSidewaysScroll(page)).toBe(true);

  await page.getByRole('tab', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Punch list report' })).toBeVisible();
  expect(await smallTargets(page), 'the Reports page').toEqual([]);

  await page.getByRole('tab', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'E2E project' })).toBeVisible();
  expect(await smallTargets(page), 'Home').toEqual([]);
  expect(await noSidewaysScroll(page)).toBe(true);
});
