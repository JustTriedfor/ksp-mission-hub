# Markup contract

The HTML/JS (written by the app author) uses exactly these classes and states. `css/app.css` styles them.
Anything not listed here is not guaranteed to exist.

## Global state
- `<html data-theme="dark|light">`: set by JS (dark by default, first visit follows `prefers-color-scheme`).
- `body.is-advanced`: advanced mode on. Shows every `.adv` section (they are `display:none` otherwise).
- `body.hide-answers`: (advanced mode only) every `.answer` is obscured until clicked; a clicked one gets `.answer.revealed`.
- `[hidden]` is used on inactive views. It must stay `display:none`.

## Shell
```
a.skip-link                                    (visible on focus only)
header.topbar
  .brand > svg.brand-mark + .brand-text > (.brand-name, .brand-sub)
  .clock[role=group]
    span.clock-label                            ("UT")
    .clock-field > label.clock-unit + input.clock-input     (×5: Y D h m s)
    select.select.select-sm                     (calendar)
  .topbar-actions
    .seg[role=group] > button.seg-btn[aria-pressed]          (Standard | Advanced)
    button.icon-btn[aria-pressed]               (hide answers, only in advanced mode)
    button.icon-btn                              (theme toggle)
.layout
  nav.rail[role=tablist][aria-orientation=vertical]
    button.rail-btn[role=tab][aria-selected] > svg.rail-icon + span.rail-label + span.rail-code
  main#main.main
    section.view[role=tabpanel]                 (one per tool; inactive ones have [hidden])
footer.footer
```
On narrow screens (< 760 px) the rail should become a horizontal, scrollable strip under the top bar.

## Inside a view
```
.view-head > .view-kicker + h1.view-title + p.view-desc
.grid  (+ .grid-2 | .grid-3 | .grid-side   where .grid-side = flexible main column + ~340 px side column)
  .panel (+ .panel-flush for edge-to-edge canvas/svg, .span-all to span every column)
    .panel-head > h2.panel-title + .panel-meta (optional, small right-aligned text)
    .panel-body
```

### Forms
```
.fields                              (responsive grid of fields)
  .field > label.field-label (> span.unit) + input.input | select.select
  .field.field-check > input.check[type=checkbox] + label
  .field.field-full                  (spans the whole row)
  p.field-hint
.actions > button.btn (+ .btn-primary | .btn-ghost | .btn-sm | .btn-danger)
.range-field > label + input.range[type=range] + output
```
Inputs can be `:disabled`.

### Results
```
.readouts > .readout (+ .is-key) > .readout-label + .readout-value.answer (> span.readout-unit) + .readout-sub
.table-wrap > table.table      th, td.num (numeric, right-aligned, tabular), tr.row-group, tr.row-total, td.muted
dl.kv > dt + dd                (dd numeric, right-aligned; .kv-sep on a dt and its dd draws a rule above)
p.note, p.note.note-warn, span.badge, span.badge-approx
.mono .muted .ok .warn .bad .sr-only
```

### Visualisations
```
.viz (position:relative) > canvas.viz-canvas + .tooltip (absolutely positioned by JS, toggled with [hidden])
.scale > span.scale-min + .scale-bar (gradient set inline) + span.scale-max
svg.dvmap > text.dvmap-caption, line.dvlink,
            g.dvnode (+ .is-start | .is-selected) > rect.dvnode-box, circle.dvnode-dot,
            text.dvnode-name, text.dvnode-value, text.dvnode-sub
            (box stroke + value fill colour are set inline by JS from a colour-blind-safe viridis ramp)
```
Canvas drawings read these CSS custom properties from `:root` at draw time, so every theme must define them:
`--plot-bg --plot-grid --plot-axis --plot-text --orbit-line --accent --accent-2 --ok --warn --danger --text --text-dim`

### Rocket stages
```
.stages > .stage > .stage-head > (span.stage-title, span.stage-tag, button.btn.btn-sm.btn-ghost)
                 > .stage-body > .fields + dl.kv.stage-out
```

### Advanced mode (equations)
```
section.adv > .adv-head > h2.adv-title + p.adv-sub
            > .adv-grid > ol.eqs > li.eq > .eq-head > (span.eq-num, span.eq-name)
                                         > .eq-body          (KaTeX display math inside)
                                         > p.eq-note
                        > .adv-side > h3.adv-h3
                                    > .table-wrap > table.table.values   (Symbol | Value | Unit)
                                    > dl.glossary > div.gloss > dt (KaTeX symbol) + dd > span.gloss-def + span.gloss-unit
```
KaTeX output (`.katex`, `.katex-display`) must inherit `--text` and must scroll horizontally rather than overflow its panel.
