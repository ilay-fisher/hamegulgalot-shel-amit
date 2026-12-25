/**
 * The trust statement (R3, R7 §3): the lead and three promises of docs/COPY.md §3 set as the page's
 * type moment on the dark ground, beside the glove picture (D18). Nothing here may look like a
 * certificate (D16): no badge, icon, logo or supervising body.
 */
import { Photo } from '../../components/Photo/Photo';
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Trust.css';

/** The `#trust` section. Only the heading and the picture reveal (D6); the promises stay still. */
export function Trust() {
  return (
    <section className="section ground-inverse" id="trust" tabIndex={-1}>
      <div className="wrap trust">
        <div className="trust__words">
          <div className="trust__head">
            <Reveal as="h2" className="trust__title">
              {copy.trust.title}
            </Reveal>
            <p className="trust__lead">{copy.trust.lead}</p>
          </div>
          <ul className="trust__promises">
            {copy.trust.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <Reveal className="trust__picture">
          <Photo id="glove" sizes="(min-width: 900px) 628px, 100vw" />
        </Reveal>
      </div>
    </section>
  );
}
