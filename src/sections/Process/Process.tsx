/**
 * How a roll is made (R7 §2): the cream-spreading video and three steps. With motion the stage holds
 * on screen over three screens of scroll and the steps take turns beside the video (see
 * useProcessMoment). Under reduced motion, or on a screen too short for the stage, it is a still
 * layout: the poster and all three steps.
 */
import { useRef, useState } from 'react';
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import { media, publicUrl } from '../../content/media';
import { createLogger } from '../../lib/logger';
import { usePrefersReducedMotion } from '../../lib/motion';
import { useProcessMoment } from './useProcessMoment';
import { useSegmentPlayback } from './useSegmentPlayback';
import { useStageFits } from './useStageFits';
import './Process.css';

const log = createLogger('process');
const { steps } = copy.process;
const clip = media.process;

/** The `#process` section. */
export function Process() {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();
  const fits = useStageFits();
  const live = !reduced && fits;
  const [failed, setFailed] = useState(false);
  const { step, playing } = useProcessMoment(root, steps.length, live);
  useSegmentPlayback(video, step, steps.length, playing && !failed);

  const poster = publicUrl(clip.poster!);
  const still = (
    <img src={poster} alt="" width={clip.width} height={clip.height} loading="lazy" />
  );

  return (
    <section
      ref={root}
      className={live ? 'section process is-live' : 'section process'}
      id="process"
      tabIndex={-1}
      data-step={live ? step + 1 : undefined}
    >
      <div className="wrap">
        <Reveal as="h2" className="section-title process__title">
          {copy.process.title}
        </Reveal>
        <div className="process__stage">
          <div className="process__words">
            {live && (
              <div className="process__rules" aria-hidden="true">
                {steps.map((s) => (
                  <span className="process__rule" key={s.title}>
                    <span className="process__rule-fill" />
                  </span>
                ))}
              </div>
            )}
            <ol className="process__steps">
              {steps.map((s, i) => (
                <li key={s.title} data-active={live ? i === step : undefined}>
                  <h3>{s.title}</h3>
                  <p className="t-lead">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="process__media" role="img" aria-label={clip.alt}>
            <div className="process__film">
              <div className="process__framing">
                {live && !failed ? (
                  <video
                    ref={video}
                    muted
                    playsInline
                    preload="none"
                    poster={poster}
                    width={clip.width}
                    height={clip.height}
                    aria-hidden="true"
                    tabIndex={-1}
                  >
                    {clip.files.map((file, i) => (
                      <source
                        key={file.src}
                        src={publicUrl(file.src)}
                        type={file.type}
                        // The browser reports a video it cannot load on the last source.
                        onError={
                          i === clip.files.length - 1
                            ? () => {
                                log.error('video failed to load', { src: file.src });
                                setFailed(true);
                              }
                            : undefined
                        }
                      />
                    ))}
                  </video>
                ) : (
                  still
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
