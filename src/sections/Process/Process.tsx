/**
 * How a roll is made (R7 §2, D22): three steps, each with a picture of what its text says. Step 1 is
 * the clip's first frame held still, step 2 plays the clip once, step 3 is a photo of the sliced log.
 * With motion the stage holds on screen over three screens of scroll (see useProcessMoment). Under
 * reduced motion, or on a screen too short for the stage, it is a still layout (D23): the sliced-log
 * photo, the finished result, beside all three steps.
 */
import { useEffect, useRef, useState } from 'react';
import { Photo } from '../../components/Photo/Photo';
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import { media, publicUrl } from '../../content/media';
import { createLogger } from '../../lib/logger';
import { usePrefersReducedMotion } from '../../lib/motion';
import { useProcessMoment } from './useProcessMoment';
import { useReturnToHeading } from './useReturnToHeading';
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
  const off = reduced ? 'reduced-motion' : fits ? null : 'short-screen';
  const told = useRef(false);
  useEffect(() => {
    if (!off || told.current) return;
    told.current = true;
    log.info('moment off, still layout', { reason: off });
  }, [off]);
  const { step, playing } = useProcessMoment(root, steps.length, live);
  useReturnToHeading(root, live);
  useSegmentPlayback(video, playing && !failed && step === 1);

  const poster = publicUrl(clip.poster!);
  const hasClip = live && !failed;
  // The stage's text alternative follows the picture in hand; the step 1 still shares the clip's (D23).
  const alts = [copy.alts.process, copy.alts.process, copy.alts.processSlice];
  const alt = alts[live ? step : 2]!;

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
          <div className="process__media" role="img" aria-label={alt}>
            <div className="process__film">
              <div className="process__framing">
                {live && (
                  <img
                    className="process__layer process__still"
                    src={poster}
                    alt=""
                    width={clip.width}
                    height={clip.height}
                    loading="lazy"
                  />
                )}
                {hasClip && (
                  <video
                    className="process__layer process__clip"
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
                                // The browser logs the failed request itself; ours is the consequence.
                                log.warn('video failed to load', {
                                  reason: 'no source could be loaded',
                                  src: file.src,
                                  networkState: video.current?.networkState,
                                });
                                setFailed(true);
                              }
                            : undefined
                        }
                      />
                    ))}
                  </video>
                )}
                <div className="process__layer process__slice">
                  <Photo id="process-slice" sizes="(max-width: 900px) 92vw, 540px" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
