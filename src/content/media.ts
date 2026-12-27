/** Typed view of public/media/manifest.json (written by scripts/media.mjs). */
import manifest from '../../public/media/manifest.json';

/** One processed picture or video. */
export interface MediaEntry {
  /** Original in input/ it was made from. */
  source: string;
  /** Alt text from docs/COPY.md. */
  alt: string;
  width: number;
  height: number;
  poster?: string;
  /** Key of the video's source and settings; see scripts/media/output.mjs. */
  made?: string;
  files: { src: string; type: string; width: number }[];
}

/** Ids of the processed media. */
export type MediaId = keyof typeof manifest;

/** All processed media by id. */
export const media: Record<MediaId, MediaEntry> = manifest;

/** Public URL of a file in public/, honouring the build's base path. */
export function publicUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}
