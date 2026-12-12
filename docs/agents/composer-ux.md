# Composer UX (Agent 5) — composer-v2

## Existing composer (read-only)
`renderer/index.html:63-76`: `.composer-wrap > .composer > textarea#composerInput + .composer-bar` (`#skillsBarBtn`, `#attachBtn`, `#modelBtn`, `#micBtn`, `#liveBtn`, `#sendBtn`) + `#composerFoot`.
`renderer/app.js`: `autoGrow`/`updateComposer`/`onSend` (Enter send, Shift+Enter newline, stop while streaming), slash popup (`.slash-pop`, ArrowUp/Down+Tab/Enter+Esc, `BUILTIN_COMMANDS` + `S.skills` file skills), skills menu, dictation (`SpeechRecognition` fallback `jcodeAPI.dictate`) and live voice (`jcodeAPI.liveVoice`). `renderer/styles.css:213-235,271`: `.composer` (radius 18px), `.send-btn`, `.slash-pop`, theme tokens (`--clay`, `--surface-*`, `--text-*`, `--border-*`, `--shadow-*`, `--focus-ring`).

## Deliverables (new files only)
- `renderer/composer-v2.css` — `.cv2*` scoped styles using existing tokens (dark-mode safe via `data-theme`), focus ring, recording pulse, mode pills, chips, hints, popup, `prefers-reduced-motion`, narrow-width collapse.
- `renderer/composer-v2.js` — `window.initComposerV2(rootEl, hooks)` guarded/no-throw (returns `null` on failure, idempotent via `data-cv2-init`), returning `{destroy, focus, setMode, getMode, openSlash, setStreaming, setAttachments, refresh}`.

## UX delivered
- **Clean input**: auto-grow (max 200px), placeholder preserved, focus-within ring.
- **Attach / mic / send**: reuses existing `#attachBtn`/`#micBtn`/`#liveBtn`/`#sendBtn` when present (app.js keeps ownership of dictation/stop); creates hook-backed buttons otherwise. Send disabled state syncs with input; turns into stop styling when `hooks.isStreaming()`.
- **Mode selector**: `Ask | Plan | Build` segmented pill (`hooks.onMode(mode)`, `initialMode`).
- **Slash + skills popup**: `/` query filters `hooks.getSkills()` + `hooks.getCommands()` + builtins (`/plan /swarm /skills /commands /help`); grouped Skills/Commands, keyboard nav, foot hints; `onSlashQuery`/`onSlashPick` hooks.
- **Voice**: styling/state hooks only — `.recording` class on mic/live buttons as set by app.js; click falls through when no `hooks.onMic`.
- **Keyboard hints**: Enter send · Shift+Enter newline · `/` commands · Esc close (appended to `.composer-foot` when present).

## Hooks (all optional)
`onSend(text)->false?`, `onMode(mode)`, `onAttach()`, `onRemoveAttachment(item)`, `onMic(btn)`, `onSlashQuery(q)`, `onSlashPick(item)`, `getSkills()`, `getCommands()`, `isStreaming()`, `attachments()`, `initialMode`.

## Integration (coordinator, not done here — existing files untouched)
```html
<link rel="stylesheet" href="composer-v2.css"> <!-- after styles.css/stage.css -->
<script src="app.js"></script>
<script src="composer-v2.js"></script>
<script>window.initComposerV2 && initComposerV2(document.querySelector('.composer'), hooks);</script>
```
Note: v2 binds its own Enter/submit only when no existing `#sendBtn` handler path is relied on via hooks; with current markup it syncs state and popup while app.js still owns send/stop/dictation. Double-binding Enter is prevented in practice because v2 `submit()` no-ops without `hooks.onSend` text consumption beyond clearing only on hook success — coordinator should wire `onSend` to app.js `onSend` and drop the duplicate listener if both are active.
