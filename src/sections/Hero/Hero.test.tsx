/** R5 and D18 in jsdom (no WebGL2): the still picture, no pause button, and the fact line unchanged. */
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { copy } from '../../content/copy';
import { Hero } from './Hero';

describe('Hero without WebGL2', () => {
  it('shows the single-box still and no motion button', () => {
    const { container } = render(<Hero />);
    expect(screen.getByRole('img', { name: copy.alts.singleBox })).toBeInTheDocument();
    expect(container.querySelector('[data-hero-visual="still"]')).not.toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps the fact line word for word, as a list whose separators are only decoration', () => {
    const { container } = render(<Hero />);
    const line = container.querySelector('.hero__facts-line')!;
    expect(line.tagName).toBe('UL');
    expect(line.textContent).toBe(copy.hero.facts);
    const items = [...line.querySelectorAll('li')];
    expect(items).toHaveLength(3);
    for (const sep of line.querySelectorAll('.hero__sep')) expect(sep).toHaveAttribute('aria-hidden', 'true');
    const words = items.map((li) => li.textContent!.replace(li.querySelector('.hero__sep')?.textContent ?? '', ''));
    expect(words).toEqual(copy.hero.facts.split(' · '));
  });

  it('has the motion button names of COPY.md', () => {
    const md = readFileSync('docs/COPY.md', 'utf8');
    expect(md).toContain(`- motion pause button (accessible name, icon-only button): \`${copy.hero.motionPause}\``);
    expect(md).toContain(`- motion play button (accessible name, icon-only button): \`${copy.hero.motionPlay}\``);
  });
});
