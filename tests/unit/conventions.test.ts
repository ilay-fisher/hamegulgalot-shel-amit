// @vitest-environment node
/** Repository rules that no runtime test sees: header comments, export docs, section seams, waivers. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );

describe('comments', () => {
  const tests = [...walk('src'), ...walk('tests')].filter(
    (f) => /\.(test|spec)\.tsx?$/.test(f) || f.endsWith('helpers.ts') || f.endsWith('setup.ts') || f.endsWith('.d.ts'),
  );

  it.each(tests)('%s starts with a header comment', (file) => {
    expect(read(file)).toMatch(/^(\/\/ @vitest-environment \w+\n)?(\/\*\*|\/\/ )/);
  });

  it('puts the smooth scroll module header first', () => {
    expect(read('src/lib/smoothScroll.tsx')).toMatch(/^\/\*\*/);
  });

  it('documents every export of the anchor tracker', () => {
    const src = read('src/lib/anchorTracker.ts');
    const undocumented = [...src.matchAll(/^export [^\n]*/gm)]
      .filter((m) => !src.slice(0, m.index).trimEnd().endsWith('*/'))
      .map((m) => m[0]);
    expect(undocumented).toEqual([]);
  });
});

describe('rtl', () => {
  it('uses logical insets and margins in the project stylesheets', () => {
    for (const file of walk('src').filter((f) => f.endsWith('.css'))) {
      expect(read(file), file).not.toMatch(/^\s*(left|right|margin-left|margin-right)\s*:|[;{]\s*(left|right)\s*:/m);
    }
  });
});

describe('section seams (docs/PLAN.md)', () => {
  it('keeps section rules out of the shared stylesheet', () => {
    expect(read('src/styles/global.css')).not.toMatch(/\.steps|\.facts|main > \.section/);
  });

  it.each(['Process', 'Trust', 'Coffee', 'Boxes', 'Closing'])('%s owns its stylesheet', (name) => {
    expect(existsSync(join(root, `src/sections/${name}/${name}.css`))).toBe(true);
    expect(read(`src/sections/${name}/${name}.tsx`)).toContain(`import './${name}.css';`);
  });
});

describe('taste gate waivers (DECISIONS D7, D13, D15)', () => {
  const waivers = JSON.parse(read('.taste-skill/waivers.json')) as {
    target: string;
    reason: string;
  }[];

  it('each cites a decision and names an element, never the whole page', () => {
    for (const w of waivers) {
      expect(w.target).not.toBe('page');
      expect(w.reason).toMatch(
        /^(RTL mirror, DECISIONS D13$|DECISIONS D7: |programmatic focus target, DECISIONS D15$)/,
      );
    }
  });

  it('waives the focus ring on the section targets', () => {
    expect(waivers).toContainEqual({
      check: 'focus-ring',
      target: 'main > section[tabindex="-1"]',
      reason: 'programmatic focus target, DECISIONS D15',
    });
  });
});
