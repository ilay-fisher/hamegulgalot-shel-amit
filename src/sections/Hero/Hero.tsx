/**
 * First screen: name, what is sold, the trust facts, the CTA and the product (R2, R3, R4). Built as
 * the taste "split" composition (docs/DESIGN.md says why not the dealt "product" one). Enters once on
 * load through `data-enter`.
 */
import { WhatsAppCta } from '../../components/WhatsAppCta/WhatsAppCta';
import { copy } from '../../content/copy';
import { HeroVisual } from './HeroVisual';
import './Hero.css';

/**
 * The fact line, word for word, as a list (D23): one line with "·" between the facts where all three
 * fit, else stacked with no separators. The switch is a container query in Hero.css; the separators
 * stay in the markup, hidden from screen readers, so the text reads as written.
 */
function FactLine({ text }: { text: string }) {
  return (
    <div className="hero__factline">
      {/* Safari drops the list meaning of a list without markers unless the role is stated. */}
      {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
      <ul className="hero__facts-line" role="list">
        {text.split(' · ').map((item, i) => (
          <li key={item}>
            {i > 0 && (
              <span className="hero__sep" aria-hidden="true">
                {' · '}
              </span>
            )}
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The hero section. */
export function Hero() {
  return (
    <section className="hero hero--split" data-enter>
      <div className="wrap">
        <div className="hero-text hero__grid grid">
          <div className="hero__text span-5">
            <h1>{copy.hero.h1}</h1>
            <p className="hero__lead">{copy.hero.lead}</p>
            <FactLine text={copy.hero.facts} />
            <div className="btn-row">
              <WhatsAppCta placement="hero" label={copy.hero.cta} />
              <a className="link" href="#process">
                <span className="link__text">{copy.hero.secondary}</span>
                <span className="link__arrow" aria-hidden="true">
                  ←
                </span>
              </a>
            </div>
          </div>
          <div className="span-6 start-7 hero__frame">
            <HeroVisual />
          </div>
        </div>
      </div>
    </section>
  );
}
