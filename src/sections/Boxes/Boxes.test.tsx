/** R7 §5, D18: the packed boxes, three real pictures and the one line of copy. */
import { readFileSync } from 'node:fs';
import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../content/copy';
import { Boxes } from './Boxes';

const section = () => render(<Boxes />).container.querySelector<HTMLElement>('section#boxes')!;

describe('Boxes', () => {
  it('says the title and the line, word for word, with the Latin run isolated', () => {
    const el = section();
    expect(el).toHaveAttribute('tabindex', '-1');
    expect(within(el).getByRole('heading', { level: 2 })).toHaveTextContent(copy.boxes.title);
    expect(el.textContent).toBe(copy.boxes.title + copy.boxes.text);
    expect(el.querySelector('bdi[dir="ltr"]')?.textContent).toBe(copy.boxes.latin);
  });

  it('shows the three allotted pictures with their copy alts and no captions', () => {
    const el = section();
    const imgs = within(el).getAllByRole('img');
    expect(imgs.map((i) => i.getAttribute('src')!.replace(/.*media\/(.*)-\d+\.jpg$/, '$1'))).toEqual(
      ['boxes-1', 'boxes-2', 'box-top-2'],
    );
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual([
      copy.alts.boxes,
      copy.alts.boxes,
      copy.alts.singleBox,
    ]);
    expect(el.querySelector('figcaption')).toBeNull();
  });

  it('carries no class that its stylesheet does not style', () => {
    const css = readFileSync('src/sections/Boxes/Boxes.css', 'utf8');
    const own = [...section().querySelectorAll('[class]')]
      .flatMap((el) => [...el.classList])
      .filter((c) => /^(trust|boxes|closing)/.test(c));
    expect(own.filter((c) => !css.includes(`.${c}`))).toEqual([]);
  });
});
