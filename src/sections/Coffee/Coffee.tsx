/** Next to coffee (R7 §4). Foundation stub: WS2 adds the photographs. */
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Coffee.css';

/** The `#coffee` section. */
export function Coffee() {
  return (
    <section className="section" id="coffee" tabIndex={-1}>
      <div className="wrap">
        <Reveal as="h2" className="section-title">
          {copy.coffee.title}
        </Reveal>
        <p className="t-lead">{copy.coffee.text}</p>
      </div>
    </section>
  );
}
