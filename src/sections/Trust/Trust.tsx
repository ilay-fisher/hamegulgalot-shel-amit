/** The trust statement, exact wording only (R3). Foundation stub: WS3 owns it. */
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Trust.css';

/** The `#trust` section. */
export function Trust() {
  return (
    <section className="section" id="trust" tabIndex={-1}>
      <div className="wrap">
        <Reveal as="h2" className="section-title">
          {copy.trust.title}
        </Reveal>
        <p className="t-lead">{copy.trust.lead}</p>
        <ul className="facts">
          {copy.trust.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
