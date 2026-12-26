/** How a roll is made (R7 §2): copy, the live scroll moment's markup, and the still states. */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import { media, publicUrl } from '../../content/media';
import { ScrollTrigger } from '../../lib/gsap';
import { setLogLevel } from '../../lib/logger';
import { Process } from './Process';

/** matchMedia that answers true for the queries containing `matching`. */
function stubMedia(matching?: string) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching !== undefined && query.includes(matching),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
}

const section = () => document.getElementById('process')!;

describe('Process', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the anchor seam: id, tabindex and the h2 first', () => {
    stubMedia();
    render(<Process />);
    expect(section()).toHaveAttribute('tabindex', '-1');
    expect(screen.getAllByRole('heading')[0]!.tagName).toBe('H2');
  });

  it('shows the three steps of COPY.md in order', () => {
    stubMedia();
    render(<Process />);
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('h3')!.textContent)).toEqual(
      copy.process.steps.map((s) => s.title),
    );
    expect(items.map((li) => li.querySelector('p')!.textContent)).toEqual(
      copy.process.steps.map((s) => s.text),
    );
  });

  it('with motion it starts on step 1 with a muted inline video and its poster', () => {
    stubMedia();
    render(<Process />);
    expect(section()).toHaveAttribute('data-step', '1');
    const video = section().querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('playsinline');
    expect(video).toHaveAttribute('poster', publicUrl(media.process.poster!));
    expect(video).not.toHaveAttribute('autoplay');
    expect(video).not.toHaveAttribute('loop');
    expect(screen.getByRole('img', { name: copy.alts.process })).toBeInTheDocument();
    expect(section().querySelector('.process__still')).toHaveAttribute(
      'src',
      publicUrl(media.process.poster!),
    );
    expect(section().querySelector('.process__slice img')).toHaveAttribute(
      'src',
      expect.stringContaining('process-slice'),
    );
  });

  it.each([
    ['reduced motion', 'prefers-reduced-motion'],
    ['a screen too short to hold the stage', 'max-height'],
  ])('under %s shows the sliced log and every step, with no video', (_, query) => {
    stubMedia(query);
    render(<Process />);
    expect(section().querySelector('video')).toBeNull();
    // The photo inside carries the same alt; the stage wrapper is the one picture announced.
    const picture = section().querySelector('.process__media')!;
    expect(picture).toHaveAttribute('role', 'img');
    expect(picture).toHaveAttribute('aria-label', copy.alts.processSlice);
    const images = picture.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute('src', expect.stringContaining('process-slice'));
    expect(images[0]).toHaveAttribute('alt', copy.alts.processSlice);
    expect(section()).not.toHaveAttribute('data-step');
    for (const li of screen.getAllByRole('listitem')) expect(li).not.toHaveAttribute('data-active');
  });

  it('keeps the still and warns, with the reason, when the video cannot load', () => {
    stubMedia();
    setLogLevel('warn');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Process />);
    fireEvent.error(section().querySelector('source:last-of-type')!);
    expect(section().querySelector('video')).toBeNull();
    expect(section().querySelector('.process__still')).toBeInTheDocument();
    expect(section().querySelector('.process__slice')).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      '[megulgalot:process]',
      'video failed to load',
      expect.objectContaining({ reason: expect.any(String) }),
    );
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ['reduced-motion', 'prefers-reduced-motion'],
    ['short-screen', 'max-height'],
  ])('logs once why the moment is off: %s', (reason, query) => {
    stubMedia(query);
    setLogLevel('info');
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const view = render(<Process />);
    view.rerender(<Process />);
    const calls = info.mock.calls.filter((c) => c[1] === 'moment off, still layout');
    expect(calls).toEqual([['[megulgalot:process]', 'moment off, still layout', { reason }]]);
  });

  it('leaves no ScrollTrigger behind after unmount', () => {
    stubMedia();
    const view = render(<Process />);
    expect(ScrollTrigger.getAll().length).toBeGreaterThan(0);
    view.unmount();
    expect(ScrollTrigger.getAll()).toHaveLength(0);
  });
});
