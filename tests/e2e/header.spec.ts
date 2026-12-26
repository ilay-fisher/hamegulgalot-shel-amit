/** One header breakpoint at 900px; focus order equals what is seen (DECISIONS D17, R4). */
import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [1440, 1024, 901, 900, 820, 768, 390, 320];

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto('./');
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

for (const width of WIDTHS) {
  test(`tabs through the header in reading order at ${width}px`, async ({ page }) => {
    await open(page, width);
    await page.keyboard.press('Tab'); // the skip link
    const seen: { name: string; top: number; right: number }[] = [];
    for (;;) {
      await page.keyboard.press('Tab');
      const item = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        if (!el.closest('header')) return null;
        const r = el.getBoundingClientRect();
        return { name: el.textContent ?? '', top: r.top + r.height / 2, right: r.right };
      });
      if (!item) break;
      seen.push(item);
    }
    // Right to left within a row, rows top to bottom.
    const visual = [...seen].sort((a, b) =>
      Math.abs(a.top - b.top) < 20 ? b.right - a.right : a.top - b.top,
    );
    expect(seen.map((s) => s.name)).toEqual(visual.map((s) => s.name));
    expect(seen).toHaveLength(width > 900 ? 5 : 4);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
  });
}

test('swaps the nav CTA for the action bar at 900px', async ({ page }) => {
  await open(page, 901);
  await expect(page.locator('.actionbar')).toBeHidden();
  await expect(page.locator('header a[href^="https://wa.me/"]')).toBeVisible();
  await open(page, 900);
  await expect(page.locator('.actionbar')).toBeVisible();
  await expect(page.locator('header a[href^="https://wa.me/"]')).toBeHidden();
});

for (const width of [1440, 1024]) {
  test(`puts the first nav link's text on the content edge at ${width}px`, async ({ page }) => {
    await open(page, width);
    const edges = await page.evaluate(() => {
      const text = document.createRange();
      text.selectNodeContents(document.querySelector('header nav a')!);
      return {
        nav: text.getBoundingClientRect().right,
        content: document.querySelector('h1')!.getBoundingClientRect().right,
      };
    });
    expect(Math.abs(edges.nav - edges.content)).toBeLessThan(1.5);
  });
}

/** The links' boxes and the header's content edge, right to left. */
async function linkBoxes(page: Page) {
  return page.evaluate(() => ({
    links: [...document.querySelectorAll('header nav a')].map((a) => {
      const r = a.getBoundingClientRect();
      return { left: r.left, right: r.right, top: Math.round(r.top) };
    }),
    edge: document.querySelector('header .nav__logo--narrow')!.getBoundingClientRect().right,
  }));
}

for (const width of [600, 768, 900]) {
  test(`groups the three links from the start edge at ${width}px`, async ({ page }) => {
    await open(page, width);
    const { links, edge } = await linkBoxes(page);
    expect(new Set(links.map((l) => l.top)).size, 'one row').toBe(1);
    const gaps = [links[0]!.left - links[1]!.right, links[1]!.left - links[2]!.right];
    expect(Math.abs(gaps[0]! - gaps[1]!)).toBeLessThan(1);
    expect(gaps[0]).toBeGreaterThanOrEqual(16);
    expect(gaps[0]).toBeLessThanOrEqual(48);
    expect(Math.abs(links[0]!.right - edge)).toBeLessThan(1.5);
  });
}

test('keeps the three links on one row inside a 320px screen', async ({ page }) => {
  await open(page, 320);
  const { links } = await linkBoxes(page);
  expect(new Set(links.map((l) => l.top)).size).toBe(1);
  expect(Math.min(...links.map((l) => l.left))).toBeGreaterThanOrEqual(0);
});
