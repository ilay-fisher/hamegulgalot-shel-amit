# Plan — המגולגלות של עמית

The site is one Hebrew page. The work is split so that parallel builders never touch the same files. Each builder is an Opus subagent on its own branch and worktree, writes tests first, and opens a PR. A fresh verifier checks each PR. The manager reviews screenshots and merges.

## Flow

```
WS0 Foundation ──► Design checkpoint (owner sees desktop + mobile hero)
                         │
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
   WS1 3D roll      WS2 Story        WS3 Trust + close
   (hero scene)     (process,        (trust, boxes,
                     coffee)          closing, footer)
        └────────────────┼────────────────┘
                         ▼
                WS4 Polish + gates ──► Full-site verification ──► Deploy (ask first)
```

## Workstreams

| WS | Name | Branch | Port | Owns (only these files) | Requirements | Depends on |
|---|---|---|---|---|---|---|
| WS0 | Foundation | `feat/ws0-foundation` | 3000 | everything at scaffold time: config, `src/lib/**`, `src/styles/**`, `src/components/{Shell,Nav,Footer,WhatsAppCta,ActionBar,Reveal}/**`, `src/content/copy.ts`, `src/sections/Hero/**` (static hero with photo), section stubs, `scripts/**`, `tests/**`, `public/media/**` | R1, R2, R4, R6 (smooth scroll), R8, base of R9 | — |
| WS1 | 3D roll hero | `feat/ws1-roll-3d` | 3001 | `src/sections/Hero/**`, `src/gl/**`, `tests/e2e/hero*.spec.ts` | R5 | WS0 |
| WS2 | Story sections | `feat/ws2-story` | 3002 | `src/sections/{Process,Coffee}/**`, their tests | R6 (moments), R7 §2 §4 | WS0 |
| WS3 | Trust and close | `feat/ws3-trust-close` | 3003 | `src/sections/{Trust,Boxes,Closing}/**`, their tests | R3, R7 §3 §5 §6 | WS0 |
| WS4 | Polish and gates | `feat/ws4-polish` | 3004 | `index.html` head, `public/{robots.txt,sitemap.xml,404.html,favicon*}`, OG image, taste gate waivers, Lighthouse fixes anywhere (after WS1–3 merge) | R9, final R8 | WS1–3 |

Shared files belong to WS0: `src/styles/{tokens,global}.css`, `src/content/{copy,media}.ts`, `src/App.tsx`, `src/main.tsx`, `index.html`, `src/components/**` (Nav, Footer, Photo, WhatsAppCta, ActionBar, Reveal, Shell), `public/assets/**` (the design kit, never edited), `public/media/**`, `scripts/**`, `docs/DESIGN.md`. Each section keeps its own styles in its own folder (`src/sections/<Name>/<Name>.css`), so a section builder never needs the shared CSS. After WS0 merges, a change to them needs a manager-approved PR; a builder who needs one stops and reports.

## Rules every builder follows
1. Read first: `CLAUDE.md`, `docs/DECISIONS.md`, `docs/REQUIREMENTS.md`, `docs/COPY.md`, and the portfolio's `docs/ANIMATION_GUIDE.md`.
2. Tests first (`test:` commit), then code (`feat:` commit). Done means `npm run ci` is green locally.
3. Header comment per module, doc comment per export, logs through `src/lib/logger`.
4. Screenshots at 1440 and 390 of every changed state go to `docs/evidence/<ws>/`, and the builder looks at them.
5. Hebrew strings come only from `docs/COPY.md`.
6. Push, open a PR against `main`, never merge.

## Design checkpoint
After WS0 merges, the owner gets desktop and mobile screenshots of the hero and the shell (palette, type, CTA). WS1–WS3 start after approval or adjustment.

## Verification
Each PR gets a fresh verifier that knows only the PR number, the requirement IDs and the run commands. The same item failing two rounds stops the loop for a decision.
