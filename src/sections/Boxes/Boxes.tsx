/** Packed boxes (R7 §5). Foundation stub: WS3 adds the photographs. */
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Boxes.css';

const [before, after] = copy.boxes.text.split(copy.boxes.latin);

/** The `#boxes` section. */
export function Boxes() {
  return (
    <section className="section" id="boxes" tabIndex={-1}>
      <div className="wrap">
        <Reveal as="h2" className="section-title">
          {copy.boxes.title}
        </Reveal>
        <p className="t-lead">
          {before}
          <bdi dir="ltr">{copy.boxes.latin}</bdi>
          {after}
        </p>
      </div>
    </section>
  );
}
