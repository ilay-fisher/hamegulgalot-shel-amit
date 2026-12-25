/**
 * E2E against the production build (`vite preview`), ported from the portfolio's config. Two viewport
 * projects run the ordinary specs; `gl-heavy` holds everything tagged `@gl-heavy` (real WebGL work or
 * real smooth-scroll timing) and is run alone, with one worker, by scripts/e2e.mjs.
 */
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const base = process.env.VITE_BASE || '/';
const HEAVY = /@gl-heavy/;
/** Software WebGL2 so headless runs can draw the WS1 scene. */
const launchOptions = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions };
const phone = {
  ...devices['Desktop Chrome'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  launchOptions,
};

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  reporter: [['list']],
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: `http://localhost:${port}${base}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', grepInvert: HEAVY, use: desktop },
    { name: 'mobile', grepInvert: HEAVY, use: phone },
    { name: 'gl-heavy', grep: HEAVY, fullyParallel: false, timeout: 90_000, use: desktop },
  ],
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}${base}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
