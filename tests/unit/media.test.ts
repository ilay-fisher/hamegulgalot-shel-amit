// @vitest-environment node
/** The processed media: every manifest entry exists on disk, comes from input/ and has COPY.md alt text. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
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

  it('gives the top-down single boxes their own alt text', () => {
    for (const id of ['box-top', 'box-top-2']) {
      expect(manifest[id]!.alt, id).toBe('מגולגלות מסודרות בקופסה שקופה');
    }
  });

  it.each(['boxes-1', 'boxes-2'])('%s is as bright and warm as its neighbours', async (id) => {
    const mean = async (entry: string) => {
      const jpg = manifest[entry]!.files.filter((f) => f.type === 'image/jpeg').at(-1)!;
      const [r, g, b] = (await sharp(join(root, 'public', jpg.src)).stats()).channels;
      return {
        lum: 0.2126 * r!.mean + 0.7152 * g!.mean + 0.0722 * b!.mean,
        warmth: r!.mean / b!.mean,
      };
    };
    const [box, coffee] = await Promise.all([mean(id), mean('coffee-1')]);
    expect(box.lum).toBeGreaterThan(coffee.lum * 0.85);
    expect(box.warmth).toBeGreaterThan(1.4);
  });

  it('ships the video muted-ready as MP4 and WebM with a poster', () => {
    const v = manifest.process!;
    expect(v.files.map((f) => f.type).sort()).toEqual(['video/mp4', 'video/webm']);
    expect(v.poster).toMatch(/\.jpg$/);
  });
});
