# המגולגלות של עמית

[![CI](https://github.com/ilay-fisher/hamegulgalot-shel-amit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ilay-fisher/hamegulgalot-shel-amit/actions/workflows/ci.yml)

A one-page Hebrew website for home-made chocolate rolls filled with Kinder cream. The page shows the product with a real-time 3D roll, tells how it is made, states the kosher and hygiene promise, and invites the visitor to a WhatsApp conversation.

## Stack
React 19, Vite, TypeScript, plain CSS tokens, GSAP + ScrollTrigger, Lenis smooth scroll, three.js. Tests with Vitest, Playwright and axe.

## Run
```bash
npm install
npm run dev
```

## Test
```bash
npm run ci
```
`npm run ci` runs a clean install, lint, typecheck, unit tests, the production build and the end-to-end tests. GitHub Actions (`.github/workflows/ci.yml`) runs the same checks as parallel jobs on every pull request and every push to `main`, and its final job, `ci`, is green only when all the others succeeded.

The e2e suite serves the build on `E2E_PORT` (default 4173).

## Head, icons and search files
The build writes `robots.txt` and, when `VITE_SITE_URL` is set, `sitemap.xml`, and adds the social,
canonical and JSON-LD tags (`src/build/sitePlugin.ts`, `src/lib/siteMeta.ts`). `404.html` is the second
page of the build; `npm run preview` serves it for unknown paths, as GitHub Pages does. The favicon
and apple-touch-icon in `public/` are regenerated with `node scripts/brand-assets.mjs`, the social image
with `npm run media`.

## Media and screenshots
```bash
MEDIA_INPUT=/path/to/input npm run media      # originals -> public/media and public/og.jpg (needs ffmpeg)
npm run build && node scripts/shots.mjs       # evidence screenshots -> docs/evidence/ws0
```
The product pictures stand on one caramel ground, each roll cut out on its own (`docs/DECISIONS.md` D34,
D36). Everything is built in `.media-work/` and swapped into `public/` at the end. `scripts/media/compose.mjs`
builds each from the original and the committed masks in `scripts/media/masks/`, placed as listed in
`scripts/media/pictures.mjs`. To change an edge, edit the outline in `scripts/media/outlines.mjs` and run
`node scripts/media/make-masks.mjs` (Node and sharp only), then `npm run media` (also needs ffmpeg for
the video). The video is encoded again only when its source or settings change.

The 3D roll of the hero is made from the same originals (`scripts/media/roll.mjs`, DECISIONS D39): the cut
face of the held slice in `photo-01` (`public/media/roll-face.webp`), its traced outline
(`src/gl/rollOutline.ts`, generated) and a strip of crust from the standing slice in `photo-09` and `photo-11`
(`public/media/roll-crust.webp`). The two textures load with the lazy scene; if one fails, or the scene is not ready
within 20 seconds (`SCENE_TIME_LIMIT_MS`), the hero shows its still picture.

The design system (palette, type, hero, motion) is described in `docs/DESIGN.md`.

## Deploy
GitHub Pages, static build. Set `VITE_BASE=/hamegulgalot-shel-amit/` for the Pages build and
`VITE_SITE_URL` to the public address of the home page (with its path). Without `VITE_SITE_URL` the
build omits the canonical URL, `og:url` and the sitemap, and the social image URL has no domain, which
most link previews cannot use. The build stops if the path of `VITE_SITE_URL` is not `VITE_BASE`.

`npm run preview` needs the same `VITE_BASE` as the build it serves, or the subfolder build's files are
not found:
```bash
VITE_BASE=/hamegulgalot-shel-amit/ npm run build
VITE_BASE=/hamegulgalot-shel-amit/ npm run preview
```

Deployment needs the owner's approval.

## Folder map
```
docs/        requirements, decisions, plan, copy, status board, evidence screenshots
input/       original photos and videos from the owner (gitignored)
public/      processed media and static files
src/         application code (lib, components, sections, gl, styles, content)
tests/       unit and e2e tests
scripts/     ci and asset scripts
```

## How the work is organised
See `docs/PLAN.md` for the workstreams and `docs/STATUS.html` for the live status board.
