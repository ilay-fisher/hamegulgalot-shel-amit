// @vitest-environment node
/**
 * The static block for a visitor without the app (no JavaScript, or a script that did not load): it is
 * generated from copy.ts, so these tests compare it with copy.ts and tokens.css.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { staticFallbackTags } from '../../src/build/staticFallback';
import { copy } from '../../src/content/copy';
import { WHATSAPP_URL } from '../../src/lib/whatsappUrl';

const tag = (page: 'home' | 'notFound', name: string, base = '/') =>
  String(staticFallbackTags(page, base).find((t) => t.tag === name)!.children);

/** Text a visitor reads, tag by tag. */
const texts = (html: string) =>
  html
    .split(/<[^>]*>/)
    .map((s) => s.trim())
    .filter(Boolean);

describe('the static block', () => {
  it('says on the home page only the name, the hero sentence, the kashrut line, the button and the phone', () => {
    expect(texts(tag('home', 'noscript'))).toEqual([
      copy.hero.h1,
      copy.hero.lead,
      copy.hero.facts,
      copy.hero.cta,
      copy.closing.phone,
    ]);
  });

  it('says on the 404 page only its heading, the button and the way home', () => {
    expect(texts(tag('notFound', 'noscript'))).toEqual([
      copy.notFound.title,
      copy.hero.cta,
      copy.notFound.home,
    ]);
  });

  it.each(['home', 'notFound'] as const)('%s: one address for the button, in both copies', (page) => {
    const noscript = tag(page, 'noscript');
    expect(tag(page, 'template')).toBe(noscript);
    expect(noscript).toContain(`href="${WHATSAPP_URL}"`);
    expect(noscript).toContain(`aria-label="${copy.hero.cta}${copy.whatsapp.newWindow}"`);
  });

  it('links home under the base path', () => {
    expect(tag('notFound', 'noscript', '/some-repo/')).toContain('href="/some-repo/"');
  });

  it('paints with the values of tokens.css', () => {
    const tokens = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8');
    const used = [...tag('home', 'style').matchAll(/var\((--[\w-]+), (#[0-9a-f]{6})\)/g)];
    expect(used.length).toBeGreaterThan(0);
    for (const [, name, value] of used) expect(tokens).toContain(`${name}: ${value};`);
  });
});
