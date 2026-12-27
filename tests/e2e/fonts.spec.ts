/** The display font (DECISIONS D35): Suez One really draws the display text, at its one weight. */
import { expect, test, type Page } from '@playwright/test';

/** Every woff2 byte a first visit downloaded on `main` when Frank Ruhl Libre was the display font. */
const MAIN_FONT_BYTES = 92_488;
/** The largest shift `main` showed with its fonts held back was 0.0054, on the 404 page. */
const MAX_SHIFT = 0.008;

const PAGES = [
  ['home', './'],
  ['404', './404.html'],
] as const;

const SIZES = [
  [320, 640],
  [360, 640],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1024, 600],
  [1024, 768],
  [1199, 700],
  [1200, 700],
  [1280, 600],
  [1280, 720],
  [1280, 800],
  [1440, 900],
  [1920, 960],
] as const;

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** Marks each element that holds text of its own in the display face; returns their weights. */
const markDisplayText = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('body *')]
      .filter(
        (el) =>
          [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()) &&
          el.getClientRects().length &&
          getComputedStyle(el).fontFamily.startsWith('"Suez One"'),
      )
      .map((el, i) => {
        el.dataset.display = String(i);
        return {
          tag: el.tagName,
          className: el.className,
          text: el.textContent!.trim(),
          weight: getComputedStyle(el).fontWeight,
        };
      }),
  );

test('home: the phone number is set in Assistant, bold, with lining tabular digits', async ({
  page,
}) => {
  await open(page, './');
  const phone = page.locator('.closing__phone');
  await expect(phone).toHaveCSS('font-family', /^"Assistant Variable"/);
  await expect(phone).toHaveCSS('font-weight', '700');
  await expect(phone).toHaveCSS('font-variant-numeric', 'lining-nums tabular-nums');
});

for (const [name, path] of PAGES) {
  test(`${name}: all display text is drawn by Suez One at weight 400`, async ({ page }) => {
    await open(page, path);
    const display = await markDisplayText(page);
    expect(display.map((d) => d.tag)).toContain('H1');
    expect(display.filter((d) => d.weight !== '400')).toEqual([]);
    // Suez One's figures are old-style (a low, round zero), so it sets no digits.
    expect(display.filter((d) => /\d/.test(d.text))).toEqual([]);
    // Every heading and both copies of the name use the display face.
    const missed = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('h1,h2,h3,.nav__logo,#trust li')]
        .filter((el) => el.getClientRects().length)
        .filter((el) => !getComputedStyle(el).fontFamily.startsWith('"Suez One"'))
        .map((el) => el.textContent),
    );
    expect(missed).toEqual([]);

    // What the browser actually drew, glyph by glyph: no character fell back to another face.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: '[data-display]',
    });
    expect(nodeIds.length).toBe(display.length);
    for (const [i, nodeId] of nodeIds.entries()) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      expect(
        fonts.map((f) => `${f.familyName} ${f.isCustomFont ? 'web' : 'local'}`),
        display[i]!.text,
      ).toEqual(['Suez One web']);
    }
  });

  test(`${name}: downloads only the Hebrew and Latin subsets, no more bytes than before`, async ({
    page,
  }) => {
    const fonts = new Map<string, Promise<number>>();
    page.on('response', (r) => {
      if (/\.woff2?$/.test(r.url()))
        fonts.set(
          r.url().split('/').pop()!,
          r.body().then((b) => b.length),
        );
    });
    await open(page, path);
    await page.waitForLoadState('networkidle');
    const names = [...fonts.keys()];
    const suez = names.filter((n) => n.startsWith('suez-one')).sort();
    expect(suez).toHaveLength(2);
    expect(suez[0]).toMatch(/^suez-one-hebrew-/);
    expect(suez[1]).toMatch(/^suez-one-latin-400-/);
    expect(names.filter((n) => n.startsWith('frank'))).toEqual([]);
    const total = (await Promise.all(fonts.values())).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(MAIN_FONT_BYTES);
  });

  test(`${name}: the late font swap does not shift the layout`, async ({ page }) => {
    await page.route(/\.woff2?$/, async (route) => {
      await new Promise((done) => setTimeout(done, 1200));
      await route.continue();
    });
    await page.addInitScript(() => {
      const w = window as Window & { __shift?: number };
      w.__shift = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[])
          if (!e.hadRecentInput) w.__shift! += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page, path);
    await page.waitForTimeout(2500);
    const shift = await page.evaluate(() => (window as Window & { __shift?: number }).__shift!);
    expect(shift).toBeLessThanOrEqual(MAX_SHIFT);
  });

  test(`${name}: no display text overflows or scrolls sideways`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'the sizes are set here');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, path);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const faults = await page.evaluate(() => {
        const list = [
          ...document.querySelectorAll<HTMLElement>(
            'h1,h2,h3,.nav__logo,#trust li,.closing__phone',
          ),
        ]
          .filter((el) => el.getClientRects().length)
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1;
          })
          .map((el) => el.textContent!);
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth)
          list.push('the page scrolls sideways');
        return list;
      });
      expect(faults, `${width}x${height}`).toEqual([]);
    }
  });
}

test('home: Trust words end level with or above the picture beside them', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the sizes are set here');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './');
  for (const [width, height] of SIZES.filter(([w]) => w >= 1024)) {
    await page.setViewportSize({ width, height });
    const below = await page.evaluate(() => {
      const bottom = (s: string) => document.querySelector(s)!.getBoundingClientRect().bottom;
      return bottom('#trust .trust__words') - bottom('#trust .trust__picture img');
    });
    expect(below, `${width}x${height}`).toBeLessThanOrEqual(1);
  }
});

test('home: no heading or promise leaves one word alone on its last line', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'the sizes are set here');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './');
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const alone = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('h1,h2,h3,#trust li,#boxes .boxes__head p')]
        .filter((el) => {
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const rows: number[] = [];
          let top = -Infinity;
          for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
            for (const word of n.data.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(n, word.index);
              range.setEnd(n, word.index + word[0].length);
              const box = range.getClientRects()[0];
              if (!box) continue;
              if (Math.abs(box.top - top) > 8) {
                rows.push(0);
                top = box.top;
              }
              rows[rows.length - 1]! += 1;
            }
          return rows.length > 1 && rows.at(-1) === 1;
        })
        .map((el) => el.textContent),
    );
    expect(alone, `${width}x${height}`).toEqual([]);
  }
});
