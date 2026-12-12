# Layout shell v2 — Agent 3 integration notes

Owns only: `renderer/layout-v2.css` (new) + this doc. No existing files edited.
Root integration is copy-paste; two paths below (A = minimal, B = full rename).

## Current structure observed (renderer/index.html)

```
body
  .app#app                       (flex, 100vh)
    aside.sidebar                (--sidebar-w:216px; .app.sidebar-collapsed hides via margin)
      .titlebar-drag / .side-head (#collapseBtn) / #newChatBtn
      .nav-item #navChats/#navProjects/#navTerminal
      .side-label + .conv-list#convList
      .side-foot (#userRow, #navSettings)
    main.main
      .topbar                    (52px; #expandBtn #titleBtn .tb-actions #stageToggleBtn #themeBtn #moreBtn .win-btns)
      .stage-split
        section.chat-col
          .scroll#scroll > .scroll-inner#scrollInner   (max-width:640px)
          .composer-wrap > .composer (#composerInput, .composer-bar, #composerFoot)
        section.stage-col#stageCol                      (right slot today)
          .stage-art / .stage-head / .stage-wrap#stageWrap (canvas#stageCanvas, .stage-hud, #inspector, .spark-card, #agentCard)
          .feed (#feedList)
  #menuRoot #modalRoot .toast#toast
```
Legacy tokens live in `styles.css :root` (`--sidebar-w`, `--bg`, `--surface-*`, `--text-*`, `--border-line`, clay). v2 reuses them with fallbacks, so dark theme (`:root[data-theme="dark"]`) keeps working untouched.

## File to load

```html
<!-- after styles.css and stage.css, in <head> -->
<link rel="stylesheet" href="layout-v2.css">
```
Inert until a root element has `.v2-shell`. All new classes are `v2-` prefixed; legacy selectors are only restyled under `.v2-shell`.

## State classes (toggle on the shell root, e.g. `#app`)

| Class | Effect | JS hook suggestion |
|---|---|---|
| `v2-shell` | enables grid + geometry | add once at startup |
| `v2-shell--sidebar-collapsed` | 264px -> 68px rail, labels hidden, icons centered | `#collapseBtn` / `#expandBtn` toggle; keep legacy `sidebar-collapsed` toggle too during migration |
| `v2-shell--sidebar-expanded` | forces expanded at <=760px | optional override |
| `v2-shell--sidebar-open` | slides off-canvas sidebar in at <=560px | hamburger on small widths |
| `v2-shell--right-hidden` | hides right panel, chat takes full width | `#stageToggleBtn` / `#stageHideBtn` |

Persist preference alongside existing `jcode-desktop-v1` settings; do not rename existing ids.

## Path A (recommended, zero markup rename)

Add `v2-shell` to `#app` and keep all existing classes/ids. Legacy adapters in the CSS then apply:

- `.sidebar` width follows `--v2-sidebar-w`; collapsed rail hides `.logo-name/.logo-sub/.side-label/.conv-list/.user-row .n|.s` and any `.nav-item span`.
- `.topbar` becomes 48px slim bar with bottom border.
- `.scroll-inner` / `.composer` both become `max-width:768px` (aligned, centered, 24px gutter).
- `.stage-col` becomes the right-panel slot: 380px (300-520 clamp), left border.
- `v2-shell--right-hidden` hides `.stage-col`.

Caveat: legacy `.app.sidebar-collapsed .sidebar{margin-left:-216px}` remains in styles.css. When using the rail, remove/replace that toggle so the two mechanisms do not fight (rail = width transition, not margin hide).

## Path B (full v2 markup, copy-paste)

```html
<div class="v2-shell" id="app">
  <aside class="v2-sidebar">
    <div class="titlebar-drag"></div>
    <div class="v2-sidebar-head">
      <img class="logo-img" src="logo.png" alt="Jcode logo">
      <div class="v2-sidebar-head-meta">
        <div class="logo-name">Jcode</div><div class="logo-sub" id="verSub">desktop</div>
      </div>
      <button class="icon-btn" id="collapseBtn" title="Collapse sidebar"></button>
    </div>
    <button class="new-chat-btn" id="newChatBtn"></button>
    <div class="v2-sidebar-scroll">
      <button class="v2-sidebar-nav-item" id="navChats"><span class="v2-sidebar-label">Chats</span></button>
      <!-- #navProjects, #navTerminal same shape -->
      <div class="v2-section-label"><span>Chats</span><button id="clearAllBtn" title="Delete all chats"></button></div>
      <div class="conv-list" id="convList"></div>
    </div>
    <div class="v2-sidebar-foot">
      <button class="user-row" id="userRow"><!-- avatar/#userName/#userSub/.status-dot#statusDot: wrap text in .v2-sidebar-text --></button>
      <button class="v2-sidebar-nav-item" id="navSettings"><span class="v2-sidebar-label">Settings</span></button>
    </div>
  </aside>

  <main class="v2-main">
    <div class="v2-topbar">
      <button class="icon-btn" id="expandBtn" title="Toggle sidebar"></button>
      <button class="v2-topbar-title" id="titleBtn"><span id="titleText">New chat</span></button>
      <div class="v2-topbar-actions">
        <button class="stool" id="stageToggleBtn">Stage</button>
        <button class="icon-btn" id="themeBtn"></button>
        <button class="icon-btn" id="moreBtn"></button>
        <div class="win-btns"><!-- #winMin #winMax #winClose unchanged --></div>
      </div>
    </div>

    <div class="v2-workspace">
      <section class="v2-chat-col">
        <div class="v2-chat-scroll" id="scroll"><div class="v2-chat-inner" id="scrollInner"></div></div>
        <div class="v2-composer-dock"><div class="v2-composer-inner">
          <div class="composer"><!-- #composerInput / .composer-bar / #composerFoot unchanged --></div>
        </div></div>
      </section>

      <section class="v2-right-panel" id="stageCol" aria-label="Visual agent stage">
        <div class="v2-right-panel-head">Swarm Mesh · Live Topology</div>
        <div class="v2-right-panel-body"><!-- existing .stage-art/.stage-head/.stage-wrap/.feed content --></div>
      </section>
    </div>
  </main>
</div>
```
Keep every existing `id` (`scroll`, `scrollInner`, `composerInput`, `stageCol`, `stageCanvas`, ...); JS binds by id, so renaming classes is safe, renaming ids is not. Existing component CSS (`.composer`, `.prose`, `.tool-card`, stage styles) is untouched by v2 except geometry above.

## Tokens (all in `:root` in layout-v2.css, override to theme)

| Token | Default | Meaning |
|---|---|---|
| `--v2-sidebar-expanded` | `264px` | expanded sidebar (legacy 216px) |
| `--v2-sidebar-collapsed` | `68px` | icon rail |
| `--v2-sidebar-narrow` | `232px` | auto-narrow <=1200px |
| `--v2-topbar-h` | `48px` | slim top bar (legacy 52px) |
| `--v2-chat-max` | `768px` | centered chat column (~65-75ch; legacy 640px) |
| `--v2-chat-gutter` | `24px` | chat/composer side padding |
| `--v2-composer-max` | `768px` | composer matches chat column |
| `--v2-right-width/-min/-max` | `380/300/520px` | right panel slot |
| `--v2-sp-1..8` | `4,8,12,16,20,24,32px` | 4pt spacing scale |
| `--v2-radius/-lg`, `--v2-dur`, `--v2-ease` | `10/14px`, `200ms` | radii + sidebar transition |

## Spacing hierarchy

Outer shell (no page scroll, columns scroll internally) > top bar 48px > chat column 768px centered > composer dock pinned bottom > section labels 11px uppercase tracking > nav items 32px rows > cards/surfaces 14px radius, 16px padding. Utilities: `.v2-stack`, `.v2-stack--tight`, `.v2-row`, `.v2-row--between`, `.v2-divider`, `.v2-surface`, `.v2-caption`.

## Responsive breakpoints

| Width | Behavior |
|---|---|
| `>1200px` | full: 264px sidebar, 380px right panel, 768px chat |
| `<=1200px` | sidebar narrows to 232px, right panel 340px |
| `<=1024px` | right panel becomes absolute overlay drawer (top = topbar height), chat full width |
| `<=760px` | sidebar auto-collapses to 68px rail (`v2-shell--sidebar-expanded` overrides); gutters shrink |
| `<=560px` | sidebar off-canvas `position:fixed`, opens with `v2-shell--sidebar-open`; right panel `min(380px,92vw)` |
| `prefers-reduced-motion` | sidebar transitions disabled |

Note: at `<=1024px` the overlay needs a positioned ancestor (`.v2-workspace{position:relative}` is set in that query) and the top bar stays the drawer anchor. At `<=560px` one collapsed rule is explicitly undone for `.conv-list` so an opened overlay shows conversations; root may prefer hiding the rail toggle entirely at this width.

## Verification done by this lane

- Read `renderer/index.html` + `styles.css` tokens before writing; no existing file modified (`git status` should show only the two owned paths as new).
- CSS braces balanced; class names referenced in this doc exist in the stylesheet (`v2-shell--*`, `v2-sidebar*`, `v2-topbar*`, `v2-workspace`, `v2-chat-*`, `v2-composer-*`, `v2-right-panel*`, utilities).
- Root still must: link the stylesheet, toggle state classes, and (Path A) retire the legacy margin-collapse toggle. Visual check at 1280 / 1024 / 760 / 560 widths after integration.
