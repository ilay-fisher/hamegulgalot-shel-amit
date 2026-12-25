/**
 * Next to coffee (R7 §4, D18): one screen led by one photograph. The picture takes the inline-end
 * side; the heading and its line sit low on the inline-start side, on the picture's bottom line.
 */
import { Photo } from '../../components/Photo/Photo';
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Coffee.css';

/** The `#coffee` section. */
export function Coffee() {
  return (
    <section className="section coffee" id="coffee" tabIndex={-1}>
      <div className="wrap">
        <div className="coffee__words">
          <Reveal as="h2" className="section-title">
            {copy.coffee.title}
          </Reveal>
          <p className="t-lead">{copy.coffee.text}</p>
        </div>
        <Reveal className="coffee__picture">
          <div className="coffee__frame">
            <Photo id="coffee-1" sizes="(max-width: 900px) 92vw, 640px" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
