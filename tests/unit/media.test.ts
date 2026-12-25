// @vitest-environment node
/** The processed media: every manifest entry exists on disk, comes from input/ and has COPY.md alt text. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Entry {
  alt: string;
  source: string;
  width: number;
  height: number;
  files: { src: string; type: string; width: number }[];
  poster?: string;
}

const root = process.cwd();
const manifest = JSON.parse(
  readFileSync(join(root, 'public/media/manifest.json'), 'utf8'),
) as Record<string, Entry>;
const md = readFileSync(join(root, 'docs/COPY.md'), 'utf8');

describe('public/media/manifest.json', () => {
  it('has the hero, the process video and the pictures later sections use', () => {
    for (const id of ['hero', 'glove', 'process', 'coffee-1', 'coffee-2', 'boxes-1', 'boxes-2']) {
      expect(manifest[id], id).toBeDefined();
    }
  });

  it.each(Object.entries(manifest))('%s: files exist, source is input/, alt is copy', (_id, e) => {
    expect(e.source).toMatch(/^input\/(photos|video)\/[\w.-]+$/);
    expect(md).toContain(`: \`${e.alt}\``);
    expect(e.width).toBeGreaterThan(0);
    expect(e.height).toBeGreaterThan(0);
    for (const f of e.files) expect(existsSync(join(root, 'public', f.src)), f.src).toBe(true);
    if (e.poster) expect(existsSync(join(root, 'public', e.poster))).toBe(true);
  });

  it('gives each still two widths in AVIF, WebP and JPEG', () => {
    for (const [id, e] of Object.entries(manifest)) {
      if (id === 'process') continue;
      for (const type of ['image/avif', 'image/webp', 'image/jpeg']) {
        expect(e.files.filter((f) => f.type === type), `${id} ${type}`).toHaveLength(2);
      }
    }
  });

  it('ships the video muted-ready as MP4 and WebM with a poster', () => {
    const v = manifest.process!;
    expect(v.files.map((f) => f.type).sort()).toEqual(['video/mp4', 'video/webm']);
    expect(v.poster).toMatch(/\.jpg$/);
  });
});
