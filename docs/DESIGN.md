# Design system (WS0)

The values below come from the `design-taste-frontend` deal. The kit files in `public/assets/` are
loaded unedited; `src/styles/tokens.css` overrides their variables and `src/styles/global.css` holds
the project's own rules. Only `system.css` and `layout/layout.css` are copied, because the rest of
the kit includes stock photographs that DECISIONS D4 does not allow.

## Palette: limewash-ochre
The dealt options were green-mat-chocolate, olive-on-bone and limewash-ochre. Limewash-ochre was
taken because the photographs contain no green, while the ochre matches the wooden board and counter
and the cocoa ink matches the chocolate.

| Token | Value | Use |
| --- | --- | --- |
| `--p-bg` / `--p-surface` | `#f4efe5` / `#e7dfcf` | cream ground |
| `--p-ink` / `--p-muted` | `#29251e` / `#675e51` | text |
| `--p-accent`, `--p-action` | `#8c6418` | button, mark, focus ring |
| `--p-inv-bg` / `--p-inv-ink` | `#29251e` / `#f4efe5` | footer |

## Type
Suez One (display: the name, the headings, the kashrut lines; D35) and Assistant (text, buttons,
menu, and the phone number, because Suez One's figures are old-style), both self-hosted. The dealt pairings (Instrument, Bricolage, Mona) have no
Hebrew glyphs. Suez One has one weight, so display text is always 400, and only its Hebrew and Latin
subsets load. While it loads, `Suez One Fallback` (a local bold serif with matched width, ascent and
descent) holds its place. Hebrew takes no negative tracking. Sizes come from the kit's `--t-*` scale.

## Shape and buttons
Radius `soft`. Buttons `pill`; the chevron and the text-link arrow are mirrored to point left.
The brand mark is the `ring`.

## Layout
- Nav (`nav-split`, dealt again from `nav-mega`, which needs a menu panel this one-page site has no
  content for). One breakpoint, 900px (D17): above it one row of links, name, button; at and under it
  the name row and the links row, with the button in the bottom action bar. The name is in the DOM
  twice, one copy per layout, so focus order equals visual order without reordering.
- Keyboard activation of an anchor link jumps; a pointer click glides and any key, wheel or touch
  stops it (D17).
- Hero `hero--split`: text in the start column, photograph in the other. The dealt hero was
  `product`, which needs a wide photograph; every original is portrait and D4 forbids extending them.
- Media: the two packed-box pictures come from photo-03 and photo-02; photo-08 and photo-10 stay teal and
  dim under any grade, because of the dark table behind them.
- Footer `footer-dark`. Close: the `#closing` section followed by the footer (PLAN keeps them apart).

## Motion
The hero's 3D roll is the owner's own slice: cut face, outline and crust come from the photographs
(`scripts/media/roll.mjs`, DECISIONS D39); nothing on it is painted. Its pause button shows only under
keyboard focus.

Two springs (`--spring-soft`, `--spring-snappy`) generated from `src/lib/spring.ts`. The hero enters
once; headings reveal once (D6); buttons press. Lenis runs on the GSAP ticker. Reduced motion turns
all of it off. Moments dealt for WS2: `picture-develops` (film) and `photo-chapters`.

## Seams for later workstreams
- WS1: `src/sections/Hero/HeroVisual.tsx` (mount for the roll; the photo stays as fallback).
- WS2: `src/sections/Process`, `Coffee`. WS3: `Trust`, `Boxes`, `Closing`.
- `src/lib/lazyModule.ts` and `src/lib/arbiter.ts` for heavy code and the one-loud-motion rule.
- Unused processed media for them: `process` video, `coffee-*`, `rolls*`, `box`.

## Checks that cannot pass on this page
The taste gate and consistency checks have no right-to-left handling (no mention of `rtl` in their
scripts), so edge and split findings on a mirrored page are waived (DECISIONS D13) or reported. The `lines`
finding names only the whole page, so it cannot be waived per element and stays open. Findings about empty
or sparse sections are expected until WS2 and WS3 fill the stubs.
