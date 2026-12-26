/** The site's single action: a link that opens the WhatsApp chat (R4). */
import { copy } from '../../content/copy';
import { createLogger } from '../../lib/logger';
import { WHATSAPP_URL } from '../../lib/whatsappUrl';

const log = createLogger('cta');

export { WHATSAPP_URL };

/** Where on the page a CTA sits; logged with every click. */
export type CtaPlacement = 'nav' | 'hero' | 'closing' | 'action-bar' | 'not-found';

/** Props for {@link WhatsAppCta}. */
export interface WhatsAppCtaProps {
  placement: CtaPlacement;
  /** Visible label, from copy. */
  label: string;
  className?: string;
}

/**
 * Primary button to WhatsApp. Opens in a new tab; the accessible name is the visible label plus the
 * "new window" suffix. Logs `cta_click` with the placement only (no PII).
 */
export function WhatsAppCta({ placement, label, className = '' }: WhatsAppCtaProps) {
  return (
    <a
      className={`btn btn--primary ${className}`.trim()}
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener"
      aria-label={`${label}${copy.whatsapp.newWindow}`}
      onClick={() => log.info('cta_click', { placement })}
    >
      {label}
    </a>
  );
}
