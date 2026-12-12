# Capabilities map — Jcode features vs. what Desktop exposes

Agent 4/10 CAPABILITIES MAPPER · 2026-12-11 · Source: `C:\Users\tasne\jcode-desktop`
Machine-readable companion: `renderer/capabilities-v2.js` (`window.JCODE_CAPABILITIES`, frozen).

## 1. How this was built

- `jcode_docs` search: tools/swarm/todo/panel/mcp/gmail/calendar/memory/schedule/skills/browser; slash-command capability matrix (`docs/ssh-slash-commands.md`), runtime commands (`docs/RUNTIME_COMMANDS.md`), MCP remote, cloud handoff, serverless tool routing.
- Desktop surface read directly: `renderer/app.js` (660 lines), `renderer/index.html`, `renderer/stage.js`, `preload.js`, `apis.md`.
- No existing files edited. Only the two owned files were created.

## 2. What Desktop already exposes (ground truth)

### Electron bridge (`preload.js` → `window.jcodeAPI`, 16 methods, no others)
`sendChat, stopChat, onChatEvent, pickFolder, checkJcode, openTerminal, openExternal, setTheme, listSkills, dictate, liveVoice, stopVoice, minimize, maximize, close`.
Anything requiring new IPC (MCP status, Gmail, panels, schedules, browser) **cannot** be a direct desktop control today — it can only be a prompt/slash seed until preload/main grow.

### Direct UI controls in `app.js` / `index.html`
Sidebar: new chat (Ctrl+N), chats list, Projects (= folder picker), Terminal, clear-all, user row → Settings, collapse. Top bar: title menu (rename / copy session ID / delete chat), Stage toggle, theme menu, More (folder / terminal / export Markdown / Settings), window min/max/close. Composer: skills+commands menu, folder picker, provider picker (18 providers), mic dictation (Web Speech, fallback `jcodeAPI.dictate`), live voice Jarvis (`liveVoice`/`stopVoice`), send/stop. Settings modal: display name, cwd, provider, model override, theme, tool-activity display (summary/hidden/full), demo mode. Stage (`stage.js`): live swarm mesh, demo replay, inspector, activity feed, tokens/s sparkline — visual only, fed by chat events.
Boot: `checkJcode()` version/status dot; `localStorage jcode-desktop-v1` persists chats+settings only.

### Slash path (insert-only, the main bridge to the agent)
`BUILTIN_COMMANDS` (29 entries in app.js: swarm, skills, todo/todos, plan, model/models, agents, subagent, review, judge, autoreview, autojudge, memory, context, compact, clear, rewind, btw, git, commit, commit-push, effort, fast, transport, remote, pair, help, commands) plus file skills loaded via `listSkills(cwd)` (global `~/.jcode/skills`, project `.jcode/skills`, opencode sync) with `/`-autocomplete in the composer. Picking one **inserts text and focuses the composer** — it does not execute locally. That is correct for `jcode run`, but means every capability below is "type it yourself" UX.

### `apis.md`
Verified no-key APIs (PokéAPI, Scryfall, Chess.com, Open Trivia, JSONPlaceholder, Open Library, HN Firebase, PyPI, npm; REST Countries now key-required). Agent-usable reference data, not wired into any UI.

## 3. Capability map (all Jcode features found)

`exposed`: **ui** = direct desktop control · **slash** = insert-only · **agent** = reachable only as natural language to the agent's tools · **none** = not reachable from Desktop at all today. `id` = key in `capabilities-v2.js`.

| id | Capability | exposed | Desktop entry today |
|---|---|---|---|
| chat / send-stop | New chat, send/stop streaming run | ui | New chat btn, Ctrl+N, send btn |
| dictate / live-voice | Dictation, live Jarvis voice | ui | mic / wave composer buttons |
| plan / btw / context / compact / clear / rewind / cancel-turn / effort | Plan mode, side question, context+tools+tokens, compact, clear, rewind/undo, cancel, reasoning effort | slash | `/`-autocomplete insert only |
| poke-improve / overnight / productivity | Poke/improve/refactor policies, supervised overnight run, productivity report | none | not in `BUILTIN_COMMANDS`; NL only |
| swarm / agents / subagent / review / judge / autoreview / autojudge | Swarm on/off/status, role model policies, spawn worker, review, judge, auto toggles | slash | insert only; stage shows results |
| stage / stage-demo | Visual swarm mesh + simulated replay | ui | Stage pane, Demo swarm button |
| swarm-prompt | View/set host swarm prompt | none | `/swarm-prompt` not in builtins |
| todo | Session todo plan (phases/lanes/workers) | slash | `/todo` insert only; no todo card UI |
| panel | Desktop panel (Markdown/PDF artifact) | agent | agent tool exists; Desktop has no panel host / button |
| observe | Split-view side panels from tool events | none | `/observe` not in builtins |
| read-files / write-edit / agentgrep / bash | Agent file/code/search/shell tools (+ bg jobs) | agent | tool cards in replies only |
| git / commit / commit-push / merge / triage | Git status (host-fixed), commit, commit+push, merge, GitHub triage | slash (merge/triage: none) | insert only |
| project-folder / terminal | Working folder, open jcode terminal | ui | Projects/attach, Terminal nav, More menu |
| websearch / webfetch / browser | Web search, fetch URL, real browser automation | agent | no button, no browser pane; NL only |
| memory / memory-browse | Memory on/off/status/extract; browse remembered facts | slash / agent | `/memory` insert; browsing NL only |
| gmail-search / gmail-draft | Gmail search/read/labels; draft/send/attach | agent | no UI, no IPC; NL only (needs Google OAuth setup) |
| calendar | Calendar list/create/update/delete | agent | no UI; NL only |
| schedule | Wake session in future / spawn child later | agent | no UI, no list/cancel view; NL only |
| session-search | Search past Jcode sessions | agent | Desktop chats are localStorage-only; agent-side search NL only |
| mcp-search / mcp-manage / codemode | Find MCP tools; connect/login/logout servers; chain calls in sandbox | agent | nothing in Desktop; NL/CLI only (`jcode mcp …`) |
| skills / skills-list | Skills+commands menu; `/skills` registry view | ui / slash | skillsBarBtn menu, reload |
| skill-omni-dev, skill-pc-cleanup, skill-powershell, skill-privacy, skill-safedelete, skill-storage, skill-winget | The 7 bundled user skills | slash (via file-skill registry) | appear only if installed under `~/.jcode/skills`; no launcher entry, no enable/disable |
| model-picker / models-list / fast-tier / transport | Provider+custom model, model catalog, fast/ultra tier, transport | ui / slash | modelBtn menu (18 providers, static list); rest insert-only |
| model-refresh / subscription | Refresh catalog, live subscription usage | none | `/refresh-model-list` not in builtins |
| settings / theme / tool-activity / demo-mode | Settings modal, appearance, tool-card verbosity, offline demo | ui | Settings, theme button |
| export-chat / rename-chat / chats-list / check-jcode | Export MD, rename/copy-ID/delete, sidebar chats, binary status dot | ui | More menu, title menu, sidebar |
| remote / mobile-handoff | Cloud pairing, migrate session+swarm to cloud w/ push | slash / none | `/remote`,`/pair` insert only; `/mobile` absent |
| help / feedback / docs-search / no-key-apis | Help+command list, maintainer feedback, Jcode docs, apis.md data sources | slash / agent | insert or NL only |

Counts in `capabilities-v2.js` (validated with node): 82 entries · ui 19 · slash 33 · agent 20 · none 10 (all 10 still carry a working slash/prompt-seed `action`).

## 4. Launcher dispatch contract (for the agent building the launcher UI)

Load `capabilities-v2.js` before the launcher script. Render `JCODE_CATEGORIES` as section headers, filter `JCODE_CAPABILITIES` by `name+desc+keywords`. On pick, switch on `action.type`:

- `slash` → set composer value to `action.text`, focus, caret at end (mirror `pickBuiltin`). Do **not** auto-send: most slash commands need args (`/swarm on`, `/effort high`).
- `ui` → `action.fn` names an existing app function/button to invoke/click (`openSettings, pickFolderFlow, exportChatFlow, openSkillsMenu, onSend…`; button-click fns like `modelBtnClick` mean `.click()` that element). Launcher must guard `typeof fn === 'function'`.
- `stage` → `window.JStage[action.fn]?.()` (`replayDemo`, `stopDemo`); `toggleStage` = click `#stageToggleBtn`.
- `bridge` → `window.jcodeAPI[action.fn]?.()` with current chat cwd (`openTerminal`, `openExternal` needs a URL — prompt for it or seed composer instead).
- `prompt-seed` → insert `action.text` into composer and focus (agent tools with no slash: Gmail, Calendar, browser, MCP, panels, memory browse…). Never auto-send a seed with a trailing space expecting completion.
- `prompt` → send immediately (only for complete, safe prompts; none of the seeds should auto-send by default).
- `none` → toast `action.text`.

## 5. Gaps ranked (what to build next, highest value first)

1. **No discoverability surface at all (P0).** 82 capabilities, only 19 have buttons; the rest hide behind typing `/`. The Capabilities launcher itself fixes this — wire `capabilities-v2.js` into a palette (button + Ctrl/Cmd+K) dispatching per §4. No IPC needed.
2. **Agent-only tools have zero affordance (P0).** Gmail, Calendar, Browser, Web search/fetch, MCP, Panels, Schedule, Memory-browse, Session-search are powerful and completely invisible in Desktop. Launcher `prompt-seed` rows close most of the gap today; a follow-up pane per tool (inbox list, agenda, browser pane) needs new IPC in preload/main.
3. **Slash insert-only, no arg hints or execution feedback (P1).** `/swarm`, `/effort`, `/fast`, `/memory`, `/model` need arguments; insert-only leaves users guessing. Launcher should show arg hints in `desc` (already seeded for swarm/memory) and, where safe, pre-fill a complete form (`/swarm status`, `/git status`, `/memory status`).
4. **Missing builtins not in `BUILTIN_COMMANDS` (P1).** `/cancel, /cls, /observe, /splitview, /swarm-prompt, /refresh-model-list, /mobile, /merge, /triage, /poke, /improve, /refactor, /subscription, /overnight, /productivity, /transcript, /hotkeys, /colors…` are unreachable even via autocomplete today. Adding rows (done in the data file) + extending the builtin list is a 10-minute fix with outsized coverage gain.
5. **Todo/swarm state is invisible (P1).** The stage animates agents but there is no todo card, lane list, or worker status panel in Desktop; `/todo` output just lands as chat text. A read-only todo/swarm card fed by chat events is the highest-value new pane.
6. **Panel tool has no desktop host (P2).** The agent can open panels, but Desktop (Electron CSP `default-src 'self'`) has no panel surface — artifacts render as chat text. Needs a panel pane + bridge method.
7. **Skills are load-or-nothing (P2).** File skills appear only when installed on disk; no enable/disable, no descriptions browse, bundled skills (OMNI-DEV etc.) show only if copied. Launcher rows seed them; a skills browser needs `listSkills` results (already bridged — cheap win).
8. **Model picker is a static provider list (P2).** 18 hardcoded providers, no live catalog, no effort/fast controls, no subscription/usage. `/model refresh` + catalog IPC would fix.
9. **Schedule/overnight are fire-and-forget (P2).** No list/cancel/status UI for scheduled wakes or overnight runs; failures are silent. Needs bridge + list view.
10. **Session model mismatch (P3).** Desktop chats live in localStorage, separate from daemon sessions; session-search, resume, cloud handoff have no UI path. `/mobile` and `/remote` rows in the launcher are the interim answer.
11. **Settings thinness (P3).** No hotkeys list, no telemetry/auth/subscription controls, no MCP/Google connection status (Gmail/Calendar OAuth state is invisible until a tool call fails). A "Connections" section in Settings is the fix.
12. **No-key APIs undiscoverable (P3).** `apis.md` is a great agent reference but invisible to users; the launcher row covers it. (Note REST Countries now needs a free key.)

## 6. Notes / honesty

- "exposed: none" means *not reachable from Desktop*, not "does not exist in Jcode" — every such feature works in the terminal/SDK today.
- Slash entries are **insertions**, matching existing `pickBuiltin` behaviour; the launcher must not claim they execute in Desktop.
- Gmail/Calendar/browser/MCP/panel/schedule actions are prompt seeds, not direct calls — there is no IPC for them in `preload.js`. Building direct panes is follow-up work owned outside this lane.
- Skill slash names (`/omni-dev` etc.) assume the skill is installed in the jcode skills registry; if absent, the agent will say so. The launcher should feature them but tolerate absence.
