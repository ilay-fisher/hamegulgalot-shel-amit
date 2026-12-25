/** A processed still from the media manifest as AVIF, WebP and JPEG at two widths. */
import { media, publicUrl, type MediaId } from '../../content/media';
import { createLogger } from '../../lib/logger';

const log = createLogger('photo');

/** Props for {@link Photo}. */
export interface PhotoProps {
  id: MediaId;
  /** The `sizes` attribute: how wide the picture is drawn. */
  sizes: string;
  /** True for the picture on the first screen: load eagerly, high priority. */
  priority?: boolean;
  className?: string;
}

/** Renders one manifest still with its alt text and intrinsic size (no layout shift). */
export function Photo({ id, sizes, priority = false, className }: PhotoProps) {
  const entry = media[id];
  const set = (type: string) =>
    entry.files
      .filter((f) => f.type === type)
      .map((f) => `${publicUrl(f.src)} ${f.width}w`)
      .join(', ');
  const fallback = entry.files.filter((f) => f.type === 'image/jpeg').at(-1)!;
  return (
    <picture>
      <source type="image/avif" srcSet={set('image/avif')} sizes={sizes} />
      <source type="image/webp" srcSet={set('image/webp')} sizes={sizes} />
      <img
        className={className}
        src={publicUrl(fallback.src)}
        srcSet={set('image/jpeg')}
        sizes={sizes}
        width={entry.width}
        height={entry.height}
        alt={entry.alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        onError={() => log.error('picture failed to load', { id })}
      />
    </picture>
  );
}
