/**
 * The close (R4, R7 §6), dealt "close-type": the heading set large, one line, the WhatsApp button
 * across the whole wrap, and the number as plain text. It shares the last screen with the footer.
 */
import { Reveal } from '../../components/Reveal/Reveal';
import { WhatsAppCta } from '../../components/WhatsAppCta/WhatsAppCta';
import { copy } from '../../content/copy';
import './Closing.css';

/** The `#closing` section. The button is never animated: it is visible the moment it is on screen. */
export function Closing() {
  return (
    <section className="section ground-surface" id="closing" tabIndex={-1}>
      <div className="wrap closing">
        <Reveal as="h2" className="closing__title">
          {copy.closing.title}
        </Reveal>
        <p className="closing__text">{copy.closing.text}</p>
        <WhatsAppCta placement="closing" label={copy.closing.cta} className="btn--xl btn--wide" />
        <p className="closing__phone">
          <span dir="ltr">{copy.closing.phone}</span>
        </p>
      </div>
    </section>
  );
}
