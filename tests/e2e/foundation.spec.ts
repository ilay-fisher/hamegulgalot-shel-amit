/** Foundation acceptance checks on the production build, run at 1440x900 and 390x844. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { WHATSAPP_HREF } from './helpers';

/** Collects console errors and page errors from before the first navigation. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page, query = '') {
  await page.goto(`./${query}`);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

test('is a Hebrew rtl page with the site name as h1 and title', async ({ page }) => {
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('h1')).toHaveText(copy.hero.h1);
  await expect(page).toHaveTitle(copy.meta.title);
});

test('shows the hero CTA with the exact href inside the first screen', async ({ page }) => {
  await open(page);
  const cta = page.locator('section.hero a[href^="https://wa.me/"]');
  await expect(cta).toHaveAttribute('href', WHATSAPP_HREF);
  await expect(cta).toBeInViewport({ ratio: 1 });
  const box = (await cta.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const link of await page.locator('a[href^="https://wa.me/"]').all()) {
    await expect(link).toHaveAttribute('href', WHATSAPP_HREF);
  }
  await expect(page.getByText(copy.hero.facts)).toBeInViewport({ ratio: 1 });
});

test('loads the hero photo and only self-hosted fonts', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(new URL(baseURL!).origin) && !r.url().startsWith('data:'))
      foreign.push(r.url());
  });
  await open(page);
  const img = page.getByRole('img', { name: copy.alts.hero });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
  );
  expect(loaded.join()).toContain('Frank Ruhl Libre');
  expect(loaded.join()).toContain('Assistant');
  expect(foreign).toEqual([]);
});

test('keeps the action bar fixed and visible on phones, the nav CTA on desktop', async ({
  page,
}, info) => {
  await open(page);
  const bar = page.locator('.actionbar');
  const navCta = page.locator('header a[href^="https://wa.me/"]');
  if (info.project.name === 'mobile') {
    await expect(navCta).toBeHidden();
    for (const y of [0, 1200, 100000]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await expect(bar.getByRole('link')).toBeInViewport({ ratio: 1 });
    }
    expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    // The bar never covers the last words of the page.
    const footer = (await page.getByText(copy.footer.line).boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
  } else {
    await expect(bar).toBeHidden();
    await expect(navCta).toBeInViewport({ ratio: 1 });
  }
});

test('has no horizontal overflow from 1440 down to 320', async ({ page }) => {
  await open(page);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}px`).toBeLessThanOrEqual(0);
    const wide = await page.evaluate(
      (w) =>
        [...document.querySelectorAll('h1,h2,h3,p,a,li,dd,.hero__facts-line')]
          .filter((el) => el.getClientRects().length && !el.closest('.skip-link'))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < -1 || r.right > w + 1;
          })
          .map((el) => el.textContent),
      width,
    );
    expect(wide, `${width}px`).toEqual([]);
  }
});

test('targets every link at 44px or more', async ({ page }) => {
  await open(page);
  for (const link of await page.locator('a:visible:not(.skip-link)').all()) {
    const box = (await link.boundingBox())!;
    expect(box.height, await link.innerText()).toBeGreaterThanOrEqual(44);
  }
});

test('reaches the skip link first and it moves focus to main', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await expect(page.locator('.skip-link')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#top')).toBeFocused();
  // Keyboard users see where focus landed.
  await expect(page.locator('main#top')).not.toHaveCSS('outline-style', 'none');
});

test('logs cta_click with its placement', async ({ page, context }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await context.route('https://wa.me/**', (r) => r.fulfill({ body: '' }));
  await open(page, '?log=info');
  await page.locator('section.hero a[href^="https://wa.me/"]').click();
  await expect.poll(() => logs.join('\n')).toContain('cta_click {placement: hero}');
});

test('has no console errors and no serious or critical axe violation', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // Every entrance animation has finished before axe measures contrast.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([]);
  expect(errors).toEqual([]);
});

test('leaves nothing hidden and moves nothing under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = watchErrors(page);
  await open(page);
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  const faults = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main *')]
      .filter((el) => {
        const s = getComputedStyle(el);
        return s.opacity !== '1' || s.transform !== 'none' || s.animationName !== 'none';
      })
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(faults).toEqual([]);
  expect(await page.evaluate(() => !!document.querySelector('.lenis'))).toBe(false);
  expect(errors).toEqual([]);
});
