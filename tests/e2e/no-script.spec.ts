/**
 * Without the app (JavaScript off, or the script file does not load) both pages still show a small
 * static block with the way to order; with the app the block never appears. Production build.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { WHATSAPP_HREF } from './helpers';

const PAGES = [
  ['home', './', copy.hero.h1],
  ['404', './no/such/page', copy.notFound.title],
] as const;

const blockScripts = (page: Page) => page.route('**/*.js', (route) => route.abort());

async function expectStaticBlock(page: Page, name: 'home' | '404', heading: string) {
  const block = page.locator('.static-page');
  await expect(block).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  const cta = block.getByRole('link', { name: `${copy.hero.cta}${copy.whatsapp.newWindow}` });
  await expect(cta).toHaveAttribute('href', WHATSAPP_HREF);
  await expect(cta).toBeInViewport({ ratio: 1 });
  if (name === 'home') {
    for (const text of [copy.hero.lead, copy.hero.facts, copy.closing.phone])
      await expect(block.getByText(text)).toBeVisible();
  } else {
    const home = block.getByRole('link', { name: copy.notFound.home });
    await expect(home).toHaveAttribute('href', new URL(test.info().project.use.baseURL!).pathname);
  }
}

async function expectFits(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const size = page.viewportSize()!;
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}px`).toBe(0);
    for (const link of await page.locator('.static-page a').all())
      expect((await link.boundingBox())!.height, `${width}px`).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize(size);
}

for (const [name, path, heading] of PAGES) {
  test.describe(`${name} with JavaScript off`, () => {
    test.use({ javaScriptEnabled: false });

    test('shows the static block', async ({ page }) => {
      await page.goto(path);
      await expectStaticBlock(page, name, heading);
      await expectFits(page);
    });
  });

  test(`${name} with the script blocked shows the static block, with no axe violations`, async ({
    page,
  }) => {
    await blockScripts(page);
    await page.goto(path);
    await expectStaticBlock(page, name, heading);
    await expect(page.locator('.static-page')).toHaveCount(1);
    await expectFits(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`)).toEqual([]);
  });

  test(`${name} with the app never has the static block`, async ({ page }) => {
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector('.static-page')) document.title = 'static block shown';
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(path);
    await expect(page.locator('h1')).toHaveText(heading);
    await page.waitForLoadState('load');
    await expect(page.locator('.static-page')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page).not.toHaveTitle('static block shown');
  });
}

test('works in the GitHub Pages build, under its subfolder', async ({ browser }) => {
  const base = '/hamegulgalot-shel-amit/';
  const origin = 'https://example.test';
  const out = mkdtempSync(join(tmpdir(), 'megulgalot-static-'));
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  try {
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'],
      { env: { ...process.env, NODE_ENV: 'production', VITE_BASE: base, VITE_SITE_URL: `${origin}${base}` } },
    );
    for (const javaScriptEnabled of [false, true]) {
      for (const file of ['index.html', '404.html']) {
        const context = await browser.newContext({ javaScriptEnabled });
        const page = await context.newPage();
        await page.route(`${origin}/**`, (route) => {
          const path = new URL(route.request().url()).pathname.replace(base, '') || 'index.html';
          const onDisk = join(out, path);
          // With JavaScript on, the script itself is what fails.
          if (extname(path) === '.js' || !existsSync(onDisk)) return route.abort();
          return route.fulfill({ body: readFileSync(onDisk), contentType: types[extname(path)] });
        });
        await page.goto(`${origin}${base}${file}`);
        await expect(page.locator('.static-page a[href^="https://wa.me/"]')).toBeVisible();
        if (file === '404.html')
          await expect(page.getByRole('link', { name: copy.notFound.home })).toHaveAttribute('href', base);
        await context.close();
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
