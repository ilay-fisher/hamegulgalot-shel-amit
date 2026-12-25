/** The frame around the sections: skip link, header, main, footer and action bar. */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import { Shell } from './Shell';

describe('Shell (R1, R2, R4)', () => {
  it('puts the skip link first and points it at the focusable main', () => {
    const { container } = render(<Shell>body</Shell>);
    const first = container.querySelector('a')!;
    expect(first).toHaveClass('skip-link');
    expect(first).toHaveAttribute('href', '#top');
    expect(first).toHaveTextContent('דילוג לתוכן הראשי');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'top');
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('orders the header as it is seen: links first on wide screens, brand first on narrow', () => {
    const first = () =>
      [...screen.getByRole('banner').querySelectorAll('a:not(.skip-link)')][0]!.textContent;
    const wide = render(<Shell>body</Shell>);
    expect(first()).toBe(copy.nav.links[0].label);
    wide.unmount();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<Shell>body</Shell>);
    expect(first()).toBe(copy.nav.brand);
    vi.unstubAllGlobals();
  });

  it('nav carries the brand, the three anchor links and a CTA', () => {
    render(<Shell>body</Shell>);
    const nav = screen.getByRole('navigation');
    for (const link of copy.nav.links) {
      expect(within(nav).getByRole('link', { name: link.label })).toHaveAttribute(
        'href',
        `#${link.target}`,
      );
    }
    expect(copy.nav.links.map((l) => l.target)).toEqual(['process', 'trust', 'coffee']);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: copy.nav.brand })).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: /להזמנה בוואטסאפ/ })).toBeInTheDocument();
  });

  it('has the footer line and the mobile action bar CTA', () => {
    const { container } = render(<Shell>body</Shell>);
    expect(screen.getByRole('contentinfo')).toHaveTextContent(copy.footer.line);
    const bar = container.querySelector<HTMLElement>('.actionbar')!;
    expect(within(bar).getByRole('link')).toHaveTextContent(copy.whatsapp.actionBar);
  });
});
