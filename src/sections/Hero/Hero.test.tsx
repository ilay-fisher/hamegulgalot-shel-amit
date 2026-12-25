/** R5 and D18 in jsdom (no WebGL2): the still picture, no pause button, and the fact line unchanged. */
import { render, screen } from '@testing-library/react';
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

  it('keeps the fact line word for word, each later item tied to its separator', () => {
    const { container } = render(<Hero />);
    const line = container.querySelector('.hero__facts-line')!;
    expect(line.textContent).toBe(copy.hero.facts);
    const items = [...line.querySelectorAll('.hero__fact')].map((s) => s.textContent!);
    expect(items).toHaveLength(3);
    expect(items.slice(1).every((t) => t.startsWith('·'))).toBe(true);
  });

  it('has the motion button names of COPY.md', () => {
    expect(copy.hero.motionPause).toBe('השהיית התנועה');
    expect(copy.hero.motionPlay).toBe('הפעלת התנועה');
  });
});
