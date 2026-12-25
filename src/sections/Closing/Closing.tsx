/** Closing call to action (R7 §6). Foundation stub: WS3 owns it. */
import { Reveal } from '../../components/Reveal/Reveal';
import { WhatsAppCta } from '../../components/WhatsAppCta/WhatsAppCta';
import { copy } from '../../content/copy';
import './Closing.css';

/** The `#closing` section. */
export function Closing() {
  return (
    <section className="section" id="closing" tabIndex={-1}>
      <div className="wrap">
        <Reveal as="h2" className="section-title">
          {copy.closing.title}
        </Reveal>
        <p className="t-lead">{copy.closing.text}</p>
        <div className="btn-row">
          <WhatsAppCta placement="closing" label={copy.closing.cta} />
        </div>
        <p>
          <span dir="ltr">{copy.closing.phone}</span>
        </p>
      </div>
    </section>
  );
}
