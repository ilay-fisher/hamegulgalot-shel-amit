/** Verification round 1 (PR #4): each defect's behaviour on the production build. */
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { expectScrolledTo, scrollSettled } from './helpers';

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

/**
 * The `#process` heading rises into place once (Reveal) and its box moves with it, so a one-off
 * measurement waits for the end of that entrance. A slow machine can still be in it after a pause.
 */
async function expectHeadingEntered(page: Page) {
  const heading = page.locator('#process h2');
  await expect(heading).toHaveCSS('transform', /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  await expect(heading).toHaveCSS('opacity', '1');
}

test.describe('D22: one picture per step', () => {
  for (const size of [null, [1024, 768], [768, 1024]] as const) {
  const where = size ? ` at ${size.join('x')}` : '';
  test(`shows the still, the clip and the sliced log, forwards and backwards${where}`, async ({ page }) => {
    // The clip runs 5.3 s in real time; a loaded machine needs room (D25).
    test.setTimeout(90_000);
    if (size) await page.setViewportSize({ width: size[0], height: size[1] });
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
      const alt = [copy.alts.process, copy.alts.process, copy.alts.processSlice][step - 1]!;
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
    await clip.evaluate(
      (v: HTMLVideoElement) =>
        v.ended || new Promise((done) => v.addEventListener('ended', done, { once: true })),
      undefined,
      { timeout: 30_000 },
    );
    await at(0.95, 3);
    await expect
      .poll(() => slice.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0);
    await at(0.5, 2);
    await expect.poll(async () => (await state()).p).toBe('2');
    await at(0.05, 1);
  });
  }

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

const ANCHOR_SIZES = [
  [1440, 900],
  [1279, 600],
  [1024, 600],
  [844, 390],
  [768, 1024],
  [640, 400],
  [390, 844],
] as const;

/** The band of the screen the fixed header and the action bar leave free. */
const freeBand = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('header')!.getBoundingClientRect().bottom;
    const bar = document.querySelector('.actionbar')?.getBoundingClientRect();
    return { top: header, bottom: bar && bar.height ? bar.top : window.innerHeight };
  });

for (const id of ['coffee', 'process'] as const) {
 test.describe(`#${id} anchor lands with its heading on screen`, () => {
  const label = copy.nav.links.find((l) => l.target === id)!.label;
  for (const [width, height] of ANCHOR_SIZES) {
    for (const how of ['keyboard', 'pointer'] as const) {
      test(`${how} at ${width}x${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        const link = page.locator('header nav').getByRole('link', { name: label });
        if (how === 'keyboard') {
          await link.focus();
          await page.keyboard.press('Enter');
        } else await link.click();
        await expectScrolledTo(page, id);
        const band = await freeBand(page);
        await expect
          .poll(async () => {
            const h2 = (await page.locator(`#${id} h2`).boundingBox())!;
            return h2.y >= band.top - 1 && h2.y + h2.height <= band.bottom + 1 ? 'inside' : h2.y;
          })
          .toBe('inside');
      });
    }
  }
});
}

const PICTURE_SIZES = [...ANCHOR_SIZES, [1280, 650], [320, 640], [900, 800]] as const;

test('the coffee picture is never cropped and fits between header and action bar', async ({ page }) => {
  await open(page);
  for (const [width, height] of PICTURE_SIZES) {
    await page.setViewportSize({ width, height });
    const frame = page.locator('#coffee .coffee__frame');
    const band = await freeBand(page);
    await expect
      .poll(async () => {
        const box = (await frame.boundingBox())!;
        return {
          // the file is 4:5, so a 4:5 box shows all of it
          whole: Math.abs(box.width / box.height - 0.8) < 0.01,
          fits: box.height <= band.bottom - band.top + 1,
        };
      }, `${width}x${height}`)
      .toEqual({ whole: true, fits: true });
  }
});

test('leaves no empty band over a quarter of the stage in the text column', async ({ page }) => {
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [1280, 650],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const progress of [0.05, 0.5, 0.95]) {
      await scrollProcess(page, progress);
      await page.waitForTimeout(900);
      // The tallest stretch of the column (beside the picture) with nothing visible in it.
      const share = await page.evaluate(() => {
        const stage = document.querySelector('#process .process__stage')!.getBoundingClientRect();
        const shown = [...document.querySelectorAll('#process .process__words :is(.process__rules, h3, p)')]
          .filter((el) => {
            const li = el.closest('li');
            return !li || getComputedStyle(li).opacity !== '0';
          })
          .map((el) => el.getBoundingClientRect())
          .sort((a, b) => a.top - b.top);
        let edge = stage.top;
        let worst = 0;
        for (const box of shown) {
          worst = Math.max(worst, box.top - edge);
          edge = Math.max(edge, box.bottom);
        }
        return Math.max(worst, stage.bottom - edge) / stage.height;
      });
      expect(share, `${width}x${height} at ${progress}`).toBeLessThanOrEqual(0.25);
    }
  }
});

test('never crops the process picture to a strip: it is usable or the layout is still', async ({
  page,
}) => {
  await open(page);
  for (const [width, height, live] of [
    [639, 560, false],
    [600, 620, false],
    [768, 600, true], // landscape: two columns, so 560px is enough
    [390, 844, true],
    [320, 640, true],
    [1280, 650, true],
    [900, 560, true],
  ] as const) {
    await page.setViewportSize({ width, height });
    // The media query is applied a frame later; do not read the previous size's layout.
    await page.waitForTimeout(500);
    const size = `${width}x${height}`;
    const section = page.locator('#process');
    if (live) await expect(section, size).toHaveAttribute('data-step', /./);
    else await expect(section, size).not.toHaveAttribute('data-step');
    await scrollProcess(page, 0.05);
    const box = (await page.locator('#process .process__media').boundingBox())!;
    expect(box.height, size).toBeGreaterThanOrEqual(220);
    expect(box.width / box.height, size).toBeCloseTo(0.8, 1);
  }
});

test('with no video the still stays, steps 1 and 3 work and the app logs no error', async ({ page }) => {
  const appErrors: string[] = [];
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (!m.text().startsWith('[megulgalot')) return;
    if (m.type() === 'error') appErrors.push(m.text());
    if (m.type() === 'warning') warnings.push(m.text());
  });
  await page.route(/process\.(webm|mp4)$/, (route) => route.abort());
  await open(page);
  const media = page.locator('#process .process__media');
  await scrollProcess(page, 0.5);
  await expect(page.locator('#process video')).toHaveCount(0);
  await expect(media).toHaveAttribute('aria-label', copy.alts.process);
  await expect(page.locator('#process .process__still')).toBeVisible();
  await scrollProcess(page, 0.95);
  await expect(page.locator('#process .process__slice')).toHaveCSS('opacity', '1');
  await scrollProcess(page, 0.05);
  await expect(media).toHaveAttribute('aria-label', copy.alts.process);
  expect(appErrors).toEqual([]);
  expect(warnings.join()).toContain('video failed to load');
});

const LAYOUT_SIZES = [
  [1440, 900],
  [1280, 650],
  [1024, 768],
  [900, 800],
  [768, 1024],
  [390, 844],
  [320, 640],
  [844, 390],
] as const;

/** Names of the pairs among `selectors` whose boxes intersect. */
const intersections = (page: Page, selectors: string[]) =>
  page.evaluate((list) => {
    const boxes = list.map((s) => [s, document.querySelector(s)!.getBoundingClientRect()] as const);
    return boxes.flatMap(([a, x], i) =>
      boxes
        .slice(i + 1)
        .filter(
          ([, y]) =>
            Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 &&
            Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1,
        )
        .map(([b]) => `${a} x ${b}`),
    );
  }, selectors);

test('keeps heading, picture and words apart on the stage and in the coffee section', async ({
  page,
}) => {
  await open(page);
  for (const [width, height] of LAYOUT_SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    for (const progress of [0.05, 0.5, 0.95]) {
      await scrollProcess(page, progress);
      await expect
        .poll(
          () =>
            intersections(page, [
              '#process h2',
              '#process .process__media',
              '#process .process__words',
            ]),
          `process ${width}x${height} at ${progress}`,
        )
        .toEqual([]);
    }
    await page.locator('#coffee').evaluate((el) => el.scrollIntoView());
    expect(
      await intersections(page, ['#coffee .coffee__words', '#coffee .coffee__frame']),
      `coffee ${width}x${height}`,
    ).toEqual([]);
  }
});

for (const input of ['wheel', 'keyboard'] as const) {
  test(`${input} scrolling passes through the process section`, async ({ page }) => {
    await open(page);
    await scrollProcess(page, 0);
    await page.mouse.move(200, 300);
    const bottom = () =>
      page.locator('#process').evaluate((el) => el.getBoundingClientRect().bottom);
    await expect
      .poll(
        async () => {
          if (input === 'wheel') await page.mouse.wheel(0, 600);
          else await page.keyboard.press('PageDown');
          return bottom();
        },
        { intervals: [250], timeout: 20_000 },
      )
      .toBeLessThan(0);
  });
}

test('on upright screens the coffee heading and the whole picture share the first screen', async ({
  page,
}) => {
  const label = copy.nav.links.find((l) => l.target === 'coffee')!.label;
  for (const [width, height] of [
    [768, 1024],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.locator('header nav').getByRole('link', { name: label }).click();
    await expectScrolledTo(page, 'coffee');
    const band = await freeBand(page);
    const frame = (await page.locator('#coffee .coffee__frame').boundingBox())!;
    expect(frame.y + frame.height, `${width}x${height}`).toBeLessThanOrEqual(band.bottom + 1);
  }
});

/** WCAG contrast of each step title and text against the page ground behind them. */
const stepContrast = (page: Page) =>
  page.evaluate(() => {
    const rgb = (colour: string) => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      c.fillStyle = colour;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = (colour: string) => {
      const [r, g, b] = rgb(colour).map((v) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let node: Element | null = document.getElementById('process');
    let ground = 'rgba(0, 0, 0, 0)';
    while (node && ground === 'rgba(0, 0, 0, 0)') {
      ground = getComputedStyle(node).backgroundColor;
      node = node.parentElement;
    }
    return [...document.querySelectorAll<HTMLElement>('#process li :is(h3, p)')].map((el) => {
      const colour = getComputedStyle(el).color;
      const [a, b] = [lum(colour), lum(ground)].sort((x, y) => y - x);
      return {
        colour,
        muted: el.closest('li')!.dataset.active === 'false',
        ratio: (a! + 0.05) / (b! + 0.05),
      };
    });
  });

test('muted steps keep 4.5:1 and under reduced motion no step is muted', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await scrollProcess(page, 0.5);
  await expect(page.locator('#process')).toHaveAttribute('data-step', '2');
  const live = await stepContrast(page);
  expect(live.filter((t) => t.muted)).toHaveLength(4);
  for (const text of live) expect(text.ratio, text.colour).toBeGreaterThanOrEqual(4.5);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#process')).not.toHaveAttribute('data-step');
  await expect(page.locator('#process video')).toHaveCount(0);
  const still = await stepContrast(page);
  expect(new Set(still.map((t) => t.colour)).size).toBe(1);
  expect(still[0]!.ratio).toBeGreaterThanOrEqual(4.5);
});

/** Heading fully between header and action bar, and the section landed where its anchor lands. */
async function expectAtHeading(page: Page, label: string) {
  await expect(async () => {
    const band = await freeBand(page);
    const h2 = (await page.locator('#process h2').boundingBox())!;
    const top = await page.locator('#process').evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(top), `${label}: section top`).toBeLessThan(6);
    expect(h2.y, `${label}: h2 top`).toBeGreaterThanOrEqual(band.top - 1);
    expect(h2.y + h2.height, `${label}: h2 bottom`).toBeLessThanOrEqual(band.bottom + 1);
  }).toPass();
}

/**
 * A step that was fading in when the layout switched finishes its fade in the still layout, so the
 * steps' ink is read once their transitions and animations have ended (D29). The wait is for the
 * browser's animations only: the check after it still runs once.
 */
async function expectFadesEnded(page: Page) {
  const steps = page.locator('#process li');
  await expect
    .poll(() => steps.evaluateAll((els) => els.reduce((n, el) => n + el.getAnimations({ subtree: true }).length, 0)))
    .toBe(0);
}

/** The section matches its layout: the stage on step 1, or the still list in full ink with no video. */
async function expectConsistent(page: Page, live: boolean, label: string) {
  const section = page.locator('#process');
  if (live) {
    await expect(section, label).toHaveAttribute('data-step', '1');
    await expect(section.locator('li').first(), label).toHaveAttribute('data-active', 'true');
    await expect(section.locator('.process__still'), label).toHaveCSS('filter', 'none');
    return;
  }
  await expect(section, label).not.toHaveAttribute('data-step');
  await expect(section.locator('video'), label).toHaveCount(0);
  await expectFadesEnded(page);
  const looks = await section.locator('li :is(h3, p)').evaluateAll((els) =>
    els.map((el) => `${getComputedStyle(el).color}|${getComputedStyle(el.closest('li')!).opacity}`),
  );
  expect(new Set(looks).size, `${label}: one ink for every step`).toBe(1);
  expect(looks[0]!.endsWith('|1'), label).toBe(true);
}

/** Rests long enough for the page to have noted where the visitor is, as a person turning a screen does. */
const rest = (page: Page) => page.waitForTimeout(700);

test.describe('D25: a layout switch returns to the process heading', () => {
  for (const [liveSize, stillSize] of [
    [[390, 844], [844, 390]],
    [[768, 1024], [1024, 500]],
    [[1440, 900], [1440, 500]],
  ] as const) {
    for (const step of [1, 2, 3] as const) {
      test(`${liveSize.join('x')} to ${stillSize.join('x')} and back from step ${step}`, async ({
        page,
      }) => {
        let armed = 0;
        page.on('console', (m) => m.text().includes('moment armed') && armed++);
        await page.setViewportSize({ width: liveSize[0], height: liveSize[1] });
        await open(page, './?log=info');
        await scrollProcess(page, (step - 0.5) / 3);
        await expect(page.locator('#process')).toHaveAttribute('data-step', String(step));
        await expect.poll(() => armed).toBe(1);
        await rest(page);

        for (const [size, live] of [
          [stillSize, false],
          [liveSize, true],
        ] as const) {
          await page.setViewportSize({ width: size[0], height: size[1] });
          const label = `${size.join('x')} from step ${step}`;
          await expectConsistent(page, live, label);
          await expectAtHeading(page, label);
          await rest(page);
          // Still there after the page has settled.
          await expectAtHeading(page, `${label}, settled`);
        }
        expect(armed).toBe(1);
      });
    }
  }

  // D25: outside the section we do nothing. Where the content then lies is the browser's doing: the
  // scroll position is kept while the sections, sized in screen heights, change under it.
  test('does not scroll for a visitor who is above, in the hero', async ({ page }) => {
    const returns: string[] = [];
    page.on('console', (m) => m.text().includes('returned to the heading') && returns.push(m.text()));
    await open(page, './?log=info');
    await page.evaluate(() => window.scrollTo(0, 200));
    await rest(page);
    for (const height of [500, 900]) {
      await page.setViewportSize({ width: 1440, height });
      await rest(page);
      expect(await page.evaluate(() => window.scrollY)).toBe(200);
    }
    expect(returns).toEqual([]);
  });

  test('does not pull a visitor who is below back to the process section', async ({ page }) => {
    const returns: string[] = [];
    page.on('console', (m) => m.text().includes('returned to the heading') && returns.push(m.text()));
    await open(page, './?log=info');
    await page.locator('#coffee h2').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await rest(page);
    await page.setViewportSize({ width: 1440, height: 500 });
    await rest(page);
    const bottom = await page
      .locator('#process')
      .evaluate((el) => el.getBoundingClientRect().bottom / window.innerHeight);
    expect(bottom, '500: still past the process section').toBeLessThan(0.5);
    const short = await page.evaluate(() => window.scrollY);
    // At 500 the page is shorter than where the visitor was, so where they are once it grows back is
    // left to the browser's scroll anchoring (D29). What the site owes: it does not take them back up.
    await page.setViewportSize({ width: 1440, height: 900 });
    await rest(page);
    expect(await page.evaluate(() => window.scrollY), '900: not moved up').toBeGreaterThanOrEqual(short);
    expect(returns).toEqual([]);
  });
});

// A wheel turn starts a smooth glide; a switch during it must not leave Lenis writing its old target.
test.describe('D25: a layout switch during a wheel glide', () => {
  for (const [liveSize, stillSize] of [
    [[390, 844], [844, 390]],
    [[768, 1024], [1024, 500]],
    [[1440, 900], [1440, 500]],
  ] as const) {
    for (const delay of [80, 300, 700] as const) {
      test(`@gl-heavy ${liveSize.join('x')} and ${stillSize.join('x')}, ${delay}ms after a wheel`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: liveSize[0], height: liveSize[1] });
        await open(page);
        await scrollProcess(page, 0.5);
        await expect(page.locator('#process')).toHaveAttribute('data-step', '2');
        await rest(page);

        for (const [size, live, turn] of [
          [stillSize, false, 600],
          [liveSize, true, 200],
        ] as const) {
          const label = `${size.join('x')}, ${delay}ms`;
          await page.mouse.move(200, 200);
          await page.mouse.wheel(0, turn);
          await page.waitForTimeout(delay);
          await page.setViewportSize({ width: size[0], height: size[1] });
          await expectConsistent(page, live, label);
          await expectAtHeading(page, label);
          // Longer than a glide: nothing carries the page away afterwards.
          await page.waitForTimeout(1500);
          await expectAtHeading(page, `${label}, settled`);
        }

        // A new wheel turn still moves the page, smoothly and by about what was asked.
        const before = await page.evaluate(() => window.scrollY);
        await page.mouse.wheel(0, 300);
        await expect
          .poll(() => page.evaluate(() => window.scrollY))
          .toBeGreaterThan(before + 250);
        await scrollSettled(page);
        expect(await page.evaluate(() => window.scrollY)).toBeLessThan(before + 350);
      });
    }
  }
});

test.describe('the stage is used only where its text column fits', () => {
  for (const [width, height] of [
    [640, 560],
    [640, 600],
    [700, 600],
    [768, 600],
  ] as const) {
    test(`${width}x${height}: rules and steps clear the heading and stay inside`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page);
      for (const progress of [0.05, 0.5, 0.95]) {
        await scrollProcess(page, progress);
        await page.waitForTimeout(400);
        await expectHeadingEntered(page);
        const found = await page.evaluate(() => {
          const section = document.getElementById('process')!;
          const box = (sel: string) => section.querySelector(sel)!.getBoundingClientRect();
          const stage = box('.process__stage');
          const rules = section.querySelector('.process__rules')?.getBoundingClientRect();
          const parts = [...section.querySelectorAll('.process__words :is(h3, p, .process__rules)')]
            .filter((el) => !el.closest('li') || getComputedStyle(el.closest('li')!).opacity !== '0')
            .map((el) => el.getBoundingClientRect());
          return {
            live: section.classList.contains('is-live'),
            spill: Math.max(
              0,
              ...parts.map((r) => Math.max(stage.top - r.top, r.bottom - stage.bottom)),
            ),
            rulesGap: rules ? rules.top - box('h2').bottom : null,
          };
        });
        expect(found.spill, `at ${progress}`).toBeLessThanOrEqual(1);
        if (found.live) expect(found.rulesGap, `at ${progress}`).toBeGreaterThanOrEqual(24);
      }
    });
  }
});

test('in the still layout the steps start under the heading, level with the picture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const picture = (await page.locator('#process .process__media').boundingBox())!;
  const first = (await page.locator('#process li h3').first().boundingBox())!;
  expect(Math.abs(first.y - picture.y)).toBeLessThan(16);
});
