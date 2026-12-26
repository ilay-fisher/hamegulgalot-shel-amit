/* eslint-disable */
// TEMPORARY (D30): mobile Lighthouse and roll timing for main and this head, alternating, one job.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const RUNS = 7;
const sites = { main: ['base', 4174], head: ['head', 4175], headWithoutD30: ['nod30', 4176] };
const servers = Object.values(sites).map(([dir, port]) =>
  spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], {
    cwd: dir,
    stdio: 'inherit',
  }),
);
const out = (line) => {
  process.stdout.write(`${line}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `    ${line}\n`);
};
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
await new Promise((r) => setTimeout(r, 4000));

const rows = { main: [], head: [], headWithoutD30: [] };
for (let i = 1; i <= RUNS; i++) {
  for (const [name, [, port]] of Object.entries(sites)) {
    execFileSync(
      'npx',
      ['--yes', 'lighthouse@13.8.0', `http://localhost:${port}/`, '--only-categories=performance',
        '--output=json', '--output-path=lh.json', '--chrome-flags=--headless=new', '--quiet'],
      { stdio: 'inherit' },
    );
    const r = JSON.parse(readFileSync('lh.json', 'utf8'));
    const v = (k) => r.audits[k].numericValue;
    const row = {
      score: Math.round(r.categories.performance.score * 100),
      FCP: Math.round(v('first-contentful-paint')),
      LCP: Math.round(v('largest-contentful-paint')),
      CLS: Number(v('cumulative-layout-shift').toFixed(3)),
      TBT: Math.round(v('total-blocking-time')),
    };
    rows[name].push(row);
    out(`lighthouse ${name} run${i} ${JSON.stringify(row)}`);
  }
}
for (const [name, list] of Object.entries(rows))
  out(`MEDIAN ${name} ${['score', 'FCP', 'LCP', 'CLS', 'TBT'].map((k) => `${k} ${median(list.map((r) => r[k]))}`).join(' ')}`);

const { chromium } = createRequire(`${process.cwd()}/head/package.json`)('@playwright/test');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// A phone viewport, unthrottled and then on a slow-4G link with a 4x slower processor.
for (const throttled of [false, true]) {
  const times = { main: [], head: [], headWithoutD30: [] };
  for (let i = 1; i <= RUNS; i++) {
    for (const [name, [, port]] of Object.entries(sites)) {
      const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
      const page = await context.newPage();
      if (throttled) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750,
        });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      await page.addInitScript(() => {
        const tick = () => {
          if (document.querySelector('[data-hero-visual="scene"]')) window.__roll = performance.now();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.goto(`http://localhost:${port}/`);
      await page.waitForFunction(() => window.__roll > 0, null, { timeout: 60_000 });
      times[name].push(Math.round(await page.evaluate(() => window.__roll)));
      await context.close();
    }
  }
  for (const [name, list] of Object.entries(times))
    out(`ROLL ${throttled ? 'throttled' : 'unthrottled'} ${name} median ${median(list)} ms, runs ${list.join(' ')}`);
}
await browser.close();
servers.forEach((s) => s.kill());
