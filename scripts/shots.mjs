// Evidence screenshots of the built site: full page and first screen at six widths.
// Run `npm run build` first, then: E2E_PORT=4170 node scripts/shots.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const port = process.env.E2E_PORT ?? '4173';
const out = process.argv[2] ?? 'docs/evidence/ws0';
mkdirSync(out, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', port, '--strictPort'], { stdio: 'pipe' });
try {
  const url = `http://localhost:${port}${process.env.VITE_BASE || '/'}`;
  for (let i = 0; i < 50; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch();
  for (const [width, height] of [[1440, 900], [1024, 768], [900, 800], [768, 1024], [390, 844], [320, 640]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(url);
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    await page.screenshot({ path: `${out}/first-${width}.png` });
    if (width === 1440 || width === 390) {
      await page.keyboard.press('Tab');
      await page.screenshot({ path: `${out}/focus-skip-${width}.png` });
      await page.evaluate(() => document.activeElement?.blur());
    }
    // Walk the page so lazy pictures load and headings reveal, then return to the top.
    for (let y = 0; y < (await page.evaluate(() => document.body.scrollHeight)); y += height / 2) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(1000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/full-${width}.png`, fullPage: true });
    await page.close();
  }
  await browser.close();
  process.stdout.write(`shots: written to ${out}\n`);
} finally {
  server.kill();
}
