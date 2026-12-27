/** The real WebGL roll on the production build (R5, D19): tagged `@gl-heavy`, so it runs alone. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { copy } from '../../src/content/copy';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const visual = (page: Page) => page.locator('[data-hero-visual]');
const attr = async (page: Page, name: string) => Number(await visual(page).getAttribute(name));

async function open(page: Page) {
  await page.goto('./');
  await page.locator('h1').waitFor();
  await expect(visual(page)).toHaveAttribute('data-hero-visual', 'scene', { timeout: 30_000 });
  await expect.poll(() => attr(page, 'data-frame'), { timeout: 30_000 }).toBeGreaterThan(3);
}

test('@gl-heavy draws the roll: dark dough and pale cream on a clear canvas', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await expect(page.locator('section.hero canvas')).toHaveAttribute('aria-hidden', 'true');
  await expect(visual(page).locator('img')).toHaveCount(0);
  await page.waitForTimeout(2500);
  const png = await visual(page).locator('canvas').screenshot();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let dark = 0;
  let cream = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    if (r < 90 && g < 70) dark++;
    // Pale ivory: warmer than the page ground (#f4efe5, red minus blue 15).
    if (r > 180 && g > 140 && r - b > 24 && r - b < 110) cream++;
  }
  const total = info.width * info.height;
  expect(dark / total).toBeGreaterThan(0.04);
  expect(cream / total).toBeGreaterThan(0.04);
  expect(await attr(page, 'data-crumbs')).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('@gl-heavy turns with scroll progress', async ({ page }) => {
  await open(page);
  const top = await attr(page, 'data-roll-scroll');
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 500);
  await expect.poll(() => attr(page, 'data-roll-scroll')).toBeGreaterThan(top + 0.2);
});

// The turn's range ends when half the visual has left the screen. A quarter of the way in it has
// turned 20 degrees (0.35 rad) or more: beyond the idle sway's 14 degrees either side, so it reads
// as an answer to the scroll.
for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`@gl-heavy has visibly turned early in the scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const range = await visual(page).evaluate((v) => v.getBoundingClientRect().top + window.scrollY + v.clientHeight / 2);
    await page.evaluate((y) => window.scrollTo(0, y), range * 0.25);
    await expect.poll(() => attr(page, 'data-roll-scroll')).toBeGreaterThanOrEqual(0.35);
    await page.evaluate((y) => window.scrollTo(0, y), range);
    await expect.poll(() => attr(page, 'data-roll-scroll')).toBeGreaterThanOrEqual(1.2);
  });
}

/** Whether the pause button paints anything or catches the pointer where it would stand (D39). */
const buttonState = (page: Page) =>
  page.locator('section.hero button').evaluate((b) => {
    const box = b.getBoundingClientRect();
    const frame = b.parentElement!.getBoundingClientRect();
    // The whole corner it takes under keyboard focus, with room to spare.
    const hits = [8, 30, 56].flatMap((dx) =>
      [8, 30, 56].map((dy) => document.elementFromPoint(frame.left + dx, frame.top + dy)),
    );
    return {
      width: box.width,
      height: box.height,
      opacity: getComputedStyle(b).opacity,
      caught: hits.some((el) => el === b || b.contains(el)),
    };
  });

const HIDDEN = { width: 1, height: 1, opacity: '0', caught: false };

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`@gl-heavy never shows the pause button to mouse or touch visitors at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    expect(await buttonState(page)).toEqual(HIDDEN);
    const box = (await visual(page).boundingBox())!;
    const before = await attr(page, 'data-roll-idle');
    for (const [x, y] of [[0.05, 0.08], [0.5, 0.5], [0.95, 0.08]] as const) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    }
    await page.locator('h1').click();
    expect(await buttonState(page)).toEqual(HIDDEN);
    await expect.poll(() => attr(page, 'data-roll-idle'), { message: 'no click pauses it' }).not.toBe(before);
    await expect(page.getByRole('button', { name: copy.hero.motionPause })).toHaveCount(1);
  });
}

test('@gl-heavy shows the pause button only while it has keyboard focus', async ({ page }) => {
  await open(page);
  await page.locator('section.hero a.link').focus();
  await page.keyboard.press('Tab');
  const shown = await buttonState(page);
  expect(shown).toMatchObject({ opacity: '1', caught: true });
  expect(Math.min(shown.width, shown.height)).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Tab');
  expect(await buttonState(page)).toEqual(HIDDEN);
});

for (const name of ['roll-face', 'roll-crust']) {
  test(`@gl-heavy shows the still when ${name} does not load`, async ({ page }) => {
    await page.route(`**/media/${name}.webp`, (route) => route.abort());
    const warnings: string[] = [];
    page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    await page.goto('./');
    await expect(visual(page)).toHaveAttribute('data-hero-visual', 'still', { timeout: 30_000 });
    await expect(visual(page).getByRole('img', { name: copy.alts.rolls })).toBeVisible();
    await expect(page.locator('section.hero canvas')).toHaveCount(0);
    await expect(page.locator('section.hero button')).toHaveCount(0);
    expect(warnings.join('\n')).toContain(name);
  });
}

test('@gl-heavy shows the whole focus ring of the pause button', async ({ page }) => {
  await open(page);
  const pause = page.getByRole('button', { name: copy.hero.motionPause });
  await page.locator('section.hero a.link').focus();
  await page.keyboard.press('Tab');
  await expect(pause).toBeFocused();
  const gap = await pause.evaluate((b) => {
    const style = getComputedStyle(b);
    const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const own = b.getBoundingClientRect();
    const clip = b.parentElement!.getBoundingClientRect();
    return Math.min(own.left - clip.left, clip.right - own.right, own.top - clip.top, clip.bottom - own.bottom) - reach;
  });
  expect(gap).toBeGreaterThanOrEqual(0);
});

test('@gl-heavy the pause button stops the idle motion from the keyboard and stays paused', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const pause = page.getByRole('button', { name: copy.hero.motionPause });
  const first = await attr(page, 'data-roll-idle');
  await expect.poll(() => attr(page, 'data-roll-idle'), { message: 'it moves' }).not.toBe(first);

  // Reached by Tab, so the focus ring is the keyboard one.
  await page.locator('section.hero a.link').focus();
  await page.keyboard.press('Tab');
  await expect(pause).toBeFocused();
  await expect(pause).not.toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Enter');
  const play = page.getByRole('button', { name: copy.hero.motionPlay });
  await expect(play).toBeFocused();
  await expect.poll(async () => {
    const a = await attr(page, 'data-roll-idle');
    await page.waitForTimeout(300);
    return (await attr(page, 'data-roll-idle')) - a;
  }).toBe(0);

  // Scroll-linked rotation stays.
  const held = await attr(page, 'data-roll-idle');
  await page.evaluate(() => window.scrollTo(0, 5000));
  await expect(visual(page)).toHaveAttribute('data-loop', 'stopped');
  const frame = await attr(page, 'data-frame');
  await page.waitForTimeout(500);
  expect(await attr(page, 'data-frame'), 'nothing drawn off screen').toBe(frame);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(play).toBeVisible();
  await page.waitForTimeout(500);
  expect(await attr(page, 'data-roll-idle')).toBe(held);

  await play.press(' ');
  await expect(pause).toBeVisible();
  await expect.poll(() => attr(page, 'data-roll-idle')).not.toBe(held);
  expect(errors).toEqual([]);
});

test('@gl-heavy falls back to the still when the context is lost, with no console error', async ({ page }) => {
  const errors = watchErrors(page);
  const warnings: string[] = [];
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  await open(page);
  const before = warnings.length;
  await visual(page).locator('canvas').evaluate((c: HTMLCanvasElement) =>
    c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
  );
  await expect(visual(page)).toHaveAttribute('data-hero-visual', 'still');
  await expect(visual(page).getByRole('img', { name: copy.alts.rolls })).toBeVisible();
  await expect(page.locator('section.hero canvas')).toHaveCount(0);
  await expect(page.locator('section.hero button')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  // Only the app's own reports of the loss: nothing from three.js or the browser about it.
  expect(warnings.slice(before).filter((w) => !/\[megulgalot:(rollscene|hero)\]/.test(w))).toEqual([]);
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`@gl-heavy passes axe with the scene at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([]);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
}

test('@gl-heavy logs no console warning while the scene runs normally', async ({ page }) => {
  const noise: string[] = [];
  page.on('console', (m) => (m.type() === 'warning' || m.type() === 'error') && noise.push(m.text()));
  await open(page);
  await page.waitForTimeout(1500);
  expect(noise).toEqual([]);
});

test('@gl-heavy shows the still, with no button and no flood, when the shaders do not compile', async ({ page }) => {
  await page.addInitScript(() => {
    const real = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (shader) {
      real.call(this, shader, 'not glsl');
    };
  });
  const errors = watchErrors(page);
  const warnings: string[] = [];
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  await page.goto('./');
  await expect(visual(page)).toHaveAttribute('data-hero-visual', 'still', { timeout: 30_000 });
  await expect(visual(page).getByRole('img', { name: copy.alts.rolls })).toBeVisible();
  await expect(page.locator('section.hero canvas')).toHaveCount(0);
  await expect(page.locator('section.hero button')).toHaveCount(0);
  await page.waitForTimeout(1000);
  expect(warnings.join('\n')).toContain('showing the still: shader-failed');
  expect(warnings.length).toBeLessThanOrEqual(5);
  expect(errors).toEqual([]);
});
