/**
 * Fixed header: skip link, three anchor links, brand and CTA (taste "nav-split": words at the start,
 * name in the middle). At 900px and under the links take a second row; at 768px and under the CTA
 * moves to the action bar.
 */
import { copy } from '../../content/copy';
import { WhatsAppCta } from '../WhatsAppCta/WhatsAppCta';

/** The site header. */
export function Nav() {
  return (
    <header className="nav site-nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          {copy.nav.skipLink}
        </a>
        <nav className="nav__links" aria-label={copy.nav.brand}>
          {copy.nav.links.map((link) => (
            <a key={link.target} className="nav__link" href={`#${link.target}`}>
              {link.label}
            </a>
          ))}
        </nav>
        <a className="nav__logo" href="#top">
          <span className="mark" data-mark="ring" aria-hidden="true" />
          {copy.nav.brand}
        </a>
        <div className="nav__actions">
          <WhatsAppCta placement="nav" label={copy.nav.cta} />
        </div>
      </div>
    </header>
  );
}
