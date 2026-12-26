/**
 * What search engines and link previews read (R9): head tags, robots.txt and sitemap.xml. Pure
 * functions used at build time; every fact comes from the copy, and nothing that needs the public
 * address is written while VITE_SITE_URL is unset.
 */
import type { HtmlTagDescriptor } from 'vite';
import { copy } from '../content/copy.ts';
import { WHATSAPP_URL } from './whatsappUrl.ts';

/** The social image in public/, made by scripts/brand-assets.mjs. */
export const OG_IMAGE = { file: 'og.jpg', width: 1200, height: 630 } as const;

/** The public URL of the home page with a trailing slash, or undefined when none is configured. */
export function normalizeSiteUrl(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!/^https?:\/\/[^\s"<>]+$/.test(value))
    throw new Error(`VITE_SITE_URL must be an absolute http(s) URL, got "${value}"`);
  return value.endsWith('/') ? value : `${value}/`;
}

const meta = (key: 'name' | 'property', name: string, content: string): HtmlTagDescriptor => ({
  tag: 'meta',
  attrs: { [key]: name, content },
  injectTo: 'head',
});

/** The tags the build adds to the home page's head. `base` is the build's public base path. */
export function headTags(siteUrl: string | undefined, base: string): HtmlTagDescriptor[] {
  const image = `${siteUrl ?? base}${OG_IMAGE.file}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: copy.nav.brand,
    description: copy.meta.description,
    ...(siteUrl ? { url: siteUrl } : {}),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: `+${copy.whatsapp.number}`,
      url: WHATSAPP_URL,
    },
  };
  return [
    ...(siteUrl
      ? [
          { tag: 'link', attrs: { rel: 'canonical', href: siteUrl }, injectTo: 'head' as const },
          meta('property', 'og:url', siteUrl),
        ]
      : []),
    meta('property', 'og:locale', 'he_IL'),
    meta('property', 'og:site_name', copy.nav.brand),
    meta('property', 'og:image', image),
    meta('property', 'og:image:width', String(OG_IMAGE.width)),
    meta('property', 'og:image:height', String(OG_IMAGE.height)),
    meta('property', 'og:image:alt', copy.alts.glove),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', copy.meta.title),
    meta('name', 'twitter:description', copy.meta.description),
    meta('name', 'twitter:image', image),
    meta('name', 'twitter:image:alt', copy.alts.glove),
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      // `<` is escaped so no string can close the script element.
      children: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
      injectTo: 'head',
    },
  ];
}

/** robots.txt: everything may be crawled; the sitemap is named only when its address is known. */
export function robotsTxt(siteUrl: string | undefined): string {
  return `User-agent: *\nAllow: /\n${siteUrl ? `\nSitemap: ${siteUrl}sitemap.xml\n` : ''}`;
}

/** sitemap.xml for the one page. */
export function sitemapXml(siteUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${siteUrl.replace(/&/g, '&amp;')}</loc></url>
</urlset>
`;
}
