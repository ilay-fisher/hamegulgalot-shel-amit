/** Anchor navigation by keyboard and pointer (R6, DECISIONS D17). Real scroll timing, so `@gl-heavy`. */
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { scrollSettled } from './helpers';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

async function open(page: Page) {
  await page.goto('./');
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Opens the page on Playwright's clock and then stops it, so the glide advances only when the test
 * says so. With real time a late key press on a busy machine found the glide already finished.
 */
async function openFrozen(page: Page) {
  await page.clock.install();
  await open(page);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
}

/** The glide toward `#coffee` has started, is well short of it, and goes no further. */
async function expectStoppedMidGlide(page: Page) {
  // A wheel turn scrolls a few pixels of its own; let that finish before reading the position.
  await page.clock.runFor(300);
  const stopped = await page.evaluate(() => window.scrollY);
  expect(stopped, 'the glide had started').toBeGreaterThan(0);
  await page.clock.runFor(2000);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - stopped)).toBeLessThan(8);
  expect(await sectionTop(page, 'coffee'), 'well short of the target').toBeGreaterThan(200);
}

const navLink = (page: Page, i: number) =>
  page.locator('header nav').getByRole('link', { name: copy.nav.links[i]!.label });

/** The focused element is the first control at or after `#id`, and nothing covers it. */
async function focusState(page: Page, id: string) {
  return page.evaluate((sid) => {
    const section = document.getElementById(sid)!;
    const first = [...document.querySelectorAll<HTMLElement>('a[href], button')].find(
      (el) =>
        el.getClientRects().length > 0 &&
        (section.contains(el) ||
          !!(section.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),
    );
    const active = document.activeElement as HTMLElement;
    const r = active.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      isFirst: active === first,
      inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
      uncovered: !!top && active.contains(top),
    };
  }, id);
}

const sectionTop = (page: Page, id: string) =>
  page.evaluate((sid) => document.getElementById(sid)!.getBoundingClientRect().top, id);

for (const viewport of SIZES) {
  for (const motion of ['no-preference', 'reduce'] as const) {
    test.describe(`${viewport.width} ${motion}`, () => {
      test.use({ viewport });
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: motion });
        await open(page);
      });

      for (const delay of [0, 50, 300, 1000]) {
        test(`@gl-heavy keyboard jump, then Tab after ${delay} ms`, async ({ page }) => {
          await navLink(page, 0).focus();
          await page.keyboard.press('Enter');
          // A jump, not a glide: the section is already at the top (under the header).
          expect(Math.abs(await sectionTop(page, 'process'))).toBeLessThan(120);
          await page.waitForTimeout(delay);
          await page.keyboard.press('Tab');
          await scrollSettled(page);
          expect(await focusState(page, 'process')).toEqual({
            isFirst: true,
            inViewport: true,
            uncovered: true,
          });
        });
      }

      test('@gl-heavy pointer click, then a key press mid-scroll stops it there', async ({
        page,
      }) => {
        test.skip(motion === 'reduce', 'there is no smooth scroll to stop');
        await openFrozen(page);
        await navLink(page, 2).click();
        await page.clock.runFor(150);
        await page.keyboard.press('Shift');
        await expectStoppedMidGlide(page);
      });

      test('@gl-heavy pointer click, then Tab keeps the focused control on screen', async ({
        page,
      }) => {
        await navLink(page, 2).click();
        await page.waitForTimeout(150);
        await page.keyboard.press('Tab');
        await scrollSettled(page);
        const state = await focusState(page, 'coffee');
        expect(state).toEqual({ isFirst: true, inViewport: true, uncovered: true });
      });
    });
  }
}

test('@gl-heavy a wheel turn during a pointer scroll ends it', async ({ page }) => {
  await openFrozen(page);
  await navLink(page, 2).click();
  await page.clock.runFor(150);
  await page.mouse.wheel(0, 4);
  await expectStoppedMidGlide(page);
});
