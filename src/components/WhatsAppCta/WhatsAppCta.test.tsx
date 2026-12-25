/** The single action: exact wa.me URL, accessible name and click log. */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import { setLogLevel } from '../../lib/logger';
import { WHATSAPP_URL, WhatsAppCta } from './WhatsAppCta';

describe('WhatsAppCta (R4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('builds the wa.me URL with the encoded prefilled message', () => {
    expect(WHATSAPP_URL).toBe(
      `https://wa.me/972556644586?text=${encodeURIComponent('היי עמית, אשמח להזמין מגולגלות')}`,
    );
  });

  it('opens in a new tab with rel=noopener and names itself by its label plus the suffix', () => {
    render(<WhatsAppCta placement="hero" label={copy.hero.cta} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', WHATSAPP_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(link).toHaveAccessibleName(`${copy.hero.cta} (נפתח בחלון חדש)`);
    expect(link).toHaveTextContent(copy.hero.cta);
  });

  it('logs cta_click with the placement and nothing else (no PII)', () => {
    setLogLevel('info');
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    render(<WhatsAppCta placement="action-bar" label={copy.whatsapp.actionBar} />);
    fireEvent.click(screen.getByRole('link'));
    expect(info).toHaveBeenCalledWith('[megulgalot:cta]', 'cta_click', { placement: 'action-bar' });
  });
});
