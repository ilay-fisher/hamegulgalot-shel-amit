/** The page as a whole: hero content and the section stubs in order. */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { copy } from './content/copy';

describe('App page structure (R2, R3, R7)', () => {
  it('has one h1 with the site name', () => {
    render(<App />);
    const h1 = screen.getAllByRole('heading', { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]).toHaveTextContent(copy.hero.h1);
  });

  it('shows the hero lead, fact line, CTA, second action and a real photo', () => {
    const { container } = render(<App />);
    const hero = container.querySelector<HTMLElement>('section.hero')!;
    expect(hero).toHaveAttribute('data-enter');
    expect(hero).toHaveTextContent(copy.hero.lead);
    expect(hero).toHaveTextContent(copy.hero.facts);
    expect(within(hero).getByRole('link', { name: /נפתח בחלון חדש/ })).toBeInTheDocument();
    expect(within(hero).getByRole('link', { name: copy.hero.secondary })).toHaveAttribute(
      'href',
      '#process',
    );
    expect(within(hero).getByRole('img', { name: copy.alts.singleBox })).toBeInTheDocument();
  });

  it('renders the sections in order, each with its h2', () => {
    const { container } = render(<App />);
    const sections = [...container.querySelectorAll('main > section[id]')];
    expect(sections.map((s) => s.id)).toEqual([
      'process',
      'trust',
      'coffee',
      'boxes',
      'closing',
    ]);
    expect(sections.map((s) => s.querySelector('h2')!.textContent)).toEqual([
      copy.process.title,
      copy.trust.title,
      copy.coffee.title,
      copy.boxes.title,
      copy.closing.title,
    ]);
  });

  it('states the three steps and the trust wording exactly', () => {
    const { container } = render(<App />);
    const process = container.querySelector('#process')!;
    for (const s of copy.process.steps) {
      expect(process).toHaveTextContent(s.title);
      expect(process).toHaveTextContent(s.text);
    }
    const trust = container.querySelector<HTMLElement>('#trust')!;
    expect(trust).toHaveTextContent(copy.trust.lead);
    expect(within(trust).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      ...copy.trust.items,
    ]);
  });

  it('keeps Latin runs and digits in ltr islands', () => {
    const { container } = render(<App />);
    expect(container.querySelector('#boxes bdi[dir="ltr"]')).toHaveTextContent('Hand Made');
    expect(container.querySelector('#closing [dir="ltr"]')).toHaveTextContent('055-6644586');
    expect(container.querySelector('#boxes')).toHaveTextContent(copy.boxes.text);
  });
});
