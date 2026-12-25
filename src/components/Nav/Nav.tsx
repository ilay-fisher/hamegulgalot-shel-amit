/**
 * Fixed header: skip link, three anchor links, brand and CTA (taste "nav-split": words at the start,
 * name in the middle). At 900px and under the links take a second row; at 768px and under the CTA
 * moves to the action bar. The DOM order follows what is seen, so focus does too: the name comes first
 * once it sits on the first row. The breakpoint is the one in global.css.
 */
import { copy } from '../../content/copy';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { WhatsAppCta } from '../WhatsAppCta/WhatsAppCta';

/** The site header. */
export function Nav() {
  const narrow = useMediaQuery('(max-width: 900px)');
  const links = (
    <nav key="links" className="nav__links" aria-label={copy.nav.brand}>
      {copy.nav.links.map((link) => (
        <a key={link.target} className="nav__link" href={`#${link.target}`}>
          {link.label}
        </a>
      ))}
    </nav>
  );
  const brand = (
    <a key="brand" className="nav__logo" href="#top">
      <span className="mark" data-mark="ring" aria-hidden="true" />
      {copy.nav.brand}
    </a>
  );
  return (
    <header className="nav site-nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          {copy.nav.skipLink}
        </a>
        {narrow ? [brand, links] : [links, brand]}
        <div className="nav__actions">
          <WhatsAppCta placement="nav" label={copy.nav.cta} />
        </div>
      </div>
    </header>
  );
}
