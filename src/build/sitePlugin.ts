/**
 * The Vite plugin for what a static host needs around the app (R9): head tags on the home page, the
 * static block of both pages for when the app cannot run (staticFallback.ts), robots.txt and sitemap.xml in the build, and 404.html for unknown paths in `vite preview`, as
 * GitHub Pages serves it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { assertSiteUrlMatchesBase, headTags, robotsTxt, sitemapXml } from '../lib/siteMeta.ts';
import { staticFallbackTags } from './staticFallback.ts';

/** `siteUrl` is the normalised VITE_SITE_URL. */
export function sitePlugin(siteUrl: string | undefined): Plugin {
  let base = '/';
  return {
    name: 'site-meta',
    configResolved(config) {
      base = config.base;
      // Only a build writes the address into files; dev, preview and unit tests are left alone.
      if (config.command === 'build') assertSiteUrlMatchesBase(siteUrl, base);
    },
    transformIndexHtml(_html, ctx) {
      if (ctx.path.endsWith('404.html')) return staticFallbackTags('notFound', base);
      return [...headTags(siteUrl, base), ...staticFallbackTags('home', base)];
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(siteUrl) });
      if (siteUrl)
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml(siteUrl) });
    },
    configurePreviewServer(server) {
      const out = resolve(server.config.root, server.config.build.outDir);
      return () => {
        server.middlewares.use((req, res, next) => {
          const path = (req.url ?? '/').split('?')[0]!;
          if (path === '/' || existsSync(join(out, path)) || !req.headers.accept?.includes('text/html'))
            return next();
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(readFileSync(join(out, '404.html')));
        });
      };
    },
  };
}
