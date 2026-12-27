/**
 * Fixed header (DECISIONS D17). Above 900px one row: links, brand, CTA. At 900px and under the brand
 * row and the links row, with the CTA in the action bar. The DOM order is the order seen in both.
 */
import { copy } from '../../content/copy';
import { WhatsAppCta } from '../WhatsAppCta/WhatsAppCta';

/** The brand link; one copy per layout, the other is `display: none` (global.css). */
function Brand({ layout, href }: { layout: 'narrow' | 'wide'; href: string }) {
  return (
    <a className={`nav__logo nav__logo--${layout}`} href={href}>
      <span className="mark" data-mark="ring" aria-hidden="true" />
      {copy.nav.brand}
    </a>
  );
}

/** The site header. `home` is the home page's URL on any page other than the home page. */
export function Nav({ home = '' }: { home?: string }) {
  const brandHref = home || '#top';
  return (
    <header className="nav site-nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          {copy.nav.skipLink}
        </a>
        <Brand layout="narrow" href={brandHref} />
        <nav className="nav__links" aria-label={copy.nav.menuLabel}>
          {copy.nav.links.map((link) => (
            <a key={link.target} className="nav__link" href={`${home}#${link.target}`}>
              {link.label}
            </a>
          ))}
        </nav>
        <Brand layout="wide" href={brandHref} />
        <div className="nav__actions">
          <WhatsAppCta placement="nav" label={copy.nav.cta} />
        </div>
      </div>
    </header>
  );
}
