# Sidebar UX (v2)

Agent 6/10. Isolated assets only: `renderer/sidebar-v2.css`, `renderer/sidebar-v2.js`, this doc. No existing file edited.

## What exists today (read, not changed)

- `renderer/index.html`: `aside.sidebar` with `.side-head` (`#collapseBtn`), `#newChatBtn`, `#navChats/#navProjects/#navTerminal`, `.side-label` + `#convList`, `.side-foot` (`#userRow`, `#navSettings`).
- `renderer/app.js`: `renderSidebar()` owns `#convList` (`S.chats`, `switchChat/deleteChat`), collapse via `#app.sidebar-collapsed` (`#collapseBtn/#expandBtn`, styles.css margin trick), settings via `openSettings()` (`#navSettings/#userRow`), skills via `#skillsBarBtn` menu. Shortcuts: `Ctrl+N` new chat.
- `renderer/styles.css`: tokens `--surface-sidebar`, `--fill-ghost-*`, `--sidebar-w:216px`, dark via `:root[data-theme="dark"]`. v2 reuses these tokens, so theming is free.

## Deliverable

Grouped nav: **New chat** (primary, `Ctrl+N`), **Search sessions** (`Ctrl+K`, filters the session list), then sections:

| Section | Items |
| --- | --- |
| Workspace | Sessions (badge = count), Capabilities, Panels (badge = open panels, clay when >0), Todos (badge when >0) + sessions list under it |
| Resources | Skills (badge when >0, delegates to legacy `#skillsBarBtn`) |
| pinned bottom | Settings (delegates to legacy `#navSettings`) |

Plus: collapse toggle (icon rail 64px, labels/badges/search hidden, `title` tooltips remain), session search (title/preview/cwd/sessionId, Enter opens first match, Esc clears, × clears), hover delete on session rows, relative time, focus-visible rings, `aria-current`, `aria-expanded`, reduced-motion support. Empty states: no sessions (with New chat action), no search matches (with Clear), no todos (`counts.todos===0`), no skills (`counts.skills===0`).

## Guarded API

`window.initSidebarV2` is set once (re-loading `sidebar-v2.js` or re-calling on an initialized root is a no-op). Missing mount returns a chainable stub instead of throwing. Only global added is `initSidebarV2`; call `api.destroy()` to remove DOM + listeners.

```html
<link rel="stylesheet" href="sidebar-v2.css">
<script src="sidebar-v2.js"></script>
<script>
  const sb = window.initSidebarV2({
    mount: '.sidebar',                 // omit = first aside.sidebar / [data-sidebar-v2-mount]
    sessions: S.chats, activeId: S.activeId,
    counts: { todos: 0, skills: S.skills.length }, panelsOpen: 0,
    callbacks: {
      onNewChat() {},                  // only if no legacy #newChatBtn
      onSelectSession(id) {},          // sync with switchChat(id)
      onDeleteSession(id) {},
      onNav(id) {},                    // 'capabilities' | 'panels' | 'todos' | 'sessions'
      onSearch(q) {}, onCollapse(collapsed) {},
    },
  });
  sb.setSessions(S.chats, S.activeId); // call from existing refresh()
  sb.setCounts({ todos: n, skills: m }, panelsOpenCount);
</script>
```

Modes: **enhance** (mount is the legacy `aside.sidebar`) keeps all legacy children and injects below `.side-head`; the legacy `#convList` stays owned by `renderSidebar()` — v2's list is a searchable mirror fed via `setSessions`. **Standalone** (any other element) renders the full frame including brand/logo. Delegation first: New chat clicks legacy `#newChatBtn`, Settings clicks `#navSettings`, Skills clicks `#skillsBarBtn` when present; callbacks fire only for items with no legacy handler. Collapse is independent of legacy `#app.sidebar-collapsed` (v2 owns width via `.sb2-collapsed`); they can conflict if both toggles are used, so the integrator should pick one: prefer v2's toggle and hide `#expandBtn`, or call `sb.setCollapsed()`. Header integration: set local `--sidebar-w:232px` on the root; drop the duplicate legacy `#newChatBtn/#navChats` rows once v2 is wired.

## Contract notes for other agents

Sessions are `{id,title,preview?,cwd?,sessionId?,created?,updatedAt?}` (legacy chat shape fits). Callbacks are optional and exception-safe. Titles render via `textContent`, everything else escaped. No IPC, no `localStorage`, no new deps.

## Verification

`node --check renderer/sidebar-v2.js`. Headless DOM test (jsdom): enhance mount, nav labels/order, legacy delegation (new-chat/settings), search filter + no-match empty state, empty sessions/todos states, session select/delete callbacks, collapse toggle + class, standalone mount, XSS escaping of titles. See commit message for results.
