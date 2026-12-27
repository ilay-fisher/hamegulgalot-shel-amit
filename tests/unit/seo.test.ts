// @vitest-environment node
/**
 * R9 (SEO and head): the pure head/robots/sitemap builders, the brand files in public/, and two real
 * builds (with and without VITE_SITE_URL, under the GitHub Pages base) checked on what they emit.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copy } from '../../src/content/copy';
import {
  assertSiteUrlMatchesBase,
  normalizeSiteUrl,
  robotsTxt,
  sitemapXml,
} from '../../src/lib/siteMeta';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const BASE = '/hamegulgalot-shel-amit/';
const SITE = 'https://example.test/hamegulgalot-shel-amit/';

describe('siteMeta', () => {
  it('normalises the site URL, treats empty as unset and rejects a non-http value', () => {
    expect(normalizeSiteUrl(undefined)).toBeUndefined();
    expect(normalizeSiteUrl('  ')).toBeUndefined();
    expect(normalizeSiteUrl('https://example.test/a')).toBe('https://example.test/a/');
    expect(() => normalizeSiteUrl('example.test')).toThrow(/VITE_SITE_URL/);
  });

  it('writes robots with a sitemap line only when the URL is known', () => {
    expect(robotsTxt(undefined)).toBe('User-agent: *\nAllow: /\n');
    expect(robotsTxt(SITE)).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
  });

  it('lists the one page in the sitemap', () => {
    expect(sitemapXml(SITE).match(/<loc>[^<]*<\/loc>/g)).toEqual([`<loc>${SITE}</loc>`]);
  });
});

describe('site address and base path', () => {
  const check = (raw: string | undefined, base: string) => () =>
    assertSiteUrlMatchesBase(normalizeSiteUrl(raw), base);

  it('accepts an address whose path is the base', () => {
    expect(check(SITE, BASE)).not.toThrow();
    expect(check('https://example.test', '/')).not.toThrow();
    expect(check('https://example.test/%D7%90/', '/א/')).not.toThrow();
  });

  it('ignores trailing slashes on either side', () => {
    expect(check(SITE.slice(0, -1), BASE)).not.toThrow();
    expect(check(SITE, BASE.slice(0, -1))).not.toThrow();
    expect(check('https://example.test/', '/')).not.toThrow();
  });

  it('stops when the address lacks the subfolder, saying what to set', () => {
    expect(check('https://example.test/', BASE)).toThrow(
      `Set VITE_SITE_URL=https://example.test${BASE} or VITE_BASE=/`,
    );
  });

  it('stops when the base lacks the subfolder of the address', () => {
    expect(check(SITE, '/')).toThrow(`or VITE_BASE=${BASE}`);
    expect(check('https://example.test/other/', BASE)).toThrow(/VITE_SITE_URL.*VITE_BASE/s);
  });

  it('has nothing to compare without an address, or with a relative or full-URL base', () => {
    for (const raw of [undefined, '', '  ']) expect(check(raw, BASE)).not.toThrow();
    expect(check(SITE, './')).not.toThrow();
    expect(check(SITE, 'https://cdn.example.test/assets/')).not.toThrow();
  });
});

describe('brand files in public/', () => {
  const token = (name: string) =>
    read('src/styles/tokens.css').match(new RegExp(`${name}:\\s*([^;]+);`))![1]!.trim();

  it('has the ring mark as an SVG favicon in the accent colour', () => {
    const svg = read('public/favicon.svg');
    expect(svg).toContain(token('--p-accent'));
    expect(svg).toContain('a4.5 4.5 0 1 0 0 9'); // the ring's hole, as in the kit's mark
  });

  it.each([
    ['favicon-32.png', 32, 32],
    ['apple-touch-icon.png', 180, 180],
    ['og.jpg', 1200, 630],
  ])('has %s at %ix%i', async (file, width, height) => {
    const meta = await sharp(join(root, 'public', file)).metadata();
    expect([meta.width, meta.height]).toEqual([width, height]);
  });

  it('takes theme-color from the background token in both pages', () => {
    for (const page of ['index.html', '404.html']) {
      expect(read(page)).toContain(`<meta name="theme-color" content="${token('--p-bg')}" />`);
    }
  });
});

describe.each([
  ['without VITE_SITE_URL', ''],
  ['with VITE_SITE_URL', SITE],
])('production build under the Pages base, %s', (_label, siteUrl) => {
  let out: string;
  let html: string;
  let notFound: string;

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'megulgalot-dist-'));
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'],
      { env: { ...process.env, NODE_ENV: 'production', VITE_BASE: BASE, VITE_SITE_URL: siteUrl } },
    );
    html = readFileSync(join(out, 'index.html'), 'utf8');
    notFound = readFileSync(join(out, '404.html'), 'utf8');
  }, 60_000);
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('has no URL rooted outside the base in any page or stylesheet', () => {
    const css = readdirSync(join(out, 'assets'), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.css'))
      .map((f) => readFileSync(join(out, 'assets', f), 'utf8'));
    const urls = [
      ...[html, notFound].flatMap((page) =>
        [...page.matchAll(/(?:href|src|content)="(\/[^"]*)"/g)].map((m) => m[1]!),
      ),
      ...css.flatMap((sheet) => [...sheet.matchAll(/url\(["']?(\/[^)"']*)/g)].map((m) => m[1]!)),
    ];
    expect(urls.length).toBeGreaterThan(5);
    expect(urls.filter((u) => !u.startsWith(BASE))).toEqual([]);
  });

  it('gives each page one minified stylesheet, in cascade order: kit, tokens, sections', () => {
    for (const page of [html, notFound]) {
      const links = [...page.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)];
      expect(links).toHaveLength(1);
      const css = readFileSync(join(out, links[0]![1]!.slice(BASE.length)), 'utf8');
      const at = ['--head-gap', '--p-bg:#f4efe5', '#boxes .boxes'].map((mark) => css.indexOf(mark));
      expect(at[0]).toBeGreaterThanOrEqual(0);
      expect(at[1]).toBeGreaterThan(at[0]!);
      expect(at[2]).toBeGreaterThan(at[1]!);
      expect(css.split('\n').length).toBeLessThan(5); // minified
    }
    // A second stylesheet in a chunk would be added again at run time, after the sections' rules.
    // system.css is the untouched public/ copy of the kit, which no page links.
    const sheets = readdirSync(join(out, 'assets')).filter((f) => /\.css$/.test(f) && f !== 'system.css');
    expect(sheets).toHaveLength(1);
  });

  it('carries the social tags with a 1200x630 image', () => {
    const image = siteUrl ? `${siteUrl}og.jpg` : `${BASE}og.jpg`;
    for (const tag of [
      `property="og:image" content="${image}"`,
      'property="og:image:width" content="1200"',
      'property="og:image:height" content="630"',
      `property="og:image:alt" content="${copy.alts.slice}"`,
      'property="og:locale" content="he_IL"',
      'name="twitter:card" content="summary_large_image"',
      `name="twitter:title" content="${copy.meta.title}"`,
      `name="twitter:description" content="${copy.meta.description}"`,
      `name="twitter:image" content="${image}"`,
    ])
      expect(html).toContain(tag);
    expect(existsSync(join(out, 'og.jpg'))).toBe(true);
  });

  it('puts only facts from the copy into JSON-LD', () => {
    const json = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!);
    expect(json).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: copy.nav.brand,
      description: copy.meta.description,
      ...(siteUrl ? { url: siteUrl } : {}),
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+972556644586',
        url: `https://wa.me/972556644586?text=${encodeURIComponent(copy.whatsapp.message)}`,
      },
    });
  });

  it('adds canonical, og:url and a sitemap only when the URL is known', () => {
    const robots = readFileSync(join(out, 'robots.txt'), 'utf8');
    if (siteUrl) {
      expect(html).toContain(`<link rel="canonical" href="${siteUrl}">`);
      expect(html).toContain(`property="og:url" content="${siteUrl}"`);
      expect(robots).toContain(`Sitemap: ${siteUrl}sitemap.xml`);
      expect(existsSync(join(out, 'sitemap.xml'))).toBe(true);
    } else {
      expect(html).not.toContain('rel="canonical"');
      expect(html).not.toContain('og:url');
      expect(robots).not.toContain('Sitemap');
      expect(existsSync(join(out, 'sitemap.xml'))).toBe(false);
    }
  });

  it('keeps the 404 page out of search results and free of canonical and JSON-LD', () => {
    expect(notFound).toContain('<html lang="he" dir="rtl"');
    expect(notFound).toContain('name="robots" content="noindex"');
    expect(notFound).not.toContain('rel="canonical"');
    expect(notFound).not.toContain('ld+json');
  });
});

const viteBuild = (env: Record<string, string>) => {
  const out = mkdtempSync(join(tmpdir(), 'megulgalot-dist-'));
  try {
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'],
      { env: { ...process.env, NODE_ENV: 'production', ...env }, stdio: 'pipe' },
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
};

describe('a build whose site address and base disagree', () => {
  it('stops and says what to set', () => {
    expect(() => viteBuild({ VITE_BASE: BASE, VITE_SITE_URL: 'https://example.test/' })).toThrow(
      /Set VITE_SITE_URL=https:\/\/example\.test\/hamegulgalot-shel-amit\/ or VITE_BASE=\//,
    );
  }, 60_000);

  it('still builds with no site address', () => {
    expect(() => viteBuild({ VITE_BASE: BASE, VITE_SITE_URL: '' })).not.toThrow();
  }, 60_000);
});
