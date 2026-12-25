/** Verification round 1 (PR #4): each defect's behaviour on the production build. */
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';

async function open(page: Page, path = './') {
  await page.goto(path);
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

test.describe('D22: one picture per step', () => {
  test('shows the still, the clip and the sliced log, forwards and backwards', async ({ page }) => {
    await open(page);
    const media = page.locator('#process .process__media');
    const clip = page.locator('#process video');
    const slice = page.locator('#process .process__slice');
    await clip.evaluate((v: HTMLVideoElement) => {
      v.dataset.plays = '0';
      v.addEventListener('play', () => (v.dataset.plays = String(Number(v.dataset.plays) + 1)));
    });
    const at = async (progress: number, step: 1 | 2 | 3) => {
      await scrollProcess(page, progress);
      await expect(page.locator('#process')).toHaveAttribute('data-step', String(step));
      const alt = [copy.alts.processStill, copy.alts.process, copy.alts.processSlice][step - 1]!;
      await expect(media).toHaveAttribute('aria-label', alt);
      await expect(clip).toHaveCSS('opacity', step === 1 ? '0' : '1');
      await expect(slice).toHaveCSS('opacity', step === 3 ? '1' : '0');
    };
    const state = () =>
      clip.evaluate((v: HTMLVideoElement) => ({ t: v.currentTime, ended: v.ended, p: v.dataset.plays }));

    await at(0.05, 1);
    await page.waitForTimeout(2200);
    expect(await state()).toEqual({ t: 0, ended: false, p: '0' });
    await at(0.5, 2);
    await expect.poll(async () => (await state()).ended, { timeout: 12_000 }).toBe(true);
    await at(0.95, 3);
    await expect
      .poll(() => slice.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0);
    await at(0.5, 2);
    await expect.poll(async () => (await state()).p).toBe('2');
    await at(0.05, 1);
  });

  test('uses the first frame of the clip as the step 1 still', async ({ page }) => {
    await open(page);
    await scrollProcess(page, 0.05);
    const clip = page.locator('#process video');
    await expect(page.locator('#process .process__still')).toHaveAttribute(
      'src',
      /process-poster\.jpg$/,
    );
    // Draw both at a small size and compare: same frame, up to compression noise.
    const difference = await clip.evaluate(async (v: HTMLVideoElement) => {
      v.preload = 'auto';
      v.load();
      await new Promise((done) => v.addEventListener('loadeddata', done, { once: true }));
      const still = document.querySelector<HTMLImageElement>('#process .process__still')!;
      await still.decode();
      const read = (source: CanvasImageSource) => {
        const c = document.createElement('canvas');
        c.width = 48;
        c.height = 60;
        const g = c.getContext('2d')!;
        g.drawImage(source, 0, 0, 48, 60);
        return g.getImageData(0, 0, 48, 60).data;
      };
      const [a, b] = [read(v), read(still)];
      return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]!), 0) / a.length;
    });
    expect(difference).toBeLessThan(6);
  });
});
