# Accessibility Audit + Keyboard Spec - Jcode Desktop

Owner: Agent 9 (Accessibility Specialist). Scope read: `renderer/index.html`, `renderer/styles.css`, plus grep of `renderer/app.js` for existing keys/ARIA. This agent edited **only** `renderer/a11y-v2.css` (new) and this file. Everything marked **[root]** is for the coordinator to implement in `index.html` / `app.js` / `styles.css` (do not duplicate the override sheet - just link it).

Target: WCAG 2.2 AA (with selected AAA items noted). Electron/Chromium on Windows; also honor `prefers-reduced-motion`, `prefers-contrast`, forced-colors (Windows High Contrast).

---

## 1. How to integrate (root, 2 lines)

```html
<!-- after styles.css + stage.css in index.html <head> -->
<link rel="stylesheet" href="a11y-v2.css">
```
```html
<!-- first child of <body> -->
<a class="skip-link" href="#composerInput">Skip to composer</a>
```
No other root change is required for the CSS fixes to take effect. Optional: set `<html data-reduced-motion="true">` from Settings to force the reduced-motion block even when the OS preference is off.

---

## 2. Audit findings

Severity: **P0** blocks keyboard/SR use or fails AA; **P1** fails AA for a subset; **P2** polish/AAA.

### P0-1 No visible keyboard focus indicator
- `styles.css` sets `outline:none` on fields/textarea (`:217`, `:256`) and most buttons have no `:focus`/` :focus-visible` rule. Only `.field input:focus` gets a soft `box-shadow:0 0 0 3px var(--focus-ring)` where `--focus-ring` is 18% alpha clay - effectively invisible, and it never applies to buttons, nav items, conv items, menus, or `summary` toggles.
- `a11y-v2.css` section 2 fixes: solid 2px `outline` + offset ring on `:focus-visible` globally, fields keep ring + outline, `.composer:focus-within` reads as a unit, forced-colors uses system `Highlight`.
- **[root] JS side:** never call `element.focus()` without a visible result (focus goes to a disconnected/re-rendered node = focus lost to `<body>`). After every re-render that replaces the focused node (conv list, messages, slash pop), restore focus to the equivalent control by id.

### P0-2 Hover-only, keyboard-unreachable controls
- `.conv-item .del` is `display:none` until `.conv-item:hover` (`styles.css:109-110`) - display:none also removes it from tab order/SR tree.
- `.msg-actions` is `opacity:0` until `.row:hover` (`:203-204`) - still tabbable but invisible while focused (WCAG 2.4.7 fail in practice).
- `a11y-v2.css` section 3 reveals both on `:focus-within` and always on coarse pointers. **[root] must still give `.del` and each `.act-btn` a real `aria-label`** (see checklist) - visibility alone is not enough.

### P0-3 Icon-only buttons rely on `title` only
Every icon button (`#collapseBtn`, `#themeBtn`, `#moreBtn`, `#winMin/Max/Close`, `#micBtn`, `#liveBtn`, `#sendBtn`, `#skillsBarBtn`, `#attachBtn`, `#modelBtn`, `#clearAllBtn`) has only a `title` attribute. `title` is not reliably announced by screen readers, is not keyboard-focusable help, and tooltips don't appear on touch. **[root]: add `aria-label` (exact strings in checklist Sec. 5) and `aria-pressed` / `aria-expanded` / `aria-haspopup` where applicable.** CSS cannot fix this.

### P0-4 Canvas stage is completely inaccessible
`#stageCanvas`, `#sparkCanvas` have no text alternative, no keyboard path to agents, and `#stageArt` is a clickable `<div>` with `title` (mouse-only). Color is the only encoding in `.stage-legend` (Coordinator orange / Scout blue / Builder green / Review purple) - fails 1.4.1 Use of Color for colorblind users, and the feed/HUD text is the only SR-available equivalent today.
- **[root] minimum:** `role="img" aria-label="…"` on canvas (summary), `aria-live="polite"` summary region mirroring feed (Sec. 5), make `#stageArt` a `<button>` or remove click (it's reference art - keyboard users should not need it; give the img real alt, already present), list agents as real buttons in an off-canvas/visually-hidden list OR make nodes DOM buttons. Long-term: DOM listbox per Sec. 5.

### P0-5 No landmarks / labels on primary regions
Only `#stageCol` has `aria-label`. `<aside class="sidebar">`, `<main>`, `#scroll`, `.composer`, menus/popovers/modals have no landmark labels, roles, or `aria-modal`/focus-trap. SR users get no structural navigation. Checklist in Sec. 5 is the fix list.

### P1-1 Contrast: `--text-400` fails AA for normal text
| Token | Value | On | Ratio | Verdict |
|---|---|---|---|---|
| `--text-400` light | `#878787` | `#fffdf8` / `#f5f4ed` | ~3.5:1 / ~3.2:1 | **Fail 4.5:1** - used for `.logo-sub`, `.side-label`, `.menu-sub`, `.field .hint`, placeholder, `.composer-foot`, timestamps |
| `--text-400` dark | `#8a8578` | `#1f1f1e` | ~4.1:1 | **Fail 4.5:1** |
| `--text-500` light | `#6b6b6b` | `#fffdf8` | ~5.4:1 | Pass, thin margin on tinted surfaces |
| `--clay` `#d97757` (text/icons) | on white | ~3.0:1 | Pass only for large text/graphics (>=3:1); **fail for small text** (`.retry`, active icons at 12-14px) |
| `--clay-emph` `#ba5b3c` | on white | ~4.0:1 | Fail small text strictly, close; acceptable for bold/large |
| white on `--clay` (`.btn.primary`, `.send-btn`) | `#fff`/`#d97757` | ~3.0:1 at 14px/520 | **Fail 4.5:1** strictly; passes only if treated as large (14px bold = 10.5pt bold < 14pt large threshold) - recommend darkening primary bg to `--clay-emph` for text buttons |
| `--danger` `#b3261e` | on `--err-bg` | ~5.9:1 | Pass |
| `--success` `#1a7f37` | small status text | ~4.8:1 on white | Pass (borderline on sidebar tint) |

Fix shipped in `a11y-v2.css` Sec. 1: `--text-400` light `#6f6a5f` (~4.6-5.0:1), dark `#b0aa9c` (~7:1); `--text-500` nudged; placeholder forced to token color + `opacity:1` (Chromium dims placeholders). **[root] recommended follow-up:** `.btn.primary`/`.send-btn` background -> `var(--clay-emph)` (white on `#ba5b3c` ~4.5:1) - not done here because it changes brand color on the primary CTA; flagging for design decision.

### P1-2 Touch/pointer targets below minimums
WCAG 2.5.8 (AA) = 24x24px minimum; 2.5.5 (AAA) / platform guidance = 44px.
Current sub-24px/small targets: `.conv-item .del` 20x20, `.side-label button` ~14px icon, `.act-btn` 26px tall / ~26px wide, `.icon-btn` 30px, `.cbar-btn` 30px, `.voice-btn` 32px, `.check-row input` 17px. `a11y-v2.css` Sec. 4: 24px floor for fine pointers, full 44px under `(pointer:coarse)`, always-visible hover controls on touch.

### P1-3 Motion with no reduced-motion path
Animations: `.spin` (`.7s` rotate infinite), `.typing` blink, `.voice-btn.recording` pulse, `.menu`/`.slash-pop` `popIn`, `.sidebar` margin transition, `.sugg:hover` translateY, `.send-btn:active` scale, tool chevron rotate. No `prefers-reduced-motion` anywhere. `a11y-v2.css` Sec. 5 collapses all of them + `scroll-behavior`. **[root]: status must never be conveyed by motion alone** - `.spin`/`.typing` need adjacent SR text (Sec. 5 live region); recording state needs `aria-pressed` + text, not just pulse color.

### P1-4 Small text at 11-11.5px
`.logo-sub`, `.side-label` (11px uppercase), `.composer-foot`, `.menu-sub`, `.field .hint`. Not a WCAG failure per se, but fails at 200% zoom/reflow (1.4.10) if containers clip. Sec. 7 of the CSS allows wrapping (`overflow-wrap:anywhere`) and keeps `scrollbar-gutter:stable` so layout doesn't shift under magnifier users. **[root]: test at 200% zoom and 320px width** - `.topbar`/`.menu-wide` (340-420px) will overflow narrow windows.

### P2-1 `hidden`/modal/menu focus management (JS, root)
`.modal-backdrop`, `.menu`, `.slash-pop` are created dynamically. Without focus trap + return-focus, keyboard users tab behind the modal and lose place on close. Spec in Sec. 3/5: trap Tab within modal, `Escape` closes + returns focus to invoker, menus use roving tabindex / arrow keys (Sec. 4).

### P2-2 Status dot / color-only indicators
`.status-dot` (green/amber), `.dot-ok/.dot-err`, stage legend swatches: color-only. Add text/SR equivalent (Sec. 5: `role="status"` or `aria-label` on the dot's button).

### P2-3 Links/buttons distinction
`.prose a` is underlined - good. `.row-title .retry` is a `<button>` styled as text link - fine if it's a `<button>` in DOM (verify in app.js render). `.tool-head` is a clickable `<div>` (`cursor:pointer`, no tabindex/role) - **keyboard unreachable today**. **[root]: make it `<button aria-expanded>`** (same for `.thinking summary` / `.tool-summary>summary` - native `<summary>` is keyboard OK, keep it).

---

## 3. Existing keyboard behavior (from app.js grep) - keep, do not break

| Key | Where | Behavior today |
|---|---|---|
| `Enter` | Composer textarea | Send (Shift+Enter = newline) - documented in Settings (`openSettings` strings) |
| `Shift+Enter` | Composer | New line |
| `Ctrl/Cmd+N` | Document | New chat + focus composer (`app.js:637`) - **note:** browsers reserve Ctrl+N for new window; in Electron renderer it usually arrives, but also bind the button + palette entry as fallback |
| `Escape` | Composer / document | Close slash pop; close menus + modal (`:457`, `:638`) |
| `/` typing | Composer | Opens slash pop (presumed from `hideSlash`/`pickSkill` flow) |

Gaps: no palette, no focus composer shortcut, no sidebar toggle key, no menu arrow-key nav, no modal trap, no `?` help. Spec below fills them without changing the four above.

---

## 4. Keyboard shortcuts spec (root to implement)

Conventions: **Ctrl = Cmd on macOS** (`(e.ctrlKey||e.metaKey)`). Never hijack browser/OS reserved combos (Ctrl+T/W/R/F5 devtools etc. - Electron may still deliver some, but do not bind them). Every shortcut must have a visible menu/button equivalent (no keyboard-only features). All single-letter/global keys below are suppressed while typing in `input|textarea|select|[contenteditable]` **except** the ones marked "in composer".

### Global (app chrome) - available except in text fields unless noted

| Shortcut | Action | Notes / fallback UI |
|---|---|---|
| `Ctrl+K` | **Open command palette** (search chats, jump to views, run actions: new chat, toggle sidebar, toggle stage, theme, settings, send/stop...) | Primary discovery path. Palette: `role=dialog` + `role=listbox`, ↑/↓ move, Enter run, Esc close + refocus invoker. Also bind `Ctrl+Shift+P` as alias (VS Code habit). |
| `Ctrl+N` | New chat (existing) | Keep. Also: palette entry + `#newChatBtn`. |
| `Ctrl+/` | **Keyboard shortcuts help** (this table, in a modal) | Also `?` when not typing (Shift+/). Modal must be focus-trapped, Esc-closeable, list every row below. |
| `Ctrl+Shift+O` (alias `Ctrl+Alt+N`) | Focus composer | Alias `Ctrl+L`? No - Ctrl+L is address bar in browsers; in Electron it's free but confusing. Use `Ctrl+Shift+O` ("open prompt") + skip link. **In composer: no-op.** |
| `Ctrl+B` | Toggle sidebar (collapse) | Matches `#collapseBtn` title. `aria-expanded` on the button must track state. VS Code habit. |
| `Ctrl+Shift+S` | Toggle visual stage (`#stageToggleBtn`) | Also `Ctrl+Alt+S` alias. When hidden, stage must leave tab order + SR tree (`hidden`/`aria-hidden` + `inert`). |
| `Ctrl+Shift+T` | Cycle appearance (system -> light -> dark) | Mirrors `#themeBtn`. Announce new theme via toast/live region. |
| `Ctrl+,` | Open Settings | Platform-standard (VS Code/Windows apps). Also `#navSettings`. |
| `Ctrl+F` | Focus chat search / filter conversations | If conv search is added to sidebar; until then, open palette with chat-filter preset. Do not leave unbound-feeling. |
| `Ctrl+J` | Toggle terminal/nav terminal view (`#navTerminal`) | Only if terminal panel exists; otherwise omit rather than fake. Mark [implement only with feature]. |
| `Alt+1..5` | Jump to nav views: 1 Chats, 2 Projects, 3 Terminal, 4 Settings, 5 Stage | Numbered nav is discoverable via `title`/`aria-keyshortcuts`. Keep <=5. |
| `Ctrl+↑` / `Ctrl+↓` (or `Ctrl+PgUp/PgDn`) | Previous / next conversation | Moves `.conv-item.active`, focus follows. Announce via live region. |
| `Ctrl+Shift+N` | New window (if multi-window ever) | **Reserve - do not bind in single-window build.** |

### Composer (in `textarea_isFocused`)

| Shortcut | Action |
|---|---|
| `Enter` | Send (existing). When send disabled, do nothing (no error beep). |
| `Shift+Enter` | New line (existing) |
| `Ctrl+Enter` | Send as well? **No** - keep one send key; Ctrl+Enter reserved for "send and continue"? Omit to avoid double-send accidents. |
| `↑` / `↓` (empty composer, or caret on first/last line) | Recall previous/next sent message (shell history). Only when slash pop closed. |
| `Esc` | Close slash pop / menu (existing); if nothing open, blur composer (don't clear text) |
| `Ctrl+U` | Clear composer (with undo toast? at minimum don't lose silently - if text non-empty, keep `Esc` blur path + confirm only if >200 chars). Optional. |
| `/` at line start | Slash/skill pop (existing) - pop must support ↑/↓ + Enter + Esc, `role=listbox/option`, `aria-activedescendant` on textarea |
| `Tab` | **Move focus out** (do NOT trap in textarea). Slash/menu open: Tab selects like Enter, then closes. |

### Menus, popovers, palette, modals

| Key | Behavior |
|---|---|
| `↑`/`↓` | Move in menu/slash/palette (roving `aria-activedescendant` or roving tabindex - pick one, be consistent) |
| `Home`/`End` | First/last item |
| `Enter`/`Space` | Activate focused item |
| `Esc` | Close menu/pop/palette/modal **and return focus to invoker** |
| `Tab` in modal | Cycle within modal only (focus trap); `Shift+Tab` wraps backward |
| `Tab` in menu | Close menu, move to next focusable after invoker |
| Type-ahead | In menus/lists, typing jumps to matching item (single-char buffer, 500ms reset) |

### Message list / stage

| Key | Behavior |
|---|---|
| `Tab` | Reach `.msg-actions` buttons, `.tool-head` (once converted to `<button>`), retry buttons - in DOM order |
| `↑`/`↓` with a message focused | Move between messages (roving tabindex on `.row`, `role=article` + `aria-label` per row) - [nice-to-have, P2; Tab-only is AA-acceptable] |
| `Space` on `.tool-head` button | Toggle tool body, `aria-expanded` flips |
| Stage agents (future DOM buttons) | `Tab` cycles agents, `Enter` inspects (fills `#inspector`), `Esc` clears inspector |

### Focus order (expected Tab sequence)

Skip link -> sidebar (collapse, new chat, nav items, clear-all, conv items incl. delete, user row, settings) -> topbar (expand, title, stage, theme, more, window btns) -> messages (suggestion cards when empty state, then per-message actions/tool toggles) -> composer (textarea, skills, attach, model, mic, live, send) -> stage (only if visible: demo/hide, agents) -> feed items if interactive.

On sidebar collapsed, sidebar controls must be `inert`/`visibility:hidden` (not just off-screen margin) or they stay tabbable invisibly - check `.app.sidebar-collapsed .sidebar{margin-left:-216px}`: **[root] add `inert` toggling in JS** when collapsed.

### Implementation notes for root

- Centralize in one `keydown` handler on `document`, early-return for `e.isComposing` (IME) except Esc.
- Use `e.key.toLowerCase()` for letters; ignore `repeat` for toggles (Ctrl+K held = one open).
- Announce every shortcut's effect that isn't visually obvious via the live region (Sec. 5): theme cycle, sidebar toggle, stage toggle, new chat, conv switch.
- Settings modal copy **[root] must update** its hardcoded shortcut string (`Shortcuts: Enter send · Shift+Enter new line · Ctrl+N new chat`) to point at `Ctrl+/` help - single source of truth is the help modal.

---

## 5. ARIA labelling checklist (root implements in HTML/app.js)

Copy-paste ready. `a11y-v2.css` cannot add any of this.

### Landmarks & structure
- [ ] `<aside class="sidebar" aria-label="Sidebar">` (or `role=navigation aria-label="Primary"`) - actually use `<nav aria-label="Primary">` wrapper for nav-btn group.
- [ ] `<main aria-label="Chat">`; chat scroll region: `<div id="scroll" role="log" aria-label="Conversation" aria-relevant="additions">` - **careful:** `role=log` on a rapidly-updating stream can flood SRs; alternative accepted pattern: no log role + separate visually-hidden live announcer (below). Pick one.
- [ ] `#stageCol` already `aria-label="Visual agent stage"` - keep; add `aria-hidden`+`inert` when collapsed via stage toggle.
- [ ] Skip link as first body child (snippet Sec. 1), target `#composerInput` (add `tabindex="-1"` to textarea? textarea is natively focusable - plain href works).

### Buttons (exact `aria-label` - `title` may stay as tooltip only)
- [ ] `#collapseBtn` "Collapse sidebar" + `aria-expanded="true"` (flip on toggle); `#expandBtn` "Expand sidebar" - or one button, one label, `aria-expanded` tracks. Pick one pattern.
- [ ] `#newChatBtn` - visible text exists? Ensure text node or `aria-label="New chat"`; add `aria-keyshortcuts="Control+N"`.
- [ ] `#clearAllBtn` "Delete all chats" + confirm modal before destructive action (confirm dialog must be `role=alertdialog`).
- [ ] `.conv-item .del` per item: `aria-label="Delete chat: <title>"`.
- [ ] `#userRow`: text is present; add `aria-label="Account and status"` if needed; `#statusDot` -> `role="img" aria-label="jcode binary running"` / `"… not found"` (dynamic, update on change).
- [ ] `#themeBtn` "Appearance" + `aria-haspopup="dialog"` (or menu) + `aria-expanded`.
- [ ] `#moreBtn` "More actions" + `aria-haspopup="menu" aria-expanded`.
- [ ] Window btns: "Minimize" / "Maximize" / "Close" (titles exist - copy to `aria-label`).
- [ ] `#sendBtn` "Send message" (dynamic "Stop generating" while streaming - swap label + `aria-pressed`? use label swap); disabled state must use real `disabled` (already) - SRs announce it.
- [ ] `#micBtn` "Dictate" + `aria-pressed` toggles with `.recording`; `#liveBtn` "Live voice conversation" + `aria-pressed`.
- [ ] `#skillsBarBtn` "Skills and commands" `aria-haspopup="menu"`; `#attachBtn` "Working folder" `aria-haspopup="dialog"`; `#modelBtn` "Model and provider" `aria-haspopup="menu"`.
- [ ] `.act-btn` (copy/retry/etc.): label includes context, e.g. `aria-label="Copy message"`.
- [ ] `#stageToggleBtn` text "Stage" + `aria-pressed`/`aria-expanded` reflecting visibility; `#stageDemoBtn`/`#stageHideBtn` keep visible text (OK) - demo needs `aria-label="Replay simulated swarm demo"`.
- [ ] `.tool-head` div -> `<button aria-expanded="false" aria-controls="<body-id>">` (P0-2/P2-3).
- [ ] `#stageArt` div -> `<button aria-label="Toggle live swarm mesh">` or non-interactive with img alt only (preferred - reference art).

### Composer
- [ ] `<textarea aria-label="Message Jcode">` (placeholder is NOT a label).
- [ ] Slash pop: `role="listbox" aria-label="Commands"`, items `role="option" aria-selected`, textarea gets `aria-expanded` + `aria-activedescendant="<active-id>"` **or** roving focus - one pattern only.
- [ ] `#composerFoot` cwd/status: `aria-hidden` decorative parts are fine; model/token info changes -> route through live announcer, don't make whole foot a live region.

### Menus / popovers / palette / modals
- [ ] `.menu`: `role="menu"`, items `role="menuitem"` (or listbox pattern if selectable - pick one per menu), `aria-haspopup`/`aria-expanded` on invoker, arrow-key nav (Sec. 4), Esc returns focus.
- [ ] `.modal-backdrop > .modal`: `role="dialog" aria-modal="true" aria-labelledby="<h2 id>"`; settings h2 needs an `id`. Destructive confirm: `role="alertdialog"`.
- [ ] Focus trap in modal; initial focus = first field or dialog itself (`tabindex="-1"`); on close, focus returns to invoker.
- [ ] Palette (new): `role="dialog" aria-modal="true" aria-label="Command palette"`, search `<input aria-label="Search commands">` (or `role=combobox aria-expanded aria-controls`), results `role=listbox`, `aria-activedescendant`.
- [ ] Help modal (Ctrl+/): same dialog rules; shortcut list as table (not div soup).

### Live regions & status (critical - streaming chat)
- [ ] One visually-hidden announcer: `<div class="vh" aria-live="polite" role="status" id="srAnnouncer">`. Announce: "Generating response", "Response complete", "Error: <short msg>", "New chat", "Sidebar collapsed", "Stage shown/hidden", theme name. Debounce streaming tokens - announce completion, not every token.
- [ ] `.toast`: `role="status" aria-live="polite"` (toasts are currently SR-silent). Errors: `role="alert"` variant for `.err-box` (assertive only for failures needing action).
- [ ] `.typing`/`.spin` (working indicator): `aria-hidden="true"` on the animation + SR text from announcer (motion already reduced in CSS - text must carry state).
- [ ] `hudTask`/`hudMeta`/`feedList` updates: summarized into announcer at low frequency (stage feed is decorative for SR - mark `aria-hidden="true"` on `#feedList` + `#stageCanvas` if a text summary region exists, to avoid double-announcing raw packets). **[root] decide: hidden-feed+summary (recommended) OR feed-as-log. Not both.**
- [ ] Canvas: `role="img" aria-label="<one-sentence summary, updated on state change>"` as interim; DOM agent list as real fix (P0-4).

### Forms (Settings)
- [ ] Every `.field input/select`: `<label for=id>` (labels exist as text - verify `for`/`id` pairing in JS template; add ids).
- [ ] `.hint` text: `aria-describedby` from input to hint id.
- [ ] `.check-row input`: wrapping `<label>` present? Verify; add `for`/`id` if not.
- [ ] Settings toggles that apply immediately: announce via announcer ("Reduced motion on").

### Dynamic re-render rules (app.js)
- [ ] Never set `innerHTML` on the container holding current focus without restoring focus (conv list click -> focus composer is the existing good pattern, keep it).
- [ ] `.conv-item.active`: `aria-current="true"`; nav `.active`: `aria-current="page"` (or `aria-current="true"` for views).
- [ ] `hidden` attribute (not just `.hidden` class) or `inert` on collapsed sidebar/stage so hidden controls exit tab order (`.hidden{display:none}` already exits tab order - verify stage/collapsed use it or inert).

### CSS class root may add
```css
.vh{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
```
(Add to styles.css or a11y-v2.css by root - deliberately not included above to keep this sheet to the assigned four concerns; root: append if wanted.)

---

## 6. Verification checklist (root / QA)

- [ ] Keyboard-only pass: Tab through entire app (order in Sec. 4), operate composer, menus, modal, conv delete, message actions - all reachable + visible focus at every stop.
- [ ] `Ctrl+K` palette, `Ctrl+/` help, `Ctrl+B`, `Ctrl+Shift+S`, `Ctrl+,`, `Alt+1..5` all work and match help modal text.
- [ ] NVDA (Windows) or JAWS pass: landmarks, button names, live announcements on send/complete/error, modal trap + return focus.
- [ ] Forced-colors (Settings > Accessibility > Color filters/High contrast OR DevTools `forced-colors:active` emulation): focus ring + active states visible.
- [ ] `prefers-reduced-motion` (OS or DevTools emulation): no spin/pulse/translate; sidebar snaps.
- [ ] 200% zoom + 320px-wide window: no clipped text, menus scroll internally.
- [ ] Touch (coarse pointer emulation): 44px targets, delete/message actions always visible.
- [ ] Contrast spot-check with tool: `--text-400` contexts, placeholder, `.btn.primary` (known open item P1-1).

## 7. Known open decisions for coordinator/design

1. `.btn.primary`/`.send-btn` clay bg ~3.0:1 with white text - darken to `--clay-emph` (recommended, changes CTA shade) or accept as large-text/bold exemption with documented rationale.
2. Stage canvas: interim `role=img` summary vs DOM agent buttons - affects stage.js scope.
3. Chat stream announcement: announcer-only vs `role=log` - affects app.js render code.
4. `Ctrl+N` reliability in Electron packaged build (verify it reaches renderer; palette + button are the guaranteed fallbacks).
