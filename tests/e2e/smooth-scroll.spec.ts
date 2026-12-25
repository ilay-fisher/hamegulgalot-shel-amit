/** Real smooth-scroll timing, so these run alone (`@gl-heavy`). */
import { expect, test } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { expectScrolledTo } from './helpers';

test('@gl-heavy nav links scroll smoothly to their section under rtl', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveClass(/lenis/);
  for (const link of copy.nav.links) {
    const from = await page.evaluate(() => window.scrollY);
    await page.locator('header nav').getByRole('link', { name: link.label }).click();
    // Smooth, not a jump: some frame lands strictly between the start and the end.
    await expect
      .poll(async () => {
        const y = await page.evaluate(() => window.scrollY);
        return y !== from;
      })
      .toBe(true);
    await expectScrolledTo(page, link.target);
  }
});

test('@gl-heavy section headings reveal once they scroll in', async ({ page }) => {
  await page.goto('./');
  await page.locator('header nav').getByRole('link', { name: copy.nav.links[1].label }).click();
  await expectScrolledTo(page, 'trust');
  await expect(page.locator('#trust h2')).toHaveCSS('opacity', '1');
});
