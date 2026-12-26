/**
 * Story sections (WS2) on the production build: the process scroll moment, the coffee picture, anchors,
 * errors, overflow, axe and layout shift.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { expectScrolledTo } from './helpers';

const WIDTHS = [
  [1440, 900],
  [1024, 768],
  [900, 800],
  [768, 1024],
  [390, 844],
  [320, 640],
] as const;

async function open(page: Page) {
  await page.goto('./');
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** Scrolls so that the held part of the process section is `progress` of the way through. */
async function scrollProcess(page: Page, progress: number) {
  await page.evaluate((p) => {
    const el = document.getElementById('process')!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.round(top + p * (el.offsetHeight - window.innerHeight)));
  }, progress);
}

/** Scrolls the whole page in half screens so lazy media and reveals run. */
async function walk(page: Page) {
  const height = page.viewportSize()!.height;
  for (let y = 0; y < (await page.evaluate(() => document.body.scrollHeight)); y += height / 2) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(120);
  }
}

const video = (page: Page) => page.locator('#process video');

test('makes each step the active one as the page scrolls through the section', async ({ page }) => {
  await open(page);
  const section = page.locator('#process');
  for (const [progress, step] of [
    [0.05, 1],
    [0.5, 2],
    [0.95, 3],
    [0.5, 2],
  ] as const) {
    await scrollProcess(page, progress);
    await expect(section).toHaveAttribute('data-step', String(step));
    const active = section.locator('li[data-active="true"]');
    await expect(active).toHaveCount(1);
    await expect(active.locator('h3')).toHaveText(copy.process.steps[step - 1]!.title);
    await expect(active).toHaveCSS('opacity', '1');
    // The held stage is on screen and nothing of the step text is under the header or the action bar.
    const box = (await active.boundingBox())!;
    const bar = await page.locator('.actionbar').boundingBox();
    const header = (await page.locator('header').first().boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(box.y + box.height).toBeLessThanOrEqual(bar ? bar.y : page.viewportSize()!.height);
    await expect(section.locator('.process__media')).toBeInViewport({ ratio: 0.99 });
  }
});

test('plays a muted inline video only on step 2, once', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await expect(video(page)).toHaveAttribute('playsinline', '');
  await expect(video(page)).toHaveAttribute('poster', /process-poster\.jpg$/);
  expect(await video(page).evaluate((v: HTMLVideoElement) => v.muted && !v.loop && !v.autoplay)).toBe(
    true,
  );
  await scrollProcess(page, 0.5);
  // The clip runs 5.3 s in real time; a loaded machine needs room (D25).
  await video(page).evaluate(
    (v: HTMLVideoElement) =>
      v.ended || new Promise((done) => v.addEventListener('ended', done, { once: true })),
    undefined,
    { timeout: 30_000 },
  );
  expect(await video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
});

for (const size of [null, [1024, 768], [768, 1024]] as const) {
const where = size ? ` at ${size.join('x')}` : '';
test(`under reduced motion shows the sliced log and all steps, and plays nothing${where}`, async ({ page }) => {
  if (size) await page.setViewportSize({ width: size[0], height: size[1] });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(video(page)).toHaveCount(0);
  const poster = page.locator('#process .process__media');
  await expect(poster).toHaveAttribute('aria-label', copy.alts.processSlice);
  await expect(poster.locator('img')).toHaveCount(1);
  await expect(poster.locator('img')).toHaveCSS('opacity', '1');
  await expect(poster.locator('.process__slice')).toHaveCSS('opacity', '1');
  await poster.scrollIntoViewIfNeeded();
  await expect(poster).toBeVisible();
  for (const step of copy.process.steps) {
    const item = page.locator('#process li', { hasText: step.title });
    await expect(item).toBeVisible();
    await expect(item).toHaveCSS('opacity', '1');
  }
  const height = await page.locator('#process').evaluate((el) => (el as HTMLElement).offsetHeight);
  expect(height).toBeLessThan(page.viewportSize()!.height * 2);
});
}

for (const id of ['process', 'coffee'] as const) {
  const label = copy.nav.links.find((l) => l.target === id)!.label;
  test(`keyboard activation of the nav link lands on #${id}`, async ({ page }) => {
    await open(page);
    await page.locator('header nav').getByRole('link', { name: label }).focus();
    await page.keyboard.press('Enter');
    await expectScrolledTo(page, id);
    await expect(page.locator(`#${id}`)).toBeFocused();
    await expect(page.locator(`#${id} h2`)).toBeInViewport({ ratio: 1 });
  });

  test(`@gl-heavy a pointer click on the nav link lands on #${id}`, async ({ page }) => {
    await open(page);
    await page.locator('header nav').getByRole('link', { name: label }).click();
    await expectScrolledTo(page, id);
    await expect(page.locator(`#${id} h2`)).toHaveCSS('opacity', '1');
  });
}

test('shows the coffee picture, whole in one screen', async ({ page }) => {
  await open(page);
  await page.locator('#coffee').evaluate((el) => el.scrollIntoView());
  const img = page.getByRole('img', { name: copy.alts.coffee });
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText(copy.coffee.text)).toBeInViewport();
  if (page.viewportSize()!.width > 900) await expect(img).toBeInViewport({ ratio: 0.9 });
});

test('logs no console error and drops no request while the whole page scrolls', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => {
    // Chromium cancels a media range request when the video seeks or pauses; nothing is lost, and the
    // playback test proves the video arrives. Every other failure still counts.
    if (r.resourceType() === 'media' && r.failure()?.errorText === 'net::ERR_ABORTED') return;
    problems.push(`${r.url()} ${r.failure()?.errorText}`);
  });
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await open(page);
  await walk(page);
  await page.waitForTimeout(2500);
  expect(problems).toEqual([]);
});

test('has no horizontal overflow at the six widths', async ({ page }) => {
  await open(page);
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    for (const id of ['process', 'coffee']) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView());
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(over, `${id} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test('keeps cumulative layout shift under 0.05', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
        if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await open(page);
  await walk(page);
  expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`passes axe on the story sections (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await open(page);
    await walk(page);
    for (const id of ['process', 'coffee']) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView());
      // Let the develop, reveal and step transitions settle before contrast is read.
      await page.waitForTimeout(2200);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' ')}`)).toEqual(
        [],
      );
    }
  });
}
