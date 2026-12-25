/**
 * The hero's picture. WS1 replaces the inside of this mount with the WebGL roll (DECISIONS D2) and
 * keeps the photograph below as the still fallback (reduced motion, no WebGL, context loss).
 */
import { Photo } from '../../components/Photo/Photo';

/** Static version: the graded photo of one slice. */
export function HeroVisual() {
  return (
    <div className="hero__media hero-visual" data-hero-visual="still">
      <Photo id="hero" priority sizes="(max-width: 1023px) 100vw, 640px" />
    </div>
  );
}
