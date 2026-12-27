/**
 * Packed boxes (R7 §5, D18, D34): the rolls without their box, large, and one closed box with its
 * sticker under the words.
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
    <Reveal className={className}>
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
          <Reveal as="h2">
            {copy.boxes.title}
          </Reveal>
          <p>
            {before}
            <bdi dir="ltr">{copy.boxes.latin}</bdi>
            {after}
          </p>
        </div>
        {/* The frames crop the 4:3 pictures, so they draw wider than the frame: `sizes` says how wide. */}
        <Frame id="rolls-2" sizes="(min-width: 900px) 70vw, (min-width: 640px) 100vw, 135vw" className="boxes__rolls" />
        <Frame id="box" sizes="(min-width: 900px) 50vw, 100vw" className="boxes__box" />
      </div>
    </section>
  );
}
