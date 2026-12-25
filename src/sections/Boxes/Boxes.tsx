/**
 * Packed boxes (R7 §5, D18), a "tall and small" composition: one tall photograph at the inline end,
 * the words at the top of the other column and two small photographs at its foot.
 */
import { Photo } from '../../components/Photo/Photo';
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import type { MediaId } from '../../content/media';
import './Boxes.css';

const [before, after] = copy.boxes.text.split(copy.boxes.latin);

/** A whole photograph in its frame: it reveals once (D6) and zooms inside the frame on hover. */
function Frame({ id, sizes, className }: { id: MediaId; sizes: string; className: string }) {
  return (
    <Reveal className={`boxes__slot ${className}`}>
      <div className="boxes__frame">
        <Photo id={id} sizes={sizes} />
      </div>
    </Reveal>
  );
}

/** The `#boxes` section. */
export function Boxes() {
  return (
    <section className="section" id="boxes" tabIndex={-1}>
      <div className="wrap boxes">
        <div className="boxes__head">
          <Reveal as="h2" className="boxes__title">
            {copy.boxes.title}
          </Reveal>
          <p className="boxes__text">
            {before}
            <bdi dir="ltr">{copy.boxes.latin}</bdi>
            {after}
          </p>
        </div>
        <Frame id="boxes-1" sizes="(min-width: 900px) 50vw, 100vw" className="boxes__tall" />
        <Frame id="boxes-2" sizes="(min-width: 900px) 25vw, 50vw" className="boxes__small-a" />
        <Frame id="box-top-2" sizes="(min-width: 900px) 25vw, 50vw" className="boxes__small-b" />
      </div>
    </section>
  );
}
