/** WS3 (R1, R3, R4, R7, R8): Trust, Boxes and Closing on the production build. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copy } from '../../src/content/copy';
import { expectScrolledTo, WHATSAPP_HREF } from './helpers';

const IDS = ['trust', 'boxes', 'closing'] as const;
const PICTURES = {
  trust: [copy.alts.glove],
  boxes: [copy.alts.boxes, copy.alts.boxes, copy.alts.singleBox],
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

test('keeps equal edges and no horizontal overflow at six widths', async ({ page }) => {
  await open(page);
  for (const width of [1440, 1024, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await walk(page);
    const report = await page.evaluate((ids) => {
      const out: Record<string, unknown> = {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
      for (const id of ids) {
        const wrap = document.querySelector(`#${id} .wrap`)!.getBoundingClientRect();
        const boxes = [...document.querySelectorAll(`#${id} .wrap *`)]
          .filter((el) => !el.closest('h2 *, picture'))
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0);
        out[id] = [
          Math.round(Math.min(...boxes.map((r) => r.left)) - wrap.left),
          Math.round(wrap.right - Math.max(...boxes.map((r) => r.right))),
        ];
      }
      return out;
    }, IDS);
    expect(report, `${width}px`).toEqual({
      overflow: 0,
      trust: [0, 0],
      boxes: [0, 0],
      closing: [0, 0],
    });
  }
});

test('fills one screen each at 1440x900, the close sharing its screen with the footer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await walk(page);
  const heights = await page.evaluate(() => {
    const h = (s: string) => document.querySelector(s)!.getBoundingClientRect().height;
    // The h2 clears the header when the page is scrolled to its very end.
    const h2Top = document.querySelector('#closing h2')!.getBoundingClientRect().top;
    const headerBottom = document.querySelector('header')!.getBoundingClientRect().bottom;
    const fits = ['#trust', '#boxes', '#closing'].map((s) => {
      const section = document.querySelector(s)!.getBoundingClientRect();
      const wrap = [...document.querySelectorAll(`${s} .wrap *`)];
      return Math.max(...wrap.map((el) => el.getBoundingClientRect().bottom)) <= section.bottom;
    });
    return {
      trust: h('#trust'),
      boxes: h('#boxes'),
      close: Math.round(h('#closing') + h('footer')),
      h2Clear: h2Top >= headerBottom,
      fits,
    };
  });
  expect(heights).toEqual({
    trust: 900,
    boxes: 900,
    close: 900,
    h2Clear: true,
    fits: [true, true, true],
  });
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
