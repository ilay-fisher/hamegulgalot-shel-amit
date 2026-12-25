/** R4, R7 §6, D7: the closing call to action and the phone number. */
import { readFileSync } from 'node:fs';
import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import { setLogLevel } from '../../lib/logger';
import { Closing } from './Closing';

/** Written out so the test does not repeat the component's way of building it. */
const HREF = `https://wa.me/972556644586?text=${encodeURIComponent('היי עמית, אשמח להזמין מגולגלות')}`;

const section = () => render(<Closing />).container.querySelector<HTMLElement>('section#closing')!;

describe('Closing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setLogLevel('warn');
  });

  it('says the title, the line, the button label and the phone, and nothing else', () => {
    const el = section();
    expect(el).toHaveAttribute('tabindex', '-1');
    const { title, text, cta, phone } = copy.closing;
    expect(el.textContent).toBe(title + text + cta + phone);
  });

  it('has one link: the WhatsApp CTA with the exact href and accessible name', () => {
    const el = section();
    const links = within(el).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', HREF);
    expect(links[0]).toHaveAccessibleName(copy.closing.cta + copy.whatsapp.newWindow);
    expect(links[0]).toHaveClass('btn--xl', 'btn--wide');
  });

  it('shows the phone as plain text in an ltr island, with no tel: link', () => {
    const el = section();
    expect(el.querySelector('[dir="ltr"]')?.textContent).toBe(copy.closing.phone);
    expect(el.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('logs cta_click with the closing placement', () => {
    setLogLevel('info');
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const link = within(section()).getByRole('link');
    link.addEventListener('click', (e) => e.preventDefault());
    fireEvent.click(link);
    expect(info).toHaveBeenCalledWith('[megulgalot:cta]', 'cta_click', { placement: 'closing' });
  });

  it('carries no class that its stylesheet does not style', () => {
    const css = readFileSync('src/sections/Closing/Closing.css', 'utf8');
    const own = [...section().querySelectorAll('[class]')]
      .flatMap((el) => [...el.classList])
      .filter((c) => /^(trust|boxes|closing)/.test(c));
    expect(own.filter((c) => !css.includes(`.${c}`))).toEqual([]);
  });
});
