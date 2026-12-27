// @vitest-environment node
/** The design tokens: the two springs match src/lib/spring.ts, the dealt palette passes AA. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPRING_SNAPPY, SPRING_SOFT, settleTime, springToLinear } from '../../src/lib/spring';

const css = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8');

function token(name: string): string {
  const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`token ${name} missing`);
  return m[1]!.trim();
}

function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [x, y] = [lum(token(a)), lum(token(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('motion tokens', () => {
  it.each([
    ['--spring-soft', SPRING_SOFT],
    ['--spring-snappy', SPRING_SNAPPY],
  ] as const)('%s is sampled from the shared spring', (name, cfg) => {
    const flat = (s: string) => s.replace(/\s+/g, '');
    expect(flat(token(name))).toBe(flat(springToLinear(cfg, 28)));
    expect(token(`${name}-dur`)).toBe(`${Math.round(settleTime(cfg) * 100) * 10}ms`);
  });
});

describe('dealt palette (limewash-ochre)', () => {
  it('keeps text, muted text and the button label readable', () => {
    expect(contrast('--p-ink', '--p-bg')).toBeGreaterThanOrEqual(7);
    expect(contrast('--p-muted', '--p-bg')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--p-action-ink', '--p-action')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--p-inv-ink', '--p-inv-bg')).toBeGreaterThanOrEqual(7);
  });
});

describe('lead size', () => {
  it('is one shared token used by Trust, Boxes and Closing', () => {
    expect(token('--lead-size')).toContain('clamp(');
    for (const name of ['Trust', 'Boxes', 'Closing']) {
      const sheet = readFileSync(join(process.cwd(), `src/sections/${name}/${name}.css`), 'utf8');
      expect(sheet, name).toContain('font-size: var(--lead-size)');
      expect(sheet, name).not.toContain('clamp(20px');
    }
  });
});

describe('display font (D35)', () => {
  it('is Suez One at its only weight, with a sized serif fallback', () => {
    expect(token('--font-display')).toBe("'Suez One', 'Suez One Fallback', serif");
    expect(token('--display-weight')).toBe('400');
  });

  it('leaves no trace of the old display face', () => {
    for (const file of ['package.json', 'src/main.tsx', 'src/notFound.tsx', 'src/styles/tokens.css']) {
      const source = readFileSync(join(process.cwd(), file), 'utf8');
      expect(source, file).not.toMatch(/frank[- ]?ruhl/i);
    }
  });
});
