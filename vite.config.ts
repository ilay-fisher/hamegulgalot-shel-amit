/**
 * Build and unit-test configuration. `VITE_BASE` sets the public base path so the same build serves
 * from "/" locally and from "/<repo>/" on GitHub Pages (docs/DECISIONS.md D5). `VITE_SITE_URL` is the
 * public address of the home page, for canonical, social and sitemap URLs.
 */
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { sitePlugin } from './src/build/sitePlugin.ts';
import { normalizeSiteUrl } from './src/lib/siteMeta.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: env.VITE_BASE || '/',
    // Two HTML pages and no single-page fallback: an unknown path is a 404, not the home page.
    appType: 'mpa',
    plugins: [react(), sitePlugin(normalizeSiteUrl(env.VITE_SITE_URL))],
    build: {
      // One stylesheet for both pages: one render-blocking request, and no chunk adds a second copy at
      // run time, which would put the kit after the sections' rules.
      cssCodeSplit: false,
      rollupOptions: { input: { main: 'index.html', notFound: '404.html' } },
    },
    server: { strictPort: true },
    preview: { strictPort: true },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}'],
      css: false,
    },
  };
});
