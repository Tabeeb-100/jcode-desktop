# Panels & Tools v2 (Agent 7/10)

Owned files only: `renderer/panels-v2.css`, `renderer/panels-v2.js`, this doc. No existing file edited.
Wiring into `index.html` is the coordinator's job (see Integration).

## Existing state found
- `renderer/index.html`: loads `styles.css`, `stage.css`, `app.js`, `stage.js`. Mount points: `#modalRoot`, `#menuRoot`, `#toast`. No panels markup.
- `renderer/app.js`: Settings is a modal (`openSettings()`, ~line 593) with fields `name, cwd, provider, model, theme, toolDisplay, demo`, persisted to `localStorage['jcode-desktop-v1'].settings`. Providers/themelist are script-scoped consts. Skills menu uses `window.jcodeAPI.listSkills(cwd)` -> `{skills:[{name,description,path,source}], copied, globalDir, opencodeDir}` (also synced in `main.js`: `~/.jcode/skills`, `./.jcode/skills`, `./.claude/skills`, `~/.config/opencode/skills`).
- `preload.js`/`main.js`: only bridge methods are chat/window/folder/terminal/theme/skills/voice. **No Calendar/Gmail/MCP/Memory/Schedule IPC exists.** Those panels therefore render a clean "not connected" empty state until a backend agent adds methods (contract below); they never throw.
- `apis.md`: no-key public APIs (PokeAPI, Scryfall, JSONPlaceholder, etc.) are unrelated to these panels; not consumed here (CSP in index.html is `default-src 'self'`, so any future panel fetch must go through main process).

## API
```html
<link rel="stylesheet" href="panels-v2.css">
<script src="panels-v2.js"></script>  <!-- after app.js/stage.js -->
```
```js
window.initPanelsV2(opts?)            // idempotent (window.__panelsV2Installed + [data-pv2-instance] guard); auto-runs on DOMContentLoaded
window.PanelsV2.open(tab, opts?)      // tab: settings|calendar|gmail|mcp|memory|schedule|skills
window.PanelsV2.renderers             // {settings,calendar,gmail,mcp,memory,schedule,skills}: pure (input)->HTML string
window.PanelsV2.renderSettings({settings?,providers?})  // etc. renderCalendar({data,query?,loading?})
```
Trigger buttons: any element with `data-open-panel="calendar"` (etc.) is bound by `initPanelsV2`.
Opts: `{root?, standalone?, cwd?, settings?, adapters?, onSave(patch), onClose(), calendarData|gmailData|mcpData|memoryData|scheduleData|skillsData}` (data opts are a synchronous test/fixture path).

## Data adapters (backend contract)
Resolution order per panel: `opts.adapters.X` -> `window.PanelsV2Adapters.X` -> `window.jcodeAPI.X` -> empty state. Functions may be sync or async, called with `cwd`.
| Panel | bridge names tried | expected shape |
|---|---|---|
| Calendar | `listCalendar`, `listEvents` | `[{title|summary,start,end,location,description,attendees[]}]` or `{events:[...]}` |
| Gmail | `listGmail`, `listMessages` | `[{subject,from:{name,email}|string,date,snippet,unread}]` or `{messages:[...]}` |
| MCP | `listMcp`, `listMCPServers` | `[{name,status,command|url|transport,description,tools:[{name}|string]}]` or `{servers:[...]}` |
| Memory | `listMemory` | `[{text|content,title?,scope|category,tags[],updatedAt}]` or `{memories:[...],status?}` |
| Schedule | `listSchedule`, `listSchedules`, `listTasks` | `[{title|name,cron|schedule,prompt|description,nextRun,lastRun,status|enabled}]` |
| Skills | `listSkills` (exists) | `{skills:[{name,description,path,source}],copied,globalDir,opencodeDir}` |

Errors: a rejected adapter or `{error}` payload renders an alert + `error` badge; never throws into app.js.

## Settings behaviour
Mirrors the existing modal fields exactly and persists the same `jcode-desktop-v1.settings` shape (merge, not overwrite: chats/activeId preserved). Best-effort DOM sync: updates `#userName`; calls `window.applyTheme` only if exposed (app.js scopes it, so normally a no-op — coordinator may expose it). Pass `onSave(patch)` to sync app.js `S.settings` + `save()` authoritatively.
Known gap: app.js `S`/`applyTheme`/`openSettings` are script-scoped, not on `window`, so panels-v2 cannot mutate live state directly. LS write is picked up on next reload; `onSave` closes the gap without editing app.js.

## UI / behaviour
- Tabs (role=tablist, ArrowLeft/Right, Escape/backdrop close), search filter (gmail/memory/skills/calendar/mcp/schedule, Escape-free re-render preserves cursor), Refresh (bypasses per-open cache), loading skeletons, empty/error states, status pills/badges.
- Skills: source counts, global/opencode dirs, Reload (real `listSkills`), Insert `/name` into `#composerInput`.
- All dynamic text escaped (`esc`); class prefix `pv2-`; reuses styles.css CSS vars (light/dark automatic); `prefers-reduced-motion` respected. No em dashes in user-facing strings... (copy uses plain hyphens/commas).

## Integration (coordinator)
1. Add the link+script tags above to `index.html` head/body respectively.
2. Replace or supplement `openSettings()` calls: `window.PanelsV2?.openSettings({onSave(p){...sync S + save()...}})`; add nav buttons with `data-open-panel`.
3. Backend agent: add IPC + preload methods per contract table; panels light up with no further UI change.

## Verification
- `node --check renderer/panels-v2.js` passes.
- Node smoke test (stubbed window/document/localStorage): all 7 renderers return non-empty HTML for empty, populated, error, and loading inputs; XSS payload in a skill name/event title is escaped; `initPanelsV2()` twice creates one `window.PanelsV2` and does not throw without DOM mount points.
- Browser preview: open via `PanelsV2.open('calendar')` etc. Settings save round-trips LS and survives reload.
