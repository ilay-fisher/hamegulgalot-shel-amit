// @vitest-environment node
/** Every Hebrew string the site ships must be in docs/COPY.md word for word (R1). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copy } from '../../src/content/copy';

const md = readFileSync(join(process.cwd(), 'docs/COPY.md'), 'utf8');

/** All string leaves of the copy object with their paths. */
function leaves(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    leaves(v, path ? `${path}.${k}` : k),
  );
}

/** Keys that are not copy: anchor ids and the phone number in wa.me form. */
const NOT_COPY = /(\.target|\.number)$/;

describe('copy.ts matches docs/COPY.md', () => {
  it.each(leaves(copy, '').filter(([p]) => !NOT_COPY.test(p)))('%s', (_path, value) => {
    expect(md).toContain(value);
  });

  it('pins the strings the requirements name', () => {
    expect(md).toContain(`- h1: \`${copy.hero.h1}\``);
    expect(md).toContain(`- title: \`${copy.meta.title}\``);
    expect(md).toContain(`- fact line: \`${copy.hero.facts}\``);
    expect(md).toContain(`- prefilled message: \`${copy.whatsapp.message}\``);
    expect(copy.hero.facts).toBe('מטבח כשר · כל חומרי הגלם בהשגחת בד״ץ · חלב ישראל');
    expect(copy.trust.items).toHaveLength(3);
    expect(copy.boxes.text).toContain(copy.boxes.latin);
  });

  it('uses the same title and description in index.html', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain(`<title>${copy.meta.title}</title>`);
    expect(html).toContain(`content="${copy.meta.description}"`);
    expect(html).toContain('<html lang="he" dir="rtl"');
    const notFound = readFileSync(join(process.cwd(), '404.html'), 'utf8');
    expect(notFound).toContain(`<title>${copy.notFound.title}</title>`);
    expect(notFound).toContain('<html lang="he" dir="rtl"');
  });
});
