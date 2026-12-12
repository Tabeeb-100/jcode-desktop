# Design System v2 — Jcode Desktop

Owner: Design System Lead (Agent 2/10). Files owned here: `renderer/tokens-v2.css`, this doc.
Source of truth read (not edited): `renderer/styles.css` (lines 1-77 tokens), `renderer/stage.css` (always-dark stage hexes), `renderer/index.html` (theme boot script + link order).

## Drop-in for root

Add exactly one line after the existing two links. No other file changes required for adoption:

```html
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="stage.css">
<link rel="stylesheet" href="tokens-v2.css"><!-- NEW: must stay last -->
```

Why last: legacy aliases at the end of `tokens-v2.css` override `styles.css` `:root` by source order, and `var(--v2-*)` resolution picks the winning theme block regardless of order.

## Contract

- Canonical tokens are `--v2-*`. New CSS/code uses only these. Legacy names (`--clay`, `--bg`, `--text-700`, ...) exist solely so shipped `styles.css`/`stage.css` adopt v2 values with zero edits. Do not write new rules against legacy names.
- Theme switching: `document.documentElement.dataset.theme = 'dark'|'light'` (already done by the `index.html` boot script from `settings.theme` + `prefers-color-scheme`). With no attribute, the `@media (prefers-color-scheme:dark)` auto block applies. Explicit attribute always wins over media query.
- `color-scheme: light|dark` is set per theme so native controls, scrollbars, and form widgets follow.
- The stage column stays always-dark in both themes. Use `--v2-stage-*` there, never `--v2-bg`/`--v2-surface-*`.

## Token map (shipped value -> v2)

| Role | Light | Dark | v2 token |
|---|---|---|---|
| App bg | `#faf9f5` | `#1f1f1e` | `--v2-bg` |
| Sidebar/base | `#f5f4ed` | `#1a1a19` | `--v2-surface-base`, `--v2-surface-sidebar` |
| Raised | `#fffdf8` | `#2a2a28` | `--v2-surface-raised` |
| Overlay/card/popover | `#ffffff` | `#2c2c2a` | `--v2-surface-overlay`, `--v2-surface-popover` |
| Text primary | `#0b0b0b` | `#f5f2ea` | `--v2-text-primary` |
| Text strong (legacy `--text-800`) | `#202020` | `#ece8df` | `--v2-text-strong` |
| Text secondary | `#383838` | `#d6d0c3` | `--v2-text-secondary` |
| Text tertiary | `#515151` | `#b8b2a4` | `--v2-text-tertiary` |
| Text muted | `#6b6b6b` | `#9c9688` | `--v2-text-muted` |
| Text faint/placeholder | `#878787` | `#8a8578` | `--v2-text-faint`, `--v2-text-placeholder` |
| Accent (clay) | `#d97757` / hover `#c6613f` / pressed `#ba5b3c` | same | `--v2-accent`, `--v2-accent-hover`, `--v2-accent-pressed` |
| Primary action | bg `#0b0b0b`, fg `#fff` | bg `#f5f2ea`, fg `#1a1a19` | `--v2-primary-bg/-fg/-hover/-pressed` |
| Border | `rgba(11,11,11,.12)`, strong `.20`, subtle `.08` | white `.13/.24/.09` | `--v2-border`, `--v2-border-strong`, `--v2-border-subtle` |
| Danger | `#b3261e`, fg `#8a1f1a`, bg `rgba(179,38,30,.06)` | `#ff8a80` / `#ffb4ab` / `rgba(255,110,100,.08)` | `--v2-danger*` |
| Success | `#1a7f37` | `#7ee2a0` | `--v2-success` |
| Code | bg `#1f1e1a`, fg `#f3ead9` | bg `#171512` | `--v2-code-bg/-fg`, `--v2-code-inline-bg`, `--v2-tool-body-bg` |
| Backdrop | `rgba(20,18,12,.42)` | `rgba(0,0,0,.55)` | `--v2-backdrop` |
| Toast | `#202020`/`#f5f2ea` | inverted | `--v2-toast-bg/-fg` |
| Stage | `#0a0e16` bg, `#0d1320` card, `#e8edf5` fg, glow blue `rgba(56,130,246,.12)` | (always dark) | `--v2-stage-bg/-card/-fg/-border/-fill/-glow-*` |

Shadows preserve shipped values: `sm` ring+1px, `md` 4/16, `lg` 12/32, plus new `xl` 18/50 (stage-depth) and `accent` clay glow. Radius: xs 5, sm 6, base 8 (`.5rem`), md 10, lg 14 (`.875rem`), xl 18, 2xl 20 (stage wrap), full 999.

## Typography and spacing scale

Fonts (unchanged stacks, tokenized): `--v2-font-sans` (UI/body), `--v2-font-serif` (assistant prose, empty-state hero), `--v2-font-mono` (code, tool names, kbd, cwd).

| Token | Size | Use |
|---|---|---|
| `--v2-font-size-caption` | 11px | side labels (uppercase, `.06em`), meta, hints |
| `--v2-font-size-caption-2` | 11.5px | secondary meta, composer foot |
| `--v2-font-size-sm` | 12.5px | tool status, field labels |
| `--v2-font-size-body-sm` | 13.5px | menu items, conversation rows |
| `--v2-font-size-md` | 14px | nav items, buttons, modal body |
| `--v2-font-size-body` | 15px | app base body text |
| `--v2-font-size-prose` | 16.5px / 1.62 | assistant prose (`--v2-line-height-relaxed`) |
| `--v2-font-size-lg` | 18px | modal headings |
| `--v2-font-size-xl` | 24px | section heroes |
| `--v2-font-size-display` | 30px | empty-state h1 |

Line heights: tight 1.25, snug 1.35, normal 1.5, relaxed 1.62. Weights keep shipped fractional values (regular 435, medium 520, semibold 580, bold 650) because the loaded faces are variable and existing UI was tuned on them; new UI should snap to these four steps, not invent values.

Spacing is a 4pt scale, `--v2-space-1` (4px) through `--v2-space-20` (80px): 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80. Layout tokens: `--v2-sidebar-w:216px` (196px under 760px in styles.css), `--v2-chat-max-w`/`--v2-prose-max-w:640px`, control heights 28/32/36px, icon button 30px. Z-index: popover 200, popover-top 210 (slash pop), modal 300, toast 400.

## Focus, motion, scrollbars, accessibility

- Focus: `:focus-visible` gets a 2px `--v2-focus-ring-color` outline at 2px offset plus `--v2-focus-ring` halo (`0 0 0 3px rgba(217,119,87,.18)` light, `.32` dark, matching `.field:focus`). `.v2-focusable` opts a control into the ring on `:focus` too. Never strip outline without this replacement.
- Reduced motion: `@media (prefers-reduced-motion: reduce)` zeroes `--v2-duration-*` and near-zeroes animation/transition durations globally; `scroll-behavior:auto`. In-app equivalent hook: `:root[data-motion="reduced"]` (same treatment). Root can wire a settings toggle to that attribute.
- Scrollbars: 10px webkit thumb (`--v2-scrollbar-thumb`, hover `--v2-scrollbar-thumb-hover`, 2px transparent border with padding-box clipping, 99px radius) plus Firefox `scrollbar-width:thin` on `*`. `.v2-scroll` adds `scrollbar-gutter:stable` to stop layout shift.
- Forced colors (Windows High Contrast): focus uses `Highlight`, overlay/stage surfaces get a `CanvasText` border, scrollbar thumb uses `ButtonText`.
- Utilities (prefixed, opt-in only): `.v2-surface-{base,raised,overlay,stage}`, `.v2-text-{primary,secondary,muted,faint,accent}`, `.v2-radius{-lg}`, `.v2-shadow-{sm,md,lg}`, `.v2-font-{sans,serif,mono}`, `.v2-caption`, `.v2-sr-only`, `.v2-scroll`, `.v2-focusable`.

## Rules for other agents

1. New CSS: reference `--v2-*` tokens only. No raw hex outside stage canvas JS, no new legacy aliases.
2. New colors go in as primitive + semantic pair if theme-dependent; stage-only colors use `--v2-stage-*` and stay theme-independent.
3. Spacing/padding/margin in new layout CSS: use `--v2-space-*`. Font sizes: use `--v2-font-size-*`. Durations: `--v2-duration-{fast,normal,slow}` with `--v2-easing-*`.
4. Do not edit the legacy alias block to add new names; that block only shrinks as components migrate.
5. Known accepted deltas vs shipped styles.css: `--text-600` now maps to tertiary `#515151` (was `#515151` as well in light; in dark shipped was `#b8b2a4`, identical), `--text-500` maps to muted `#6b6b6b`/`#9c9688` (identical to shipped). No visual change intended; `--v2-text-strong` preserves shipped `--text-800` exactly, and `--text-700` stays on the secondary step because `body` uses it.

## Verification

Static checks run by Design System Lead: brace balance, token reference resolution (every `var(--v2-*)` alias target defined), presence of shipped palette values, no duplicate `--text-700`. Visual verification requires root linking `tokens-v2.css` last and reloading in light, dark, and system themes, plus reduced-motion emulation.
