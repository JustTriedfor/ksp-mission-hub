# KSP Mission Hub: design spec

Implemented in `css/app.css` against the class contract in `design/MARKUP.md`.

## Principles
1. **Console, not cockpit.** A flight-dynamics station: flat surfaces, hairline rules, small radii (2 to 4 px), no glow, no scanlines, no gradients except data ramps.
2. **Numbers first.** Every computed value is in IBM Plex Mono with tabular figures, so columns line up and digits do not jitter as inputs change.
3. **Two accents, each with one job.** Sky blue = interactive, selection and primary data. Amber = key results and the transfer trajectory. Green / yellow / red are status only.
4. **State never by colour alone.** Selection and pressed states also get a bar (rail, segmented control, icon buttons), a weight change, a stroke change (Δv map) or a text label (`CAUTION`, `ADV`, `reveal`).
5. **Notation is sacred.** Nothing is `text-transform`ed, because uppercasing turns Δv into ΔV and km into KM. Where a label should look uppercase (the view kicker, stage titles), write it in uppercase in the HTML.

## Type
Families: **IBM Plex Sans** (UI) and **IBM Plex Mono** (numbers, units, codes). Five files: Sans 400/500/600, Mono 400/500. There is no 700, so bold is mapped to 600 to avoid faux bold.

| Token | Size | Use |
|---|---|---|
| `--fs-micro` | 11 px | units, codes, kicker, badges (mono, tracked +0.04 to 0.12 em) |
| `--fs-xs` | 12 px | readout labels, table headers, meta, footer |
| `--fs-sm` | 13 px | field labels, tables, kv lists, notes |
| `--fs-md` | 14 px | body, controls, rail |
| `--fs-lg` | 16 px | advanced-section title |
| `--fs-xl` | 22 px | readout values (mono 500) |
| `--fs-2xl` | 24 px | view title (20 px under 760 px) |

All sizes are in rem, so they follow the user's browser font size.
The latin subset has no Greek. Δ, μ, θ fall back per glyph to the system UI font (Segoe UI, SF, Roboto all have them).

## Spacing and shape
4-based scale: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24, `--s6` 32, `--s7` 48 px.
Panel padding is 16 px (12 px under 520 px). Grid gap is 16 px. Readout gap is 8 px. Radii: `--r-sm` 2 px (controls, tiles), `--r` 4 px (panels). Controls are `--control-h` 40 px tall.

## Colour tokens (WCAG 2.x ratios, computed with the relative-luminance formula)
Text needs 4.5:1 and UI boundaries / graphics need 3:1. Every pair below was checked in a script; all pass.

| Token | Dark | Light | Checked against | Worst ratio D / L |
|---|---|---|---|---|
| `--bg` | `#0a0d12` | `#eef1f5` | | |
| `--surface` | `#10151c` | `#ffffff` | | |
| `--surface-2` | `#151b24` | `#f5f7fa` | | |
| `--surface-3` | `#1c2430` | `#e8edf3` | (hover) | |
| `--field-bg` | `#0b0f15` | `#ffffff` | | |
| `--text` | `#e4e9f0` | `#121821` | every surface, tint, plot-bg | 12.07 / 15.01 |
| `--text-dim` | `#9ba7b8` | `#4c5868` | every surface, accent-tint, warn-tint, plot-bg (also placeholders) | 6.04 / 6.14 |
| `--accent` | `#5fb8f5` | `#0a64ad` | bg, surfaces, accent-tint | 6.77 / 5.18 |
| `--on-accent` | `#04111c` | `#ffffff` | accent, accent-hover | 8.77 / 6.11 |
| `--accent-2` | `#f5a54a` | `#a65300` | bg, surfaces, own tint | 7.77 / 4.80 |
| `--ok` | `#4cc38a` | `#17773f` | bg, surfaces, own tint | 7.20 / 4.93 |
| `--warn` | `#e6c045` | `#856000` | bg, surfaces, own tint | 8.86 / 5.05 |
| `--danger` | `#ff7a7a` | `#b8232b` | bg, surfaces, own tint | 6.68 / 5.34 |
| `--on-danger` | `#1a0406` | `#ffffff` | danger | 7.82 / 6.34 |
| `--field-border` | `#606c7f` | `#7a8696` | surfaces, field-bg (3:1 boundary) | 3.25 / 3.26 |
| `--focus` | `#8fd2ff` | `#0a64ad` | bg, surfaces, accent-tint (3:1) | 9.00 / 5.18 |
| `--line`, `--line-strong` | `#222b37`, `#303b4a` | `#dde3ea`, `#c6cfd9` | decorative rules only | n/a |
| tints `--accent-tint` `--accent-2-tint` `--ok-tint` `--warn-tint` `--danger-tint` | `#132a3d` `#2c2112` `#10261c` `#29240f` `#2e1618` | `#e1eefa` `#fbefe2` `#e5f4ea` `#faf1d6` `#fbe7e7` | backgrounds behind text | |

**Canvas palette** (read from `:root` at draw time, all hex):

| Token | Dark | Light | Note |
|---|---|---|---|
| `--plot-bg` | `#080b10` | `#fbfcfd` | |
| `--plot-grid` | `#161d27` | `#e8ecf1` | decorative, deliberately faint |
| `--plot-axis` | `#5d6a7c` | `#7d8898` | 3.58 / 3.50 on plot-bg |
| `--plot-text` | `#a3afbf` | `#4c5868` | 8.86 / 7.04 on plot-bg |
| `--orbit-line` | `#56667b` | `#838e9f` | 3.36 / 3.23 on plot-bg |
| accent, accent-2, ok, warn, danger | as above | as above | all at least 5.3:1 on plot-bg |

Suggested canvas mapping: origin body and craft = `--accent`; transfer orbit, best-window marker = `--accent-2`; destination = `--ok`; pinned porkchop cell = `--danger` ring (also a different marker shape); labels = `--plot-text` at 12 to 13 px in the sans stack.

**Viridis on the Δv map.** Ramp colours as text fail in at least one theme (`#440154` is 1.14:1 on dark, `#fde725` is 1.18:1 on light), so `.dvnode-value` is forced to `--text` and the ramp lives on the box stroke (plus the scale bar). Dark-end strokes are low contrast on the dark theme, but the number carries the information, so the colour is supplementary.

`prefers-contrast: more` brightens `--text-dim`, `--line*` and `--field-border` in both themes.

## Layout
- Shell: top bar, then rail (14 rem, 12.5 rem under 1100 px) + main, then footer. Main is a size container (`container-name: main`), so grids respond to the space actually available, not to the viewport.
- The top bar is sticky only at 1280 px or wider and 720 px or taller (one 56 px row). At 200% zoom it scrolls away, so it never eats the viewport. `scroll-padding-top` keeps focused fields clear of sticky chrome (WCAG 2.4.11).
- Under 760 px the rail becomes a horizontal, scrollable strip (48 px tabs, bottom bar for the selection, codes hidden). It is sticky only if the viewport is at least 520 px tall.
- `.grid-2`: 2 columns from 720 px of main width. `.grid-3`: 2 from 720 px, 3 from 1080 px. `.grid-side`: main + 340 px from 1080 px. `.adv-grid`: + 340 px from 1000 px. `.stage-body` splits from 760 px.
- Under 520 px the UT clock becomes a 5-column grid with the calendar select on its own row.

## Components
- **Panel:** 1 px hairline, 4 px radius. The head carries a 2 px accent tick, a 13 px title and mono meta on the right. `.panel-flush` removes body padding. Its `.scale` gets its own padded strip.
- **Readout:** tile on `--surface-2`. `.is-key` adds a 3 px amber left bar and amber value (bar + colour).
- **Hidden answers** (`.is-advanced.hide-answers .answer:not(.revealed)`): hatch pattern + dashed outline + "reveal" text (hidden from AT with `content: "reveal" / ""`). The JS should make `.answer` focusable/clickable and set its accessible name.
- **Tables:** header rule in `--field-border`, row hairlines, `td.num` right-aligned mono, `row-group` in accent, `row-total` with an accounting double rule.
- **Buttons:** default (bordered), primary (accent fill), ghost (accent text), danger (red outline; red fill if combined with primary), sm (32 px). Disabled = dashed border + dim text, no opacity tricks.
- **Inputs:** mono, tabular. Selects get a CSS-drawn chevron that follows the theme. Checkboxes are native, 18 px, `accent-color`, with the label padded to a 40 px target.
- **Δv map:** `.is-start` = dashed stroke; `.is-selected` = 3.5 px stroke + tinted fill + underlined name; focus = focus-colour stroke.
- **Advanced section:** amber top rule + `ADV` tag. Equations sit on the left, values and glossary on the right. KaTeX inherits colour, renders at 1.1 em, is left-aligned and scrolls horizontally inside `.katex-display`.

## Accessibility checklist
- Contrast: see the table. Placeholders use `--text-dim` at `opacity: 1`.
- Focus: a global 2 px `--focus` ring with a 2 px offset. It is inset on rail/segmented buttons and drawn on `.clock-field` for the clock inputs.
- Targets: controls 40 px; rail 44 px (strip 48 px); `.btn-sm` 32 px; the checkbox label extends its target to 40 px.
- Reflow: tested down to 360 px wide. Tables, equations and the Δv map scroll horizontally inside their panel. The page itself never scrolls sideways.
- `prefers-reduced-motion`: transitions (120 ms, colour only) and animations are cut to near zero.
- `forced-colors`: selection bars use borders (they survive High Contrast) and are re-coloured to `Highlight`. Plots keep their colours (`forced-color-adjust: none`).
- `.sr-only` and `.skip-link` (slides in on focus) are provided. `[hidden]` is always `display: none !important`.
- Print: light palette, no rail/actions/tooltips, answers revealed, panels avoid page breaks, external link URLs printed.

## Brand mark (paste into `.brand-mark`, 32 × 32)
Uses `currentColor` (= `--accent`) plus `--accent-2` via inline `style`, so it follows the theme.
```html
<svg class="brand-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false">
  <g transform="rotate(-20 16 16)" fill="none" stroke-linecap="round">
    <circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="1.5" opacity=".5"/>
    <circle cx="16" cy="16" r="6.5" stroke="currentColor" stroke-width="1.75"/>
    <path d="M9.5 16A9.75 9.2 0 0 1 29 16" style="stroke:var(--accent-2)" stroke-width="2.25"/>
    <circle cx="16" cy="16" r="2.5" fill="currentColor" stroke="none"/>
    <circle cx="29" cy="16" r="2.5" style="fill:var(--accent-2)" stroke="none"/>
  </g>
</svg>
```
App icon: `design/icon.svg` (512 × 512). It shows the same Hohmann motif: an inner orbit in blue, an outer orbit in slate, and the amber transfer half-ellipse with the central body at its focus, on a rounded dark tile. It is legible at 32 px. For a maskable PWA icon, export it with the artwork scaled to 80% so the arrival dot stays inside the safe zone.
