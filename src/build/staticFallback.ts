/**
 * The static block a visitor gets when the app cannot run: JavaScript is off, or the script file does
 * not load. Without it both pages are empty. The texts come from copy.ts and the block is added to the
 * two HTML pages at build time (sitePlugin), so no text is written twice.
 *
 * With the app running there is no element at all: the markup sits in `<noscript>` (JavaScript off)
 * and in a `<template>`, which a small inline script copies into the body when a module script fails.
 * The styles are inline and name a system font, so the block needs no other file.
 */
import type { HtmlTagDescriptor } from 'vite';
import { copy } from '../content/copy.ts';
import { WHATSAPP_URL } from '../lib/whatsappUrl.ts';

/** Which of the two HTML pages the block is for. */
export type FallbackPage = 'home' | 'notFound';

const TEMPLATE_ID = 'static-fallback';

/** Values of src/styles/tokens.css; the second value of each var() covers a missing stylesheet. */
const STYLE = `
.static-page {
  box-sizing: border-box; min-height: 100vh; min-height: 100svh; padding: 48px 24px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px;
  text-align: center; line-height: 1.5; font-size: 18px; overflow-wrap: break-word;
  font-family: 'Assistant Variable', system-ui, sans-serif;
  background: var(--p-bg, #f4efe5); color: var(--p-ink, #29251e);
}
.static-page h1 {
  margin: 0; max-width: 16ch; font-family: 'Suez One', system-ui, serif; font-weight: 400;
  font-size: clamp(32px, 8vw, 56px); line-height: 1.15; letter-spacing: 0;
}
.static-page p { margin: 0; max-width: 56ch; text-wrap: pretty; }
.static-page .static-page__facts { color: var(--p-muted, #675e51); }
.static-page a {
  display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
  color: inherit; text-underline-offset: 4px;
}
.static-page .static-page__cta {
  min-height: 56px; padding: 0 32px; border-radius: 999px; text-decoration: none; font-weight: 700;
  background: var(--p-action, #8c6418); color: var(--p-action-ink, #ffffff);
}
.static-page .static-page__phone { font-weight: 700; font-variant-numeric: lining-nums tabular-nums; }
`;

/**
 * Listens for a module script that fails to load (such errors only reach a capturing listener) and
 * then adds the block, after parsing when the failure comes first.
 */
const SCRIPT = `
(function () {
  function show() {
    var block = document.getElementById('${TEMPLATE_ID}');
    if (block && !document.querySelector('body > .static-page'))
      document.body.appendChild(block.content.cloneNode(true));
  }
  addEventListener('error', function (event) {
    var el = event.target;
    if (!el || el.tagName !== 'SCRIPT' || el.type !== 'module') return;
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', show);
    else show();
  }, true);
})();
`;

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function markup(page: FallbackPage, base: string): string {
  const cta = `<a class="static-page__cta" href="${escape(WHATSAPP_URL)}" target="_blank" rel="noopener" aria-label="${escape(copy.hero.cta + copy.whatsapp.newWindow)}">${escape(copy.hero.cta)}</a>`;
  const content =
    page === 'home'
      ? [
          `<h1>${escape(copy.hero.h1)}</h1>`,
          `<p>${escape(copy.hero.lead)}</p>`,
          `<p class="static-page__facts">${escape(copy.hero.facts)}</p>`,
          cta,
          `<p class="static-page__phone"><span dir="ltr">${escape(copy.closing.phone)}</span></p>`,
        ]
      : [
          `<h1>${escape(copy.notFound.title)}</h1>`,
          cta,
          `<a href="${escape(base)}">${escape(copy.notFound.home)}</a>`,
        ];
  return `<main class="static-page">${content.join('')}</main>`;
}

/** The tags that give `page` its static block. `base` is the build's public base path. */
export function staticFallbackTags(page: FallbackPage, base: string): HtmlTagDescriptor[] {
  const block = markup(page, base);
  return [
    { tag: 'style', children: STYLE, injectTo: 'head' },
    // Module scripts are deferred: this listener is in place before one of them can report a failure.
    { tag: 'script', children: SCRIPT, injectTo: 'head' },
    { tag: 'noscript', children: block, injectTo: 'body' },
    { tag: 'template', attrs: { id: TEMPLATE_ID }, children: block, injectTo: 'body' },
  ];
}
