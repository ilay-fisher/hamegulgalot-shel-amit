/**
 * First screen: name, what is sold, the trust facts, the CTA and the product (R2, R3, R4). Built as
 * the taste "split" composition (docs/DESIGN.md says why not the dealt "product" one). Enters once on
 * load through `data-enter`.
 */
import { Fragment } from 'react';
import { WhatsAppCta } from '../../components/WhatsAppCta/WhatsAppCta';
import { copy } from '../../content/copy';
import { HeroVisual } from './HeroVisual';
import './Hero.css';

/**
 * The fact line, word for word, with each item kept together with the separator before it, so a
 * narrow screen wraps between items and no line ends in a dangling "·".
 */
function FactLine({ text }: { text: string }) {
  return (
    <p className="hero__facts-line">
      {text.split(' · ').map((item, i) => (
        <Fragment key={item}>
          {i > 0 && ' '}
          <span className="hero__fact">{i > 0 ? `· ${item}` : item}</span>
        </Fragment>
      ))}
    </p>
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
