/** WS3 (R1, R3, R4, R7, R8): Trust, Boxes and Closing on the production build. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { placedAlpha } from '../../scripts/media/compose.mjs';
import { PICTURES as PLACED } from '../../scripts/media/pictures.mjs';
import { copy } from '../../src/content/copy';
import { expectScrolledTo, WHATSAPP_HREF } from './helpers';

const IDS = ['trust', 'boxes', 'closing'] as const;
const PICTURES = {
  trust: [copy.alts.slice],
  boxes: [copy.alts.rolls, copy.alts.singleBox],
  closing: [],
} as const;
const TRUST_LINK = copy.nav.links[1].label;

async function open(page: Page, query = '') {
  await page.goto(`./${query}`);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** Scrolls through the three sections so lazy pictures load and reveals finish. */
async function walk(page: Page) {
  for (const id of IDS) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    for (const img of await page.locator(`#${id} img`).all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0))
        .toBe(true);
    }
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

test('renders the pictures of each section, loaded and named from the copy', async ({ page }) => {
  await open(page);
  await walk(page);
  for (const id of IDS) {
    const alts = await page
      .locator(`#${id} img`)
      .evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).alt));
    expect(alts, id).toEqual([...PICTURES[id]]);
  }
});

test('shows the closing CTA as the dominant element, with the exact href', async ({
  page,
}, info) => {
  await open(page);
  const cta = page.locator('#closing a');
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toBeVisible();
  await expect(cta).toHaveAttribute('href', WHATSAPP_HREF);
  await expect(cta).toHaveAccessibleName(copy.closing.cta + copy.whatsapp.newWindow);
  const box = (await cta.boundingBox())!;
  const wrap = (await page.locator('#closing .wrap').boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(info.project.name === 'mobile' ? 56 : 80);
  expect(box.width).toBeGreaterThanOrEqual(wrap.width - 1);
});

test('logs cta_click with the closing placement', async ({ page, context }) => {
  await context.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: '' }));
  const logged: unknown[] = [];
  page.on('console', async (m) => {
    if (m.text().includes('cta_click')) logged.push(await m.args()[2]!.jsonValue());
  });
  await open(page, '?log=info');
  await page.locator('#closing a').click();
  await expect.poll(() => logged).toEqual([{ placement: 'closing' }]);
});

test('lands on #trust from the nav by keyboard', async ({ page }) => {
  await open(page);
  await page.locator('header nav').getByRole('link', { name: TRUST_LINK }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#trust')).toBeFocused();
  await expectScrolledTo(page, 'trust');
});

test('@gl-heavy lands on #trust from the nav by pointer, at both widths', async ({ page }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await open(page);
    await page.locator('header nav').getByRole('link', { name: TRUST_LINK }).click();
    await expectScrolledTo(page, 'trust');
    await expect(page.locator('#trust h2')).toBeInViewport({ ratio: 1 });
  }
});

test('has no console errors and no failed requests', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await open(page);
  await walk(page);
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});

test('shares the header edges and never overflows sideways', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [1280, 650],
    [1024, 768],
    [900, 800],
    [768, 1024],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const report = await page.evaluate((ids) => {
      const extremes = (elements: Element[]) => {
        const boxes = elements.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
        return [
          Math.round(Math.min(...boxes.map((r) => r.left))),
          Math.round(Math.max(...boxes.map((r) => r.right))),
        ];
      };
      // The header's content box: at 600-900px its links group at the start edge, so the visible
      // links no longer reach the end edge (header.spec.ts checks where they sit).
      const bar = document.querySelector('header .wrap')!;
      const style = getComputedStyle(bar);
      const rect = bar.getBoundingClientRect();
      const header = [
        Math.round(rect.left + parseFloat(style.paddingLeft)),
        Math.round(rect.right - parseFloat(style.paddingRight)),
      ];
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        header,
        sections: ids.map((id) =>
          extremes(
            [...document.querySelectorAll(`#${id} .wrap *`)].filter(
              (el) => !el.closest('h2 *, picture'),
            ),
          ),
        ),
      };
    }, IDS);
    expect(report.overflow, `${width}px`).toBe(0);
    expect(report.sections, `${width}x${height}`).toEqual(IDS.map(() => report.header));
  }
});

test('gives Trust and Boxes one screen each at 1440x900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await walk(page);
  const heights = await page.evaluate(() =>
    ['#trust', '#boxes'].map((s) => document.querySelector(s)!.getBoundingClientRect().height),
  );
  expect(heights).toEqual([900, 900]);
});

/** Short and tall desktops, an upright tablet and a phone: no layout may assume a ~900px screen. */
const SIZES = [
  [1280, 600],
  [1280, 650],
  [1366, 657],
  [1440, 700],
  [1440, 900],
  [1920, 960],
  [1024, 768],
  [900, 800],
  [768, 1024],
  [640, 900],
  [390, 844],
  [320, 640],
] as const;

test('never overlaps its blocks or spills out of its section, at any height', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const faults = await page.evaluate(() => {
      const parts: Record<string, string> = {
        trust: '.trust__head h2, .trust__head p, .trust__promises li, .trust__picture',
        boxes: '.boxes__head h2, .boxes__head p, .boxes__frame',
        closing: 'h2, .closing__text, a, .closing__phone',
      };
      return Object.entries(parts).flatMap(([id, selector]) => {
        const section = document.getElementById(id)!.getBoundingClientRect();
        const boxes = [...document.querySelectorAll(`#${id} :is(${selector})`)].map((el) => ({
          name: `${el.tagName}.${el.getAttribute('class') ?? ''}`,
          r: el.getBoundingClientRect(),
        }));
        const spills = boxes
          .filter(({ r }) => r.top < section.top - 1 || r.bottom > section.bottom + 1)
          .map(({ name }) => `${id}: ${name} spills`);
        const overlaps = boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter(
              (b) =>
                Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 &&
                Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1,
            )
            .map((b) => `${id}: ${a.name} over ${b.name}`),
        );
        return [...spills, ...overlaps];
      });
    });
    expect(faults, `${width}x${height}`).toEqual([]);
  }
});

test('never crops the slice picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const width of [1440, 1024, 900, 768, 640, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await walk(page);
    const ratio = await page.locator('#trust img').evaluate((i: HTMLImageElement) => {
      const r = i.getBoundingClientRect();
      return r.width / r.height / (i.naturalWidth / i.naturalHeight);
    });
    expect(ratio, `${width}px`).toBeCloseTo(1, 2);
  }
});

test('groups the trust lead with its list and sizes the close to its content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const gaps = await page.evaluate(() => {
      const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return {
        lead: rect('#trust ul').top - rect('#trust .trust__head p').bottom,
        above: rect('#closing h2').top - rect('#closing').top,
        below: rect('#closing').bottom - rect('#closing .closing__phone').bottom,
      };
    });
    expect(gaps.lead, `${width}px lead to list`).toBeLessThanOrEqual(64);
    expect(Math.abs(gaps.above - gaps.below), `${width}px even padding`).toBeLessThanOrEqual(2);
    expect(gaps.below, `${width}px no blank band`).toBeLessThanOrEqual(97);
  }
});

test('centres Trust and Boxes in a landscape screen instead of leaving a band below', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [1920, 960],
    [1024, 768],
    [900, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const drift = await page.evaluate(() =>
      ['trust', 'boxes'].map((id) => {
        const section = document.getElementById(id)!.getBoundingClientRect();
        // The content itself, not the wrap: a stretched wrap would hide a band inside it.
        const parts = [...document.querySelectorAll(`#${id} .wrap > *`)].map((el) =>
          el.getBoundingClientRect(),
        );
        const header = document.querySelector('header')!.getBoundingClientRect().height;
        const bar = document.querySelector('.actionbar')?.getBoundingClientRect().height ?? 0;
        const above = Math.min(...parts.map((r) => r.top)) - section.top - header;
        const below = section.bottom - bar - Math.max(...parts.map((r) => r.bottom));
        // The kit's own paddings differ by up to 47px once header and action bar are taken off.
        return Math.abs(above - below);
      }),
    );
    for (const d of drift) expect(d, `${width}x${height}`).toBeLessThanOrEqual(48);
  }
});

test('sets the closing heading on the h1 scale and one lead size across sections', async ({
  page,
}) => {
  await open(page);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const size = (selector: string) =>
      page.locator(selector).evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size('#closing h2'), `${width}px`).toBe(await size('h1'));
    const lead = await size('#trust .trust__head p');
    expect(await size('#boxes .boxes__head p'), `${width}px`).toBe(lead);
    expect(await size('#closing .closing__text'), `${width}px`).toBe(lead);
  }
});

test('keeps the closing heading below the header at the page end of a 320x640 phone', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await walk(page);
  const clear = await page.evaluate(
    () =>
      document.querySelector('#closing h2')!.getBoundingClientRect().top -
      document.querySelector('header')!.getBoundingClientRect().bottom,
  );
  const padding = await page
    .locator('#closing')
    .evaluate((el) => parseFloat(getComputedStyle(el).paddingTop));
  expect(clear).toBeGreaterThanOrEqual(padding);
});

test('keeps the closing button and phone clear of the action bar at the page end', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'the bar shows at 900px and under');
  await open(page);
  await walk(page);
  const barTop = (await page.locator('.actionbar').boundingBox())!.y;
  const cta = (await page.locator('#closing a').boundingBox())!;
  const phone = (await page.locator('#closing [dir="ltr"]').boundingBox())!;
  expect(barTop - (cta.y + cta.height)).toBeGreaterThanOrEqual(24);
  expect(phone.y + phone.height).toBeLessThanOrEqual(barTop);
});

test('zooms a box picture inside its frame on hover, and not under reduced motion', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'mobile', 'touch has no hover');
  for (const motion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: motion });
    await open(page);
    await walk(page);
    const frame = page.locator('#boxes .boxes__frame').first();
    const img = frame.locator('img');
    await frame.scrollIntoViewIfNeeded();
    await frame.hover();
    const want = motion === 'reduce' ? 'none' : 'matrix(1.03, 0, 0, 1.03, 0, 0)';
    await expect(img).toHaveCSS('transform', want);
    await expect(frame).toHaveCSS('overflow', 'hidden');
  }
});

test('has no axe violations in the three sections', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await walk(page);
  const builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'best-practice',
  ]);
  for (const id of IDS) builder.include(`#${id}`);
  const { violations } = await builder.analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`)).toEqual(
    [],
  );
});

test('hides and moves nothing under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const moved = await page.evaluate((ids) => {
    return ids.flatMap((id) =>
      [...document.querySelectorAll(`#${id}, #${id} *`)]
        .filter((el) => {
          const s = getComputedStyle(el);
          return s.opacity !== '1' || s.transform !== 'none' || s.visibility !== 'visible';
        })
        .map((el) => `${id}: ${el.tagName}.${el.getAttribute('class')}`),
    );
  }, IDS);
  expect(moved).toEqual([]);
});

test('stacks the slice picture under the words below 1024px, with no empty band', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [640, 900],
    [768, 1024],
    [900, 800],
    [1023, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const r = await page.evaluate(() => {
      const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return {
        below: rect('#trust .trust__picture').top - rect('#trust .trust__words').bottom,
        short: rect('#trust .trust__words').width - rect('#trust .trust__picture img').width,
      };
    });
    expect(r.below, `${width}px`).toBeGreaterThanOrEqual(24);
    // Upright: the picture spans the words. Landscape is sized by the screen (next test).
    if (height >= width) expect(r.short, `${width}px picture spans the words' width`).toBeLessThan(1);
  }
});

test('keeps the stacked slice picture within one landscape screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [640, 480],
    [844, 390],
    [900, 600],
    [900, 800],
    [1023, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    await page.locator('#trust .trust__picture img').evaluate((el) => el.scrollIntoView());
    const r = await page.evaluate(() => {
      const img = document.querySelector('#trust .trust__picture img')!.getBoundingClientRect();
      const header = document.querySelector('header')!.getBoundingClientRect().height;
      const bar = document.querySelector('.actionbar')?.getBoundingClientRect().height ?? 0;
      return { height: img.height, width: img.width, room: window.innerHeight - header - bar };
    });
    expect(r.height, `${width}x${height}`).toBeLessThanOrEqual(r.room + 0.5);
    // Not shrunk to a thumbnail, and still the whole square.
    expect(r.height, `${width}x${height}`).toBeGreaterThan(r.room * 0.7);
    expect(r.width, `${width}x${height}`).toBeCloseTo(r.height, 0);
  }
});

for (const [width, height] of [
  [1366, 768],
  [1440, 760],
  [1440, 800],
  [1536, 730],
  [1440, 721],
  [900, 600],
] as const) {
  test(`shows the box pictures whole after scrolling to them at ${width}x${height}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await walk(page);
    await page.evaluate(() => document.getElementById('boxes')!.scrollIntoView());
    const r = await page.evaluate(() => {
      const frames = [...document.querySelectorAll('#boxes .boxes__frame')].map((f) =>
        f.getBoundingClientRect(),
      );
      const header = document.querySelector('header')!.getBoundingClientRect().bottom;
      const bar = document.querySelector<HTMLElement>('.actionbar');
      return {
        top: Math.min(...frames.map((f) => f.top)) - header,
        bottom:
          (bar?.offsetHeight ? bar.getBoundingClientRect().top : window.innerHeight) -
          Math.max(...frames.map((f) => f.bottom)),
        smallest: Math.min(...frames.map((f) => Math.min(f.width, f.height))),
      };
    });
    expect(r.top, 'under the header').toBeGreaterThanOrEqual(-0.5);
    expect(r.bottom, 'above the fold or the action bar').toBeGreaterThanOrEqual(-0.5);
    expect(r.smallest).toBeGreaterThan(120);
  });
}

for (const [width, height] of [
  [320, 640],
  [390, 844],
  [640, 900],
  [768, 1024],
  [899, 900],
  [844, 390],
  [932, 430],
  [900, 600],
  [900, 1000],
  [1024, 600],
  [1280, 600],
  [1366, 657],
  [1366, 768],
  [1440, 900],
  [1920, 960],
] as const) {
  test(`cuts neither the rolls nor the box in their frames at ${width}x${height}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await walk(page);
    for (const [id, selector] of [
      ['rolls-2', '#boxes .boxes__rolls img'],
      ['box', '#boxes .boxes__box img'],
    ] as const) {
      const spec = PLACED[id];
      const alpha = await placedAlpha(spec);
      const [cw, ch] = spec.canvas;
      // The product's bounds on the canvas, as fractions of it.
      const bounds = { left: 1, top: 1, right: 0, bottom: 0 };
      alpha.forEach((a, i) => {
        if (a < 128) return;
        const x = i % cw;
        const y = (i - x) / cw;
        bounds.left = Math.min(bounds.left, x / cw);
        bounds.right = Math.max(bounds.right, (x + 1) / cw);
        bounds.top = Math.min(bounds.top, y / ch);
        bounds.bottom = Math.max(bounds.bottom, (y + 1) / ch);
      });
      // What object-fit: cover shows of the picture, as the same fractions.
      const shown = await page.locator(selector).evaluate((el: HTMLImageElement) => {
        const box = { width: el.offsetWidth, height: el.offsetHeight };
        const scale = Math.max(box.width / el.naturalWidth, box.height / el.naturalHeight);
        const [px, py] = getComputedStyle(el)
          .objectPosition.split(' ')
          .map((v) => parseFloat(v) / 100);
        const w = el.naturalWidth * scale;
        const h = el.naturalHeight * scale;
        const left = ((w - box.width) * px!) / w;
        const top = ((h - box.height) * py!) / h;
        return { left, top, right: left + box.width / w, bottom: top + box.height / h };
      });
      expect(shown.left, `${id} left`).toBeLessThanOrEqual(bounds.left + 0.005);
      expect(shown.top, `${id} top`).toBeLessThanOrEqual(bounds.top + 0.005);
      expect(shown.right, `${id} right`).toBeGreaterThanOrEqual(bounds.right - 0.005);
      expect(shown.bottom, `${id} bottom`).toBeGreaterThanOrEqual(bounds.bottom - 0.005);
    }
  });
}

test('ends the words no lower than the pictures beside them on a short desktop', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [900, 600],
    [1024, 600],
    [1024, 768],
    [1280, 600],
    [1366, 657],
    [1366, 768],
    [1440, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const below = await page.locator('#boxes .boxes').evaluate((grid) => {
      const words = grid.querySelector('.boxes__head p')!.getBoundingClientRect().bottom;
      return words - grid.querySelector('.boxes__rolls .boxes__frame')!.getBoundingClientRect().bottom;
    });
    expect(below, `${width}x${height}`).toBeLessThanOrEqual(1);
  }
});

test('shows both box pictures at their own shape where the screen allows it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [844, 390],
    [1280, 600],
    [1366, 768],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    // The box picture is cropped to its box: a frame of another shape would undo that crop.
    const shape = await page
      .locator('#boxes .boxes__box .boxes__frame')
      .evaluate((el: HTMLElement) => el.offsetWidth / el.offsetHeight);
    expect(Math.abs(shape - 4 / 3), `${width}x${height}`).toBeLessThan(0.02);
  }
});

test('lines the box pictures up on equal edges on a desktop and a landscape phone', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1280, 600],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await walk(page);
    const [rolls, box] = await page
      .locator('#boxes .boxes__frame')
      .evaluateAll((frames) => frames.map((f) => f.getBoundingClientRect().bottom));
    expect(Math.abs(rolls! - box!), `${width}x${height}`).toBeLessThanOrEqual(1);
  }
});

for (const [width, height] of [
  [1024, 600],
  [1280, 600],
  [1280, 650],
  [1366, 657],
  [1440, 700],
] as const) {
  test(`shows every promise and picture whole on a ${width}x${height} screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await open(page);
    await walk(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('header nav').getByRole('link', { name: TRUST_LINK }).focus();
    await page.keyboard.press('Enter');
    await expectScrolledTo(page, 'trust');
    for (const item of await page.locator('#trust li, #trust img, #trust h2').all()) {
      await expect(item).toBeInViewport({ ratio: 0.999 });
    }
    await page.evaluate(() => document.getElementById('boxes')!.scrollIntoView());
    for (const item of await page.locator('#boxes .boxes__frame, #boxes h2, #boxes p').all()) {
      await expect(item).toBeInViewport({ ratio: 0.999 });
    }
  });
}
