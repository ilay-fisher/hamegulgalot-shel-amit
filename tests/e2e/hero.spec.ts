/** Hero fallback, layout and bundle checks (R5, R6, D18, D19) on the production build. No WebGL needed. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { copy } from '../../src/content/copy';
import { expectScrolledTo } from './helpers';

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
  const img = visual.getByRole('img', { name: copy.alts.rolls });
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

test('keeps the title clear of the header line at 320x640', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await noWebGL(page);
  await open(page);
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const header = (await page.locator('header').first().boundingBox())!;
  // The tall Hebrew lamed rises above the line box, so the box needs more than a hairline of room.
  expect((await page.locator('h1').boundingBox())!.y - (header.y + header.height)).toBeGreaterThanOrEqual(10);
});

// A phone on its side: the hero holds everything it shows, so nothing paints over the next section.
for (const [width, height] of [[844, 390], [740, 360], [932, 430], [667, 375]] as const) {
  for (const mode of ['3D', 'still', 'reduced motion'] as const) {
    const tag = mode === '3D' ? '@gl-heavy ' : '';
    test(`${tag}keeps the visual, words and button inside the hero at ${width}x${height}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      if (mode === 'still') await noWebGL(page);
      if (mode === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page);
      const visual = page.locator('[data-hero-visual]');
      await expect(visual).toHaveAttribute('data-hero-visual', mode === '3D' ? 'scene' : 'still', { timeout: 30_000 });
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const found = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const bar = document.querySelector('.actionbar')!;
        const ceiling = box('header').bottom;
        const floor = getComputedStyle(bar).display === 'none' ? window.innerHeight : bar.getBoundingClientRect().top;
        const parts = ['h1', '.hero__lead', '.hero__factline', '.hero__text .btn', '.hero__text .link', '[data-hero-visual]'];
        const v = box('[data-hero-visual]');
        return {
          outside: parts.filter((s) => box(s).top < ceiling - 1 || box(s).bottom > floor + 1),
          // Words and picture side by side, never on top of each other.
          covered: parts.slice(0, -1).filter((s) => {
            const r = box(s);
            return Math.min(r.right, v.right) - Math.max(r.left, v.left) > 1 && Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) > 1;
          }),
          size: Math.min(v.width, v.height),
          // The still, its crumbs and its shadow are all inside the box they are drawn in.
          cut: [...document.querySelectorAll('[data-hero-visual] :is(img, canvas, button)')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.top < v.top - 1 || r.bottom > v.bottom + 1 || r.left < v.left - 1 || r.right > v.right + 1;
          }).length,
        };
      });
      expect(found.outside).toEqual([]);
      expect(found.covered).toEqual([]);
      expect(found.cut).toBe(0);
      expect(found.size).toBeGreaterThanOrEqual(150);

      await page.locator('header nav a[href="#process"]').click();
      await expectScrolledTo(page, 'process');
      const past = await page.evaluate(() => {
        const header = document.querySelector('header')!.getBoundingClientRect().bottom;
        return Math.max(
          ...['.hero__frame', '[data-hero-visual]', '.hero__text .btn-row'].map((s) => document.querySelector(s)!.getBoundingClientRect().bottom - header),
        );
      });
      expect(past, 'hero content below the header over the process section').toBeLessThanOrEqual(1);
    });
  }
}

// The button and the text link never crowd each other: 16px apart in a row, or stacked as on a phone.
for (const width of [480, 560, 599, 600, 640, 767]) {
  test(`keeps the hero button and link apart at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await noWebGL(page);
    await open(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const button = (await page.locator('.hero__text .btn').boundingBox())!;
    const link = (await page.locator('.hero__text .link').boundingBox())!;
    const sameRow = link.y < button.y + button.height && button.y < link.y + link.height;
    // Right to left: the link is on the button's left, or under it.
    if (sameRow) expect(button.x - (link.x + link.width)).toBeGreaterThanOrEqual(16);
    else expect(link.y - (button.y + button.height)).toBeGreaterThanOrEqual(8);
  });
}

// D23: either all three facts share one line with two separators, or they stack with none.
for (const width of [320, 340, 360, 390, 600, 1440]) {
  test(`shows the facts on one line or stacked, never with a stray separator, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await noWebGL(page);
    await open(page);
    const lines = await page.locator('.hero__facts-line').evaluate((list) => {
      const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
      const rows: { top: number; chars: { c: string; x: number }[] }[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        for (let i = 0; i < n.textContent!.length; i++) {
          const c = n.textContent![i]!;
          const range = document.createRange();
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getBoundingClientRect();
          if (c === ' ' || r.width === 0) continue;
          let row = rows.find((o) => Math.abs(o.top - r.top) < 6);
          if (!row) rows.push((row = { top: r.top, chars: [] }));
          row.chars.push({ c, x: r.right });
        }
      }
      // Right to left: a line starts at its largest x.
      return rows.map((row) => row.chars.sort((a, b) => b.x - a.x).map((o) => o.c).join(''));
    });
    for (const line of lines) {
      expect(line.startsWith('·') || line.endsWith('·'), line).toBe(false);
    }
    const dots = lines.join('').split('·').length - 1;
    expect([lines.length, dots]).toEqual(lines.length === 1 ? [1, 2] : [3, 0]);
    await expect(page.getByRole('list').filter({ has: page.locator('li', { hasText: copy.hero.facts.split(' · ')[0] }) }).first().getByRole('listitem')).toHaveCount(3);
  });
}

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

test('shows the still, with a warning and no unhandled error, when making the scene throws', async ({ page }) => {
  // The contact shadow needs a 2d canvas: this makes scene creation itself throw.
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attrs?: unknown) {
      if (type === '2d') throw new Error('forced');
      return (real as (t: string, a?: unknown) => unknown).call(this, type, attrs);
    } as typeof real;
  });
  const errors = watchErrors(page);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await open(page);
  await expectStill(page);
  expect(logs.join('\n')).toContain('start-failed');
  expect(errors).toEqual([]);
});

/** three.js stays in its own lazy chunk and the entry stays small (D31), in one built folder. */
function checkEntry(dist: string, base: string) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const entry = [...html.matchAll(/assets\/([\w-]+\.js)/g)].map((m) => m[1]!);
  const all = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'));
  const hasThree = (f: string) => readFileSync(join(dist, 'assets', f), 'utf8').includes('THREE.WebGLRenderer');
  expect(entry.length).toBeGreaterThan(0);
  expect(entry.filter(hasThree)).toEqual([]);
  expect(all.filter(hasThree)).toHaveLength(1);
  const size = entry.reduce((n, f) => n + gzipSync(readFileSync(join(dist, 'assets', f))).length, 0);
  process.stdout.write(`entry bundle, base ${base}: ${size} bytes gzip\n`);
  // 124.7 kB gzip before the scene; the entry may grow by a few kB only.
  expect(size, `entry bundle, base ${base}`).toBeLessThan(132_000);
}

test('keeps three.js out of the entry bundle, in a lazy chunk', () => {
  checkEntry(join(process.cwd(), 'dist'), '/');
});

test('keeps the entry bundle within its limit in the GitHub Pages build', () => {
  const base = '/hamegulgalot-shel-amit/';
  const out = mkdtempSync(join(tmpdir(), 'megulgalot-pages-'));
  try {
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'],
      { env: { ...process.env, NODE_ENV: 'production', VITE_BASE: base, VITE_SITE_URL: `https://example.test${base}` } },
    );
    checkEntry(out, base);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// D34: the still is a group of rolls; no screen shape may crop it.
for (const [width, height] of [[320, 640], [390, 844], [430, 932], [768, 1024], [844, 390], [900, 600], [1280, 600], [1440, 900], [1920, 960]] as const) {
  test(`draws the whole still, uncropped and inside the visual, at ${width}x${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await expectStill(page);
    const r = await page.locator('[data-hero-visual] img').evaluate((img: HTMLImageElement) => {
      const box = img.getBoundingClientRect();
      const visual = img.closest('[data-hero-visual]')!.getBoundingClientRect();
      return {
        ratio: box.width / box.height - img.naturalWidth / img.naturalHeight,
        outside: Math.max(visual.left - box.left, box.right - visual.right, visual.top - box.top, box.bottom - visual.bottom),
        height: box.height,
      };
    });
    expect(Math.abs(r.ratio), 'the picture keeps its own shape').toBeLessThan(0.02);
    expect(r.outside).toBeLessThanOrEqual(1);
    expect(r.height).toBeGreaterThan(100);
  });
}

for (const [width, height] of [[900, 600], [1280, 600], [1280, 720], [1440, 900]] as const) {
  test(`puts the still's outer edge on the gutter at ${width}x${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await expectStill(page);
    const offset = await page
      .locator('[data-hero-visual] img')
      .evaluate((img) => img.getBoundingClientRect().left - img.closest('.hero__frame')!.getBoundingClientRect().left);
    expect(Math.abs(offset)).toBeLessThanOrEqual(1);
  });
}

test('gives the still what a small phone can spare, with the button visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await expectStill(page);
  const img = (await page.locator('[data-hero-visual] img').boundingBox())!;
  const button = (await page.locator('.hero .btn').boundingBox())!;
  expect(img.height).toBeGreaterThanOrEqual(200);
  expect(button.y + button.height).toBeLessThanOrEqual(img.y);
  // Above the action bar, which covers the foot of the first screen.
  expect(img.y + img.height).toBeLessThanOrEqual(640 - 64);
});
