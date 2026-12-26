# hamegulgalot-shel-amit — project rules

One-page Hebrew (RTL) marketing site for home-made chocolate rolls with Kinder cream, "המגולגלות של עמית". Single action: open a WhatsApp chat with 055-6644586.

Global rules: `~/.claude/CLAUDE.md` and `~/Documents/claude_sites/CLAUDE.md`. This file adds the project specifics.

## Stack (DECISIONS D8, D10)
- React 19, Vite, TypeScript, plain CSS with tokens. No Tailwind, no framer-motion, no react-three-fiber.
- Motion: `gsap` + ScrollTrigger, `@gsap/react`, `lenis`, `three`.
- Tests: Vitest + Testing Library, Playwright (chromium) + `@axe-core/playwright`.
- Node 24, npm.

## Commands
- `npm run dev -- --port <3000+WS#>` — dev server (each workstream has its own port, see `docs/PLAN.md`).
- `npm run ci` — clean install, lint, typecheck, unit, build, e2e. The same checks run on GitHub Actions for every PR and every push to `main` (D26, replaces the workspace "local CI only" rule). Red = no merge.
- `npm run build` / `npm run preview` — production build; motion is always checked on the production build.

## Hard rules
- Hebrew text only from `docs/COPY.md`, word for word. Never invent prices, reviews, claims or certificates.
- Trust wording is exactly R3; nothing stronger.
- Images: only files derived from `input/` (gitignored originals). Processed assets live in `public/media/`.
- Logging only through `src/lib/logger`; `no-console` lint is on.
- Animate only `transform` and `opacity`; two springs only; one loud motion at a time; reduced motion shows everything at rest.
- Scroll reveals only as DECISIONS D6 allows.
- Git identity is the GitHub no-reply address (D11). Do not commit `input/`, `.env`, build output or stray local files.
- `main` changes only through merged PRs. Builders never merge.

## Reference code (read, port, do not reinvent)
- `/Users/ilayfisher/Documents/ilay-fisher-portfolio` — `docs/ANIMATION_GUIDE.md`, `src/lib/*`, `src/components/Reveal`, `src/styles/tokens.css`, `playwright.config.ts`, `scripts/e2e.mjs`.
- `/Users/ilayfisher/StudioProjects/surf_site` — Hebrew `dir` handling, `src/motion/arbiter.ts`.

## Docs
`docs/REQUIREMENTS.md` · `docs/DECISIONS.md` · `docs/PLAN.md` · `docs/COPY.md` · `docs/STATUS.html` · `docs/evidence/<ws>/`.
