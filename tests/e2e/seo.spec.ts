/** R9 (SEO and head) on the served production build. */
import { expect, test } from '@playwright/test';
import { copy } from '../../src/content/copy';

test('serves the head, the icons, the social image and robots.txt under the base', async ({
  page,
  request,
}) => {
  await page.goto('./');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', copy.meta.description);
  for (const selector of [
    'link[rel="icon"][type="image/svg+xml"]',
    'link[rel="icon"][type="image/png"]',
    'link[rel="apple-touch-icon"]',
    'meta[property="og:image"]',
  ]) {
    const el = page.locator(selector);
    const url = (await el.getAttribute('href')) ?? (await el.getAttribute('content'))!;
    const response = await request.get(new URL(url, page.url()).href);
    expect(response.status(), selector).toBe(200);
    expect(response.headers()['content-type'], selector).toContain('image');
  }
  const robots = await request.get('./robots.txt');
  expect(await robots.text()).toContain('User-agent: *');
  const json = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(json!).name).toBe(copy.nav.brand);
  if (!process.env.VITE_SITE_URL) {
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  }
});
