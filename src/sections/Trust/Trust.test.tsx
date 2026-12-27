/** R3, R7 §3, D16, D33: the trust statement says exactly the copy and shows the slice picture. */
import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../content/copy';
import { Trust } from './Trust';

const section = () => render(<Trust />).container.querySelector<HTMLElement>('section#trust')!;

describe('Trust', () => {
  it('is a focusable anchor target whose h2 comes first, on the contrasting ground', () => {
    const el = section();
    expect(el).toHaveAttribute('tabindex', '-1');
    expect(el).toHaveClass('ground-inverse');
    expect(el.querySelector('.wrap h1, .wrap h2, .wrap p, .wrap li')).toBe(
      screen.getByRole('heading', { level: 2, name: copy.trust.title }),
    );
  });

  it('holds the lead and exactly three items in a list, and no other claim', () => {
    const el = section();
    expect(within(el).getByRole('list')).toBeInTheDocument();
    expect(within(el).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      ...copy.trust.items,
    ]);
    expect(el.textContent).toBe(
      [copy.trust.title, copy.trust.lead, ...copy.trust.items].join(''),
    );
  });

  it('shows one picture, the slice, and nothing that looks like a certificate', () => {
    const el = section();
    expect(within(el).getAllByRole('img')).toEqual([
      screen.getByRole('img', { name: copy.alts.slice }),
    ]);
    expect(el.querySelector('svg, [data-icon], figcaption')).toBeNull();
  });

  it('takes the picture from the slice files', () => {
    expect(within(section()).getByRole('img').getAttribute('src')).toMatch(/media\/slice-\d+\.jpg$/);
  });

  it('carries no class that its stylesheet does not style', () => {
    const css = readFileSync('src/sections/Trust/Trust.css', 'utf8');
    const own = [...section().querySelectorAll('[class]')]
      .flatMap((el) => [...el.classList])
      .filter((c) => /^(trust|boxes|closing)/.test(c));
    expect(own.filter((c) => !css.includes(`.${c}`))).toEqual([]);
  });
});
