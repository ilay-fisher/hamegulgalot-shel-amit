/** The 404 page (R9): GitHub Pages serves 404.html for an unknown path; preview does the same. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { WHATSAPP_HREF } from './helpers';

async function open(page: Page, path = './no/such/page') {
  const response = await page.goto(path);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return response!;
}

test('answers an unknown path with the copy, a way home and the WhatsApp action', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const response = await open(page);
  expect(response.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText(copy.notFound.title);
  await expect(page).toHaveTitle(copy.notFound.title);
  const home = page.locator('main').getByRole('link', { name: copy.notFound.home });
  await expect(home).toHaveAttribute('href', new URL(baseURL!).pathname);
  const cta = page.locator('main a[href^="https://wa.me/"]');
  await expect(cta).toHaveAttribute('href', WHATSAPP_HREF);
  await expect(cta).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
  await home.click();
  await expect(page.locator('h1')).toHaveText(copy.hero.h1);
});

test('has the same header and footer, with section links leading to the home page', async ({
  page,
  baseURL,
}) => {
  await open(page);
  await expect(page.getByText(copy.footer.line)).toBeVisible();
  const hrefs = await page
    .locator('header nav a')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  const base = new URL(baseURL!).pathname;
  expect(hrefs).toEqual(copy.nav.links.map((l) => `${base}#${l.target}`));
  await page.locator('header nav a').nth(1).click();
  await expect(page).toHaveURL(/#trust$/);
  await expect(page.locator('#trust h2')).toBeInViewport();
});

test('fits 320px, keeps 44px targets and has no axe violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}px`).toBe(0);
    for (const link of await page.locator('main a').all()) {
      expect((await link.boundingBox())!.height, `${width}px`).toBeGreaterThanOrEqual(44);
    }
  }
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`)).toEqual([]);
});
