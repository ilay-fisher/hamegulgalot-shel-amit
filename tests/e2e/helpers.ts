/** Shared e2e helpers; `scrollSettled` and `expectScrolledTo` are ported from the portfolio's e2e/helpers.ts. */
import { expect, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';

/** The exact URL every CTA must carry (R4), written out independently of the component. */
export const WHATSAPP_HREF = `https://wa.me/972556644586?text=${encodeURIComponent(copy.whatsapp.message)}`;

const STILL_FRAMES = 6;

/** Resolves with the scroll position once it has not moved for several frames. */
export async function scrollSettled(page: Page): Promise<number> {
  let last = Number.NaN;
  let framesAtMove = 0;
  let stillSince = 0;
  await expect
    .poll(
      async () => {
        const { y, frames } = await page.evaluate(() => {
          const w = window as unknown as { __frames?: number };
          if (w.__frames === undefined) {
            w.__frames = 0;
            const tick = () => {
              w.__frames = (w.__frames ?? 0) + 1;
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }
          return { y: Math.round(window.scrollY), frames: w.__frames };
        });
        if (Number.isNaN(last) || Math.abs(y - last) >= 1) {
          last = y;
          stillSince = Date.now();
          framesAtMove = frames;
        }
        return Date.now() - stillSince >= 450 && frames - framesAtMove >= STILL_FRAMES;
      },
      { message: 'scrolling stops', timeout: 30_000, intervals: [150] },
    )
    .toBe(true);
  return last;
}

/** Waits for the page to stop, then asserts the section top is at the viewport top (or the page end). */
export async function expectScrolledTo(page: Page, id: string, tolerance = 6): Promise<void> {
  await scrollSettled(page);
  const miss = await page.evaluate((sid) => {
    const off = document.getElementById(sid)!.getBoundingClientRect().top;
    const atEnd = window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2;
    return atEnd && off > 0 ? 0 : off;
  }, id);
  expect(Math.abs(miss), `#${id} at the top`).toBeLessThan(tolerance);
}
