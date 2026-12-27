# Requirements — המגולגלות של עמית

Source: the owner's kickoff message of 2026-12-25, 13 reference photos and 2 videos in `input/` (gitignored), and the kickoff answers recorded in `DECISIONS.md`.

Each requirement has testable acceptance criteria. `OPEN` marks a gap that only the owner can close.

## R1 — Hebrew, RTL, Israeli audience
- `<html lang="he" dir="rtl">`; every visible string is Hebrew and comes from `docs/COPY.md` word for word.
- Layout uses logical properties; no horizontal scroll at 1440, 1024, 768, 390 and 320 px.
- The phone number and any Latin run sit in a `dir="ltr"` island so digits do not reorder.
- Fonts are Hebrew-capable and self-hosted (no request to a font CDN).

## R2 — Brand and product
- The site name "המגולגלות של עמית" is the `h1` and the `<title>` starts with it.
- The first screen says what is sold (chocolate rolls with Kinder cream) and shows the product.
- Only real photos and video from `input/` are used, graded and cropped to one look (D4). No stock or AI images.

## R3 — Trust statement (exact wording)
- A dedicated section states: home preparation with strict hygiene; all raw ingredients are under בד״ץ supervision (D16), חלב ישראל; a kosher kitchen. The wording is the one in `docs/COPY.md` §3 and nothing stronger (no certificate, no supervising body named, no logo).
- The short form "מטבח כשר · כל חומרי הגלם בהשגחת בד״ץ · חלב ישראל" is visible on the first screen.

## R4 — WhatsApp call to action
- Every CTA links to `https://wa.me/972556644586?text=<prefilled Hebrew message from COPY.md>`, opens in a new tab with `rel="noopener"`.
- A CTA is visible on the first screen without scrolling at 1440×900 and 390×844.
- On screens ≤ 900 px a fixed bottom action bar keeps the CTA visible on every scroll position and the header shows no CTA; above 900 px the nav carries it (D17).
- Tap target ≥ 44 px; accessible name in Hebrew; clicking it logs a `cta_click` event through the logger (no PII).
- No price, box size, flavour list or delivery area appears anywhere (D3).

## R5 — 3D roll hero with crumbs
- A real-time three.js scene shows one rolled slice with a visible chocolate/cream spiral that matches the photos (dark cocoa outside, beige cream). The slice is the real one (D39): a long, uneven outline with one flatter side, taken from the owner's photo, and its spiral of about two turns.
- Crumbs float within a radius around the roll; they react to scroll or pointer.
- The roll enters once on load and rotates with scroll progress through the hero.
- Fallback: with `prefers-reduced-motion`, without WebGL, or on a context loss the hero shows a still (a graded real photo) and no canvas error reaches the console.
- The canvas is lazy-loaded, DPR capped at 2, paused when off screen; the three.js chunk is not in the entry bundle.

## R6 — Smooth scrolling and scroll animation
- Lenis smooth scroll driven by the GSAP ticker, ported from the portfolio (`lib/smoothScroll`), disabled under reduced motion.
- An anchor link activated from the keyboard jumps to its section at once, without the smooth scroll; a pointer click scrolls smoothly, and any key press or wheel/touch input during that scroll ends it where the visitor is (D17).
- Section reveals and one or two scroll "moments" follow `DECISIONS.md` D6 (restrained: headings and pictures, never every card).
- Movement animates only `transform` and `opacity`; no layout shift from animation (CLS < 0.05). Short hover and focus transitions of colour, background colour and border colour on controls are allowed.
- Under reduced motion nothing stays hidden and nothing moves.

## R7 — Sections
The page is a single page with these sections, in this order, with the copy of `docs/COPY.md`:
1. Hero (R5). 2. How a roll is made (the cream-spreading video, 3 steps). 3. Trust (R3). 4. Next to coffee (photos). 5. Packed boxes (photos). 6. Closing CTA. 7. Footer.

## R8 — Engineering quality
- Tests are written first: one failing test per criterion, committed as `test:`, then the code as `feat:`.
- `npm run ci` (clean install, lint, typecheck, unit, build, e2e) is green locally before any PR.
- e2e asserts zero console errors and no serious or critical axe violation on every page state.
- Each module has a header comment; each export has a doc comment.
- Logging only through `src/lib/logger`; ESLint `no-console` is on; no PII in logs.

## R9 — SEO, accessibility, performance
- Title, description, Open Graph image, favicon, `sitemap.xml`, `robots.txt`, a 404 page.
- Lighthouse ≥ 90 for performance, accessibility and SEO on the built site (mobile profile).
- Keyboard: skip link first, visible focus ring, all controls named.

## R10 — Process
- Work is split into workstreams (`PLAN.md`); each builder works on its own branch and opens a PR; a fresh verifier checks each PR; the manager merges.
- Shared documentation lives in `docs/`; `docs/STATUS.html` is updated after every event.

## Open items
- `OPEN-1` Owner confirms the assumed copy facts listed at the end of `docs/COPY.md`.
- `OPEN-2` Deploy to GitHub Pages needs the owner's go-ahead and a public repository (D5).
