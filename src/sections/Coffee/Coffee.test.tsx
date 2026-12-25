/** Next to coffee (R7 §4, DECISIONS D18): the copy and the one picture. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../content/copy';
import { Coffee } from './Coffee';

describe('Coffee', () => {
  it('keeps the anchor seam and puts the h2 first', () => {
    const { container } = render(<Coffee />);
    const section = container.querySelector('#coffee')!;
    expect(section).toHaveAttribute('tabindex', '-1');
    expect(section.querySelector('.wrap')!.firstElementChild!.querySelector('h2') ?? null).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(copy.coffee.title);
    expect(screen.getByText(copy.coffee.text)).toBeInTheDocument();
  });

  it('shows one picture, coffee-1, with its alt and no caption', () => {
    const { container } = render(<Coffee />);
    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAccessibleName(copy.alts.coffee);
    expect(images[0]!.getAttribute('src')).toContain('coffee-1-');
    expect(container.querySelector('figcaption')).toBeNull();
  });
});
