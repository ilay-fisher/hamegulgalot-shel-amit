/** Keyboard, RTL and landmark checks from the first verification round, on the production build. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';

async function open(page: Page) {
  await page.goto('./');
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

test('shows the focused skip link as a compact opaque pill', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  const link = page.locator('.skip-link');
  await expect(link).toBeFocused();
  const box = (await link.boundingBox())!;
  expect(box.width).toBeGreaterThan(60);
  expect(box.width).toBeLessThan(260);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeLessThanOrEqual(60);
  await expect(link).toHaveCSS('background-color', 'rgb(41, 37, 30)');
  await expect(link).toHaveCSS('color', 'rgb(244, 239, 229)');
});

for (const motion of ['no-preference', 'reduce'] as const) {
  for (const from of ['nav link', 'hero link'] as const) {
    test(`continues tabbing inside the target after Enter on the ${from} (${motion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await open(page);
      const scope = page.locator(from === 'nav link' ? 'header nav' : 'section.hero');
      await scope.getByRole('link', { name: copy.nav.links[0].label, exact: true }).focus();
      await page.keyboard.press('Enter');
      const target = page.locator('section#process');
      await expect(target).toBeFocused();
      await expect(target).toHaveCSS('outline-style', 'none');
      await page.keyboard.press('Tab');
      const after = await page.evaluate(() => {
        const section = document.getElementById('process')!;
        const active = document.activeElement!;
        return !!(section.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      expect(after).toBe(true);
    });
  }
}

test('keeps the hero link arrow out of its name and underline', async ({ page }) => {
  await open(page);
  const link = page.locator('section.hero a.link');
  await expect(link).toHaveAccessibleName(copy.hero.secondary);
  await expect(link).toHaveCSS('text-decoration-line', 'none');
  expect(await link.evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
  await expect(link.locator('.link__text')).toHaveCSS('text-decoration-line', 'underline');
  const arrow = link.locator('[aria-hidden="true"]');
  await expect(arrow).toBeVisible();
  await expect(arrow).toHaveCSS('text-decoration-line', 'none');
});

test('draws the nav underline from the inline start (right)', async ({ page }) => {
  await open(page);
  const link = page.locator('header nav a').first();
  const origin = () =>
    link.evaluate((el) => {
      // Both values are in the underline's own box: 0 is its left edge, 1 its right edge.
      const line = getComputedStyle(el, '::before');
      return parseFloat(line.transformOrigin) / parseFloat(line.width);
    });
  expect(await origin(), 'leaves towards the end').toBeLessThan(0.1);
  await link.focus();
  await page.keyboard.press('Shift');
  await expect(link).toBeFocused();
  await expect.poll(origin, { message: 'draws from the start' }).toBeGreaterThan(0.95);
});

test('keeps header focus order equal to the visual order', async ({ page }) => {
  await open(page);
  const order = await page.evaluate(() => {
    const links = [
      ...document.querySelectorAll<HTMLElement>('header a:not(.skip-link)'),
    ].filter((a) => a.offsetParent !== null);
    const boxes = links.map((a) => ({ text: a.textContent, box: a.getBoundingClientRect() }));
    const visual = [...boxes].sort((a, b) => {
      const sameRow = Math.abs(a.box.top + a.box.height / 2 - (b.box.top + b.box.height / 2)) < 20;
      return sameRow ? b.box.right - a.box.right : a.box.top - b.box.top;
    });
    return { dom: boxes.map((b) => b.text), visual: visual.map((b) => b.text) };
  });
  expect(order.dom).toEqual(order.visual);
});

test('keeps all content inside landmarks', async ({ page }) => {
  await open(page);
  const { violations } = await new AxeBuilder({ page }).withRules(['region']).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join()))).toEqual([]);
});
