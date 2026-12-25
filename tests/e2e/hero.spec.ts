/** Hero fallback, layout and bundle checks (R5, R6, D18, D19) on the production build. No WebGL needed. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { copy } from '../../src/content/copy';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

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

/** Makes every WebGL context request fail, as on a machine without it. */
const noWebGL = (page: Page) =>
  page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attrs?: unknown) {
      return type.startsWith('webgl') ? null : (real as (t: string, a?: unknown) => unknown).call(this, type, attrs);
    } as typeof real;
  });

async function expectStill(page: Page) {
  const visual = page.locator('[data-hero-visual]');
  await expect(visual).toHaveAttribute('data-hero-visual', 'still');
  const img = visual.getByRole('img', { name: copy.alts.singleBox });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('section.hero canvas')).toHaveCount(0);
  await expect(page.locator('section.hero button')).toHaveCount(0);
}

test('shows the still, no canvas and no button under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = watchErrors(page);
  const scripts: string[] = [];
  page.on('request', (r) => r.url().endsWith('.js') && scripts.push(r.url()));
  await open(page);
  await expectStill(page);
  expect(scripts.filter((u) => u.includes('rollScene')), 'the 3D chunk is not even fetched').toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(errors).toEqual([]);
});

test('shows the still with no console error when WebGL is unavailable, and logs why', async ({ page }) => {
  await noWebGL(page);
  const errors = watchErrors(page);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await open(page, '?log=info');
  await expectStill(page);
  expect(logs.join('\n')).toContain('no-webgl2');
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1023, 800], [900, 800], [768, 1024], [600, 900]] as const) {
  test(`shows h1, lead, fact line and the whole visual on the first screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await noWebGL(page);
    await open(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const floor = await page.evaluate(() => {
      const bar = document.querySelector('.actionbar')!;
      return getComputedStyle(bar).display === 'none' ? window.innerHeight : bar.getBoundingClientRect().top;
    });
    for (const sel of ['h1', '.hero__lead', '.hero__facts-line', '[data-hero-visual]']) {
      const box = (await page.locator(sel).boundingBox())!;
      expect(box.y, sel).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, sel).toBeLessThanOrEqual(floor);
    }
    expect((await page.locator('[data-hero-visual]').boundingBox())!.height).toBeGreaterThanOrEqual(220);
  });
}

for (const [width, height] of [[600, 900], [768, 1024], [900, 800], [1023, 800]] as const) {
  test(`centres the still in its box at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await noWebGL(page);
    await open(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const box = (await page.locator('[data-hero-visual]').boundingBox())!;
    const img = (await page.locator('[data-hero-visual] img').boundingBox())!;
    expect(Math.abs(img.x + img.width / 2 - (box.x + box.width / 2))).toBeLessThanOrEqual(2);
  });
}

for (const [width, height] of [[320, 640], [375, 667]] as const) {
  test(`fits the whole visual above the action bar at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await noWebGL(page);
    await open(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const floor = (await page.locator('.actionbar').boundingBox())!.y;
    const box = (await page.locator('[data-hero-visual]').boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(140);
    expect(box.y + box.height).toBeLessThanOrEqual(floor);
    // And the tighter rows never push the headline under the fixed header.
    const header = (await page.locator('header').first().boundingBox())!;
    expect((await page.locator('h1').boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
  });
}

test('never leaves a separator at the end of a fact line at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await noWebGL(page);
  await open(page);
  const dangling = await page.locator('.hero__facts-line').evaluate((p) => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const chars: { c: string; top: number }[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      for (let i = 0; i < n.textContent!.length; i++) {
        const c = n.textContent![i]!;
        if (c === ' ') continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        chars.push({ c, top: r.getBoundingClientRect().top });
      }
    }
    return chars.filter((ch, i) => ch.c === '·' && Math.abs(chars[i + 1]!.top - ch.top) > 4).length;
  });
  expect(dangling).toBe(0);
});

test('has no horizontal overflow from 1440 down to 320', async ({ page }) => {
  await open(page);
  for (const width of [1440, 1024, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
        message: `${width}px`,
      })
      .toBeLessThanOrEqual(0);
  }
});

test('keeps three.js out of the entry bundle, in a lazy chunk', () => {
  const dist = join(process.cwd(), 'dist');
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const entry = [...html.matchAll(/assets\/([\w-]+\.js)/g)].map((m) => m[1]!);
  const all = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'));
  const hasThree = (f: string) => readFileSync(join(dist, 'assets', f), 'utf8').includes('THREE.WebGLRenderer');
  expect(entry.length).toBeGreaterThan(0);
  expect(entry.filter(hasThree)).toEqual([]);
  expect(all.filter(hasThree)).toHaveLength(1);
  // 124.7 kB gzip before the scene; the entry may grow by a few kB only.
  const size = entry.reduce((n, f) => n + gzipSync(readFileSync(join(dist, 'assets', f))).length, 0);
  expect(size).toBeLessThan(130_000);
});
