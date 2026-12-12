# Agent 8 - Electron Core Engineer: main.js / preload.js audit

Source root: `C:\Users\tasne\jcode-desktop` - read fully: `main.js` (243 lines),
`preload.js` (18 lines), `package.json`, `renderer/index.html`, renderer call sites
in `renderer/app.js`. Electron `33.4.11` (`node_modules/electron/package.json`).

**This file is the only artifact of this lane. `main.js` / `preload.js` were NOT
edited.** Every snippet below is a unified diff against the current line numbers so
root can paste/apply them one at a time and re-test. Priorities: **P0** = security
hole exploitable today, **P1** = hardening/polish that should land with P0,
**P2** = nice-to-have (tray, wider shortcuts).

---

## 1. Verdict summary

The core is better than most hand-rolled Electron shells: `contextIsolation: true`,
`nodeIntegration: false`, a narrow `contextBridge` surface, `shell: false` on every
spawn, a persisted-and-allowlisted theme, and a real CSP meta tag. The gaps are
the classic ones around that good core:

| # | Area | Severity | One-liner |
|---|------|----------|-----------|
| S1 | Navigation / window-open | **P0** | No `will-navigate`, no `setWindowOpenHandler`. Markdown links use `target="_blank"` (`renderer/app.js:46`) and land inside the app window, navigating the trusted UI to attacker-controlled HTML with the preload attached. |
| S2 | `sandbox` not set | **P0** | `webPreferences` (main.js:95-99) omits `sandbox: true`. Default is implicitly `true` in Electron 33 with `nodeIntegration:false`, but make it explicit so a future edit cannot silently unsandbox. |
| S3 | CSP inline script silently dead | **P0 (correctness)** | `renderer/index.html:7` has an inline theme-bootstrap `<script>`, but CSP on line 8 is `script-src 'self'` with no hash. The inline script is **blocked**, so pre-hydration theme flash returns (FOUC) - the exact thing that script exists to prevent. Either hash it or move it to `theme-boot.js`. |
| S4 | CSP gaps | P1 | No `object-src`, `base-uri`, `form-action`, `frame-ancestors`. `style-src 'unsafe-inline'` is load-bearing (renderer uses inline `style=` everywhere) - keep, but pin the rest. `img-src data:` is needed for canvas/data images. |
| S5 | Permissions too broad by default | P1 | `setPermissionRequestHandler`/`CheckHandler` (main.js:103-104) allow `media`/`speech`/`microphone` for **any** origin/frame. Since only `file://` is ever loaded this is mostly moot today - but tie it to the app origin so a navigated page cannot claim the mic. |
| S6 | No sender validation on IPC | P1 | Every `ipcMain.handle/on` accepts any sender. With S1 fixed the only sender is the app window, but defence-in-depth: assert `event.senderFrame.url` starts with the renderer path (or `event.sender === win.webContents`). Cheap, paste-and-forget. |
| S7 | `chat:send` arg injection (bounded) | P1 | `message` is pushed as a single argv element with `shell:false` - safe from shell injection. But `sessionId`/`provider`/`model` go straight into argv (`-p`, `-m`, `--resume`). A renderer bug or prompt-crafted value like `provider = "--evil"` becomes a flag. Allowlist-validate them. `cwd` is existsSync-checked - good - but also constrain to an absolute, existing directory. |
| S8 | `open-terminal` spawns via `cmd /c start` | P1 | (main.js:142) `spawn('cmd.exe', ['/c','start',...], {shell:false})` is awkward; `/c start` re-parses. Prefer `shell.openExternal('file:///' + cwd)`? No - that opens Explorer. Keep cmd but pass cwd only (already done) and document why. Low risk as-is; note only. |
| S9 | `check-jcode` no timeout | P1 | (main.js:131-137) If the binary hangs, the promise never resolves and the UI sits on "checking...". Add a 5s kill/timeout. |
| S10 | Preload leaks listeners | P1 | `onChatEvent` (preload.js:5) adds a listener every call, returns no unsubscribe. Renderer calls it once at boot (app.js:648) so this is latent, but any re-subscribe leaks. Return an unsubscribe function. |
| S11 | Voice runs never cleaned on quit | P1 | `voiceRuns` children are `detached + unref` (main.js:152-154) and still running after the app quits. Kill them in `before-quit`. Same for the `runs` map on `window-all-closed` - already done (line 119) but only for chat runs. |
| S12 | `openExternal` returns nothing, no validation feedback | P2 | (main.js:146) Fine, but `shell.openExternal` failures are silent. Return the promise result so renderer can toast. Also validate with `new URL(url)` instead of a regex (regex is OK; URL parse is stricter and rejects `https:javascript:` oddities). |
| S13 | Stale/error spawn leaks in `runDemo` | P2 | Demo timer is stored in `runs` with a fake `{kill}` - works, but `chat:stop` for a demo id before first tick is fine. No action needed; noted for completeness. |
| S14 | No `app.requestSingleInstanceLock` | P1 | Double-launch = two windows fighting over `theme.json` writes and skill sync. Add the lock + `second-instance` focus/restore. |
| S15 | No crash/reload recovery | P2 | No `render-process-gone` / `unresponsive` handler. A crashed renderer = dead window with no recovery path except kill. Add `did-fail-load` logging Log now; do not auto-reload in a loop (see 3.6). |

### What is already right (do not regress)

- `contextIsolation: true`, `nodeIntegration: false` (main.js:97-98).
- Preload exposes only named, minimal functions - no `ipcRenderer` passthrough, no
  channel-name wildcard (preload.js:2-18). This is the correct pattern.
- All spawns use `shell: false` and array argv (main.js:132, 142, 152, 182).
- `shell.openExternal` gated to `^https?://` (main.js:146).
- Theme mode allowlisted to `light|dark|system` in both load and apply (main.js:14, 17).
- Permission handlers deny-by-default except media/speech/mic (main.js:103-104).
- Windows hidden for background children (`windowsHide: true`, main.js:132/182).
- `win.removeMenu()` (main.js:101) - no native menu leaking accelerators.
- CSP meta exists at all (`default-src 'self'`) - many shells skip this entirely.

---

## 2. P0 diffs - apply first

### 2.1 S1+S2+S5: lock navigation, externalise links, sandbox, origin-pin permissions

Renderer markdown produces `<a target="_blank">` (app.js:46). Without a
`setWindowOpenHandler`, Electron opens a **new BrowserWindow with default
webPreferences** (no preload by default, but still an in-app window on an external
origin), and a normal left-click navigation (`will-navigate`) can equally take the
main window off-origin. Fix both in `createWindow()`, right after `win.loadFile`:

```diff
--- a/main.js
+++ b/main.js
@@
     webPreferences: {
       preload: path.join(__dirname, 'preload.js'),
       contextIsolation: true,
       nodeIntegration: false,
+      sandbox: true,
+      webSecurity: true,
     },
   });
   win.removeMenu();
   try { win.maximize(); } catch {}
-  win.webContents.session.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media' || permission === 'speech' || permission === 'microphone'));
-  win.webContents.session.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'speech' || permission === 'microphone');
+  // --- navigation lock (S1) -------------------------------------------------
+  // The app window must never leave file://.../renderer/. External links go to
+  // the OS browser. Without this, a target=_blank markdown link opens a second
+  // in-app BrowserWindow on an attacker origin.
+  const APP_ORIGIN = path.resolve(__dirname, 'renderer') + path.sep;
+  const isAppUrl = (u) => { try { return path.resolve(decodeURIComponent(new URL(u).pathname)).startsWith(APP_ORIGIN); } catch { return false; } };
+  win.webContents.on('will-navigate', (e, url) => { if (!isAppUrl(url)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
+  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
+  // --- permissions: app origin only (S5) ------------------------------------
+  const MEDIA = new Set(['media', 'speech', 'microphone']);
+  win.webContents.session.setPermissionRequestHandler((_wc, permission, cb, details) => cb(MEDIA.has(permission) && isAppUrl(details?.requestingUrl || '')));
+  win.webContents.session.setPermissionCheckHandler((_wc, permission, details) => MEDIA.has(permission) && isAppUrl(details?.requestingUrl || ''));
   win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
```

Notes for root:
- `details.requestingUrl` is available in Electron 33 permission handlers. If it
  is ever empty for `file://` frames, the mic stops working - test dictate +
  live-voice after applying (app.js:490, 526-533). Fallback if empty:
  `const ok = !details?.requestingUrl || isAppUrl(details.requestingUrl);`
- `sandbox: true` is already the effective default here (Electron >= 20 with
  `nodeIntegration:false`), but pinning it prevents a future edit from silently
  dropping it. The preload uses only `contextBridge`/`ipcRenderer`, which are
  available in a sandboxed preload - no `require('fs')` in preload, so this is safe.

### 2.2 S3+S4: fix CSP (inline bootstrap script is currently blocked)

`renderer/index.html:7-8`:

```html
<script>try{var t=JSON.parse(localStorage.getItem('jcode-desktop-v1')||'{}');...}catch(e){}</script>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">
```

The inline script does not match `script-src 'self'`, so Chromium blocks it and
the dark-theme flash-of-wrong-theme is back. Two options:

**Option A (preferred, no hash churn): move bootstrap to its own file.**
Create `renderer/theme-boot.js` with the exact inline body, replace line 7 with
`<script src="theme-boot.js"></script>` (must stay before the stylesheets and
before `<body>` renders). No CSP change needed for the script.

**Option B (one-line, brittle):** add the measured hash of the current inline
body to `script-src`:
`script-src 'self' 'sha256-Uwq/8YvEFZZ1Fl/2RW75r4FjgKRFTd5xpXnif94QP3A=;`
Any future edit to that inline script silently re-breaks it. Only use B if root
does not want a new file.

Either way, strengthen the policy (both options):

```diff
--- a/renderer/index.html
+++ b/renderer/index.html
@@
-<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">
+<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'">
```

Keep `style-src 'unsafe-inline'`: renderer sets inline `style=` attributes
throughout `app.js`/`stage.js`, so removing it breaks layout. `img-src data:` is
needed for canvas-generated images. `font-src` defaults to `self` via
`default-src`, which is correct (no webfonts are loaded).

---

## 3. P1 diffs - IPC validation, timeouts, lifecycle

### 3.1 S6: sender guard for every handler

Add once near the top (after `let themeMode`):

```js
// Only the app window may talk IPC. Defence-in-depth on top of S1: even if a
// future navigation bug lands a foreign page in a webContents, it gets nothing.
function senderOk(e) { try { return !!win && !win.isDestroyed() && e.sender === win.webContents; } catch { return false; } }
```

Then guard each handler. Example for the two `ipcMain.on` chat channels and one
`handle` (apply the same one-liner to all: `window:*`, `pick-folder`,
`check-jcode`, `open-terminal`, `open-external`, `voice:*`, `set-theme`,
`list-skills`):

```diff
-ipcMain.handle('window:minimize', () => win && win.minimize());
+ipcMain.handle('window:minimize', (e) => { if (!senderOk(e)) return; win && win.minimize(); });
```

```diff
-ipcMain.on('chat:send', (_e, { id, message, cwd, sessionId, provider, model, demo }) => {
+ipcMain.on('chat:send', (e, payload) => {
+  if (!senderOk(e)) return;
+  const { id, message, cwd, sessionId, provider, model, demo } = payload || {};
+  if (typeof id !== 'string' || !id || typeof message !== 'string') return;
```

(The destructuring change also stops a malformed payload from throwing in main.)

### 3.2 S7: validate argv-bound fields in `chat:send`

Insert after the destructure in `chat:send`, before `const args = [...]`:

```js
  // argv-bound fields: allowlist so a crafted value cannot become a jcode flag.
  const safeId = /^[A-Za-z0-9._-]{1,128}$/;
  const safeTok = /^[A-Za-z0-9._:/?@+=-]{1,200}$/; // provider/model/session ids
  const sSession = sessionId && safeTok.test(String(sessionId)) ? String(sessionId) : null;
  const sProvider = provider && provider !== 'auto' && safeTok.test(String(provider)) ? String(provider) : null;
  const sModel = model && safeTok.test(String(model)) ? String(model) : null;
  const sCwd = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) && fs.statSync(cwd).isDirectory() ? cwd : undefined;
```

Then use `sSession`/`sProvider`/`sModel`/`sCwd` in place of the raw values when
building `args` and the spawn options. Apply the same `sCwd` treatment in
`voice:*` and `list-skills` (they already `existsSync`-check; adding
`isAbsolute + isDirectory` closes the "cwd is a file" edge).

### 3.3 S9: `check-jcode` timeout

```diff
 ipcMain.handle('check-jcode', () => {
   const bin = findJcode();
   return new Promise((resolve) => {
     const p = spawn(bin, ['--version'], { windowsHide: true });
     let out = '';
+    const timer = setTimeout(() => { try { p.kill(); } catch {} resolve({ ok: false, bin, version: '' }); }, 5000);
     p.stdout.on('data', (d) => out += d);
     p.stderr.on('data', (d) => out += d);
-    p.on('error', () => resolve({ ok: false, bin, version: '' }));
-    p.on('close', (code) => resolve({ ok: code === 0, bin, version: out.trim().split('\n')[0] || '' }));
+    p.on('error', () => { clearTimeout(timer); resolve({ ok: false, bin, version: '' }); });
+    p.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, bin, version: out.trim().split('\n')[0] || '' }); });
   });
 });
```

(Guard against double-resolve: add a `let done = false;` flag if you want to be
pedantic - Promise/resolve is idempotent, so the simple version is fine.)

### 3.4 S10: preload unsubscribe

```diff
--- a/preload.js
+++ b/preload.js
@@
-  onChatEvent: (cb) => ipcRenderer.on('chat:event', (_e, data) => cb(data)),
+  onChatEvent: (cb) => { const h = (_e, data) => cb(data); ipcRenderer.on('chat:event', h); return () => ipcRenderer.removeListener('chat:event', h); },
```

Renderer currently discards the return value (app.js:648) - backward compatible.

### 3.5 S11+S14: lifecycle - single instance + kill everything on quit

```diff
 const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme } = require('electron');
+// Single instance: a second launch focuses the first window instead of
+// spawning a rival that fights over theme.json / skill sync (S14).
+if (!app.requestSingleInstanceLock()) app.quit();
+app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
```

And extend the existing `window-all-closed` handler (main.js:119) - or better,
add a `before-quit` that also covers voice runs (S11):

```js
app.on('before-quit', () => {
  for (const [, ch] of runs) { try { ch.kill(); } catch {} }
  runs.clear();
  for (const [, ch] of voiceRuns) { try { ch.kill(); } catch {} }
  voiceRuns.clear();
});
```

Note: `voiceRuns` is declared at main.js:147, after `app.on('window-all-closed')`
at line 119. `before-quit` callbacks run later, so referencing `voiceRuns` inside
the closure is fine (const hoisting/TDZ only bites if accessed before line 147
executes, which a quit event cannot be). Keep `window-all-closed` as-is.

### 3.6 S15 (cheap version): log renderer crashes

```js
win.webContents.on('render-process-gone', (_e, details) => { console.error('[renderer gone]', details.reason); });
win.webContents.on('unresponsive', () => { console.warn('[renderer unresponsive]'); });
```

Do **not** auto-reload in a loop - a crash-looping page would spin forever. Log
now; a "Reload" recovery button is a renderer feature, not a main-process concern.

---

## 4. Window polish (todo lane 2)

### 4.1 Current state - mostly good

- `width:1400, height:900, minWidth:1100, minHeight:640, maximized:true` +
  explicit `win.maximize()` (main.js:89-90, 102). `maximized:true` + a later
  `maximize()` is redundant but harmless.
- `titleBarStyle:'hidden'` + `titleBarOverlay` synced to theme in
  `applyNativeTheme` (main.js:22, 94) - symbols stay visible on both themes. Good.
- `backgroundColor` seeded from `nativeTheme.shouldUseDarkColors` before load
  (main.js:86, 92) - no white flash on dark systems. Good.
- Icon: `assets/icon.ico` is a proper multi-resolution ICO (verified: 256/128/64/
  48/32/16 entries, 198 KB). It is also the builder icon (`package.json:32`).
  **Do not replace it with a PNG** - Windows taskbar/jump-list needs the ICO.

### 4.2 Issues + fixes

**(a) Maximize button icon never reflects state.** Renderer sets a static square
icon on `#winMax` (app.js:116) and main's `window:maximize` handler toggles
without telling the renderer (main.js:123). Patch: after toggling, notify.

```diff
-ipcMain.handle('window:maximize', () => { if (!win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); });
+ipcMain.handle('window:maximize', () => { if (!win || win.isDestroyed()) return; win.isMaximized() ? win.unmaximize() : win.maximize(); });
```
plus, in `createWindow()` after `win.loadFile(...)`:
```js
  const emitMax = () => { if (win && !win.isDestroyed()) win.webContents.send('window:maxstate', win.isMaximized()); };
  win.on('maximize', emitMax); win.on('unmaximize', emitMax);
```
preload: `onMaxState: (cb) => { const h = (_e, v) => cb(v); ipcRenderer.on('window:maxstate', h); return () => ipcRenderer.removeListener('window:maxstate', h); },`
renderer: swap `#winMax` icon between square/restore glyphs on the event (and
initialise from a `window:is-maximized` invoke if root wants it perfect on first
paint - the `maximize` event fires on the initial `win.maximize()` so the
listener above covers it).

**(b) No `show: false` / `ready-to-show` gating.** Window appears immediately
with `backgroundColor` as the only pre-paint defence. That is acceptable here
because `loadFile` is local and fast, but on a cold/slow disk the empty themed
window sits there. Optional polish:

```js
// in createWindow, add `show: false` to BrowserWindow opts, then:
win.once('ready-to-show', () => win.show());
```
Only adopt if root also handles the maximized case (show + maximize race can
flash a small window). Given `maximized:true` is already set, `ready-to-show`
fires after maximisation - test before keeping.

**(c) `minWidth: 1100` is wide.** On a 1366px laptop the stage split (chat +
stage columns) will be cramped but usable; below 1100 the window cannot shrink
at all. If root wants small-window support, drop `minWidth` to ~760 and let the
renderer media queries hide the stage column. Renderer call: check
`renderer/styles.css` breakpoints before changing - **do not change blindly**.

**(d) Double-click titlebar to maximize** is missing (native behaviour is
suppressed by `titleBarStyle:'hidden'`). Renderer fix:
`$('.titlebar-drag')` / topbar `dblclick` -> `window.jcodeAPI.maximize()`.
One line in app.js next to the existing `#winMax` handler (app.js:634).

**(e) Persist window bounds.** Currently always opens maximised at 1400x900
defaults. Persisting bounds conflicts with the Claude-like always-maximised UX;
skip unless root wants it. If wanted: `electron-store`-free manual JSON in
`userData` mirroring the existing `theme.json` pattern (main.js:11-15).

---

## 5. Global shortcuts

### 5.1 Current state

- **No `globalShortcut` registration anywhere** in main.js. The app has zero
  system-wide shortcuts today.
- Renderer-local shortcuts: `Ctrl/Cmd+N` new chat, `Escape` close menus/modal
  (app.js:636-639); composer Enter/Shift+Enter handling around app.js:449+.
  These work only while the app window is focused - `Ctrl+N` in particular is
  unreliable in Electron because the native menu (removed at main.js:101) would
  normally own it; with the menu removed the renderer handler does fire. Keep it,
  but note it will **not** fire when the window is unfocused/minimised - which is
  exactly what a global shortcut is for.

### 5.2 Recommendation: one global shortcut, off by default is fine

Register `CommandOrControl+Shift+J` to summon/focus the window. `J` alone with
Ctrl+Shift is unoccupied on Windows and memorable. Do **not** bind naked
`Ctrl+N`-style chords globally - they steal keys from every other app.

```diff
-const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme } = require('electron');
+const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, globalShortcut } = require('electron');
```

In `app.whenReady().then(...)` (main.js:118), after `createWindow()`:

```js
  try {
    const ok = globalShortcut.register('CommandOrControl+Shift+J', () => {
      if (!win || win.isDestroyed()) { createWindow(); return; }
      if (win.isMinimized()) win.restore();
      win.show(); win.focus();
    });
    if (!ok) console.warn('[shortcut] CommandOrControl+Shift+J already taken by another app');
  } catch (e) { console.warn('[shortcut]', e.message); }
```

And unregister on quit (required hygiene - Electron does this on exit, but be explicit):

```js
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });
```

Notes:
- `register` returning `false` (chord taken) must not crash startup - handled above.
- If root later adds a tray (section 6), this shortcut + tray "Show" are the same action; factor into one `summonWindow()` function.
- Renderer-side `Ctrl+N` (app.js:637) stays as the in-app accelerator. Optionally
  also add in-app `Ctrl+K` command palette later - renderer-only change, no IPC needed.

---

## 6. Tray: not present - recommendation is NO (for now)

There is **no Tray** in main.js today, and the app's UX is "window closes =
app quits" (main.js:119). Adding a tray changes the close semantics: the red X
would hide to tray instead of quitting, which surprises users of a chat client.

Recommendation: **do not add a tray unless root explicitly wants
close-to-tray.** If wanted later, the minimal correct implementation is:

```js
const { Tray, Menu, nativeImage } = require('electron');
// after createWindow():
let tray = null;
try {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.ico')));
  tray.setToolTip('Jcode');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show Jcode', click: () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
  tray.on('click', () => { if (win && !win.isDestroyed()) { win.isVisible() ? win.hide() : win.show(); } });
} catch (e) { console.warn('[tray]', e.message); }
```

...plus changing `window:close` (main.js:124) to `win.hide()` and
`window-all-closed` to not quit while tray exists, plus a persisted
"minimise to tray" setting. That is a product decision, not a patch - flagged
here so root can decide consciously rather than discover the absence.

---

## 7. IPC surface vs renderer needs

### 7.1 Full inventory (preload.js <-> main.js <-> renderer)

| Channel | Dir | Preload API | Renderer use | Main handler |
|---------|-----|-------------|--------------|--------------|
| `chat:send` | R->M fire/forget | `sendChat` | app.js:525ff | main.js:173 `ipcMain.on` |
| `chat:stop` | R->M | `stopChat` | app.js:463 | main.js:228 |
| `chat:event` | M->R push | `onChatEvent` | app.js:648 | main.js:185/234 `send` |
| `pick-folder` | invoke | `pickFolder` | app.js:550 | main.js:125 |
| `check-jcode` | invoke | `checkJcode` | app.js:649 | main.js:129 |
| `open-terminal` | invoke | `openTerminal` | app.js:554 | main.js:140 |
| `open-external` | invoke | `openExternal` | **no call site found** | main.js:146 |
| `set-theme` | invoke | `setTheme` | app.js:237 | main.js:162 |
| `list-skills` | invoke | `listSkills` | app.js:325 | main.js:168 |
| `voice:dictate` | invoke | `dictate` | app.js:490 | main.js:159 |
| `voice:live` | invoke | `liveVoice` | app.js:526-533 | main.js:160 |
| `voice:stop` | invoke | `stopVoice` | app.js:528 | main.js:161 |
| `window:minimize` | invoke | `minimize` | app.js:633 | main.js:122 |
| `window:maximize` | invoke | `maximize` | app.js:634 | main.js:123 |
| `window:close` | invoke | `close` | app.js:635 | main.js:124 |

Findings:
1. **`openExternal` is exposed but never called by the renderer** (markdown
   links use `target="_blank"`, app.js:46). After S1, links route through main's
   `setWindowOpenHandler` instead - so either wire actual `<a>` clicks to
   `openExternal` in the renderer, or drop it from preload. Keeping an unused
   privileged API (OS-browser launch) in the bridge is needless surface. If root
   keeps it, the renderer should call it from a delegated click handler on
   `a[href^="http"]` - that also gives a single place to show a toast.
2. **Every other preload method has a live renderer call site.** No dead APIs
   besides `openExternal`. Good hygiene overall.
3. **Renderer needs that have NO IPC today** (do not add speculatively;
   listed so root can prioritise):
   - Copy-to-clipboard already uses `navigator.clipboard` (app.js:215, 558, 586)
     - works in Electron with `file://` + the permission handler as-is. No IPC needed.
   - Export-as-file: `exportChatFlow` (app.js:555-558) copies Markdown to the
     clipboard instead of a Save dialog. A real `dialog.showSaveDialog` +
     `fs.writeFile` IPC would be a genuine improvement if root wants "Save .md".
   - Notifications when a chat finishes in background - renderer could use the
     web `Notification` API, but it needs the `notifications` permission path
     tested; currently the permission handler would **deny** it (main.js:103-104
     only allows media/speech/mic). Add `'notifications'` to the allowlist in
     section 2.1 only if root adds background-completion toasts.
   - `window:maxstate` push (section 4.2a) - new channel, additive, safe.
4. **Channel naming** is consistent (`domain:action`, kebab for singles). Keep it.
5. **`chat:send`/`chat:stop` use `ipcMain.on` (fire-and-forget)** while everything
   else uses `handle`. That is correct for streaming chat (results come back on
   `chat:event`). No change.

### 7.2 Preload hardening diff (combined P1 items)

```diff
--- a/preload.js
+++ b/preload.js
@@
 const { contextBridge, ipcRenderer } = require('electron');
 contextBridge.exposeInMainWorld('jcodeAPI', {
   sendChat: (payload) => ipcRenderer.send('chat:send', payload),
   stopChat: (id) => ipcRenderer.send('chat:stop', id),
-  onChatEvent: (cb) => ipcRenderer.on('chat:event', (_e, data) => cb(data)),
+  onChatEvent: (cb) => { const h = (_e, data) => cb(data); ipcRenderer.on('chat:event', h); return () => ipcRenderer.removeListener('chat:event', h); },
+  onMaxState: (cb) => { const h = (_e, v) => cb(v); ipcRenderer.on('window:maxstate', h); return () => ipcRenderer.removeListener('window:maxstate', h); },
   pickFolder: () => ipcRenderer.invoke('pick-folder'),
   checkJcode: () => ipcRenderer.invoke('check-jcode'),
   openTerminal: (cwd) => ipcRenderer.invoke('open-terminal', cwd),
   openExternal: (url) => ipcRenderer.invoke('open-external', url),
   setTheme: (payload) => ipcRenderer.invoke('set-theme', payload),
   listSkills: (cwd) => ipcRenderer.invoke('list-skills', cwd),
   dictate: (cwd) => ipcRenderer.invoke('voice:dictate', cwd),
   liveVoice: (cwd) => ipcRenderer.invoke('voice:live', cwd),
   stopVoice: (kind) => ipcRenderer.invoke('voice:stop', kind),
   minimize: () => ipcRenderer.invoke('window:minimize'),
   maximize: () => ipcRenderer.invoke('window:maximize'),
   close: () => ipcRenderer.invoke('window:close'),
 });
```

Freeze the exposed object so page JS cannot mutate the bridge:
append `.value` freeze is unnecessary - `exposeInMainWorld` already copies a
snapshot; mutating `window.jcodeAPI` in page scope does not affect main. Skip.

Delete `openExternal` from preload **only** if root chooses the
`setWindowOpenHandler`-only routing (section 2.1) and removes the renderer call
expectation. If both are kept, no harm beyond unused surface.

---

## 8. package.json build config audit

Current (`package.json:17-57`): appId `dev.jcode.desktop`, productName `Jcode`,
files `main.js, preload.js, assets/**, renderer/**, package.json`, NSIS
per-user (`perMachine:false`), desktop+start-menu shortcuts, `oneClick:false`,
`allowToChangeInstallationDirectory:true`, targets `nsis+x64` and `dir+x64`,
artifact `Jcode-Setup-${version}.${ext}`. Scripts: `start`, `dist`, `dist:dir`.

### 8.1 Findings

| # | Sev | Issue |
|---|-----|-------|
| B1 | P1 | `files` includes `renderer/**` wholesale. `renderer/` currently holds `logo-full.jpg`, `swarm-mesh.jpg` reference art, etc. Everything ships. Harmless functionally, but bloats the installer and ships unused reference assets. Restrict to the HTML/CSS/JS/images actually referenced, or accept the size. |
| B2 | P1 | No `asar` setting - defaults to `true` (good). Explicit is better: `"asar": true` prevents a future default-flip surprise and makes the intent auditable. |
| B3 | P1 | No signing config (`win.certificateFile` / `signtoolOptions`). Unsigned NSIS => SmartScreen warnings for every user. Out of scope for a code patch (needs a cert), but root should know this is the #1 install-friction item. |
| B4 | P2 | `directories.output: "dist"` collides conceptually with the `dist` npm script name. Cosmetic only. |
| B5 | P2 | No `publish` config - no auto-update channel. Fine for sideload; note for root. |
| B6 | P2 | `version: "1.0.0"` is hardcoded and must be bumped manually per release. Consider deriving from git tag in CI later. Not a code fix now. |
| B7 | info | Icon `assets/icon.ico` verified multi-res (256..16). Builder `win.icon` points at it (package.json:32). Correct. |
| B8 | info | `"private": true` - correct, prevents accidental npm publish. |
| B9 | info | No `electronDist`/rebuild concerns - no native deps; `allowScripts` pins electron's postinstall. Fine. |

### 8.2 Diff (B1+B2 only - zero-risk)

```diff
--- a/package.json
+++ b/package.json
@@
   "build": {
     "appId": "dev.jcode.desktop",
     "productName": "Jcode",
     "copyright": "Jcode",
+    "asar": true,
     "files": [
       "main.js",
       "preload.js",
       "assets/**",
       "renderer/**",
       "package.json"
     ],
```

For B1, if root wants the leaner installer, replace `"renderer/**"` with an
explicit list matched to what `index.html`/`app.js`/`stage.js` actually load:
`renderer/index.html`, `renderer/app.js`, `renderer/stage.js`,
`renderer/styles.css`, `renderer/stage.css`, `renderer/logo.png`,
`renderer/swarm-mesh.jpg` (stage art), and `renderer/theme-boot.js` if option
2.2-A is adopted. **Verify with a `dist:dir` build + run before committing to
the explicit list** - a missed asset is a broken window with no console hint
beyond a 404 in devtools.

Signing (B3) is a release-process decision: add `win.certificateFile` +
`certificatePassword` (env/CI secret) when a code-signing cert exists. No diff
proposed here because a placeholder cert path would break local `npm run dist`.

---

## 9. Suggested apply order for root

1. **P0-2.1** navigation lock + sandbox + permission origin-pin. Test: click a
   markdown link (OS browser opens, app window untouched), dictate, live voice.
2. **P0-2.2** CSP - prefer Option A (`theme-boot.js`), then the meta-tag
   strengthening. Test: dark-mode launch has no light flash; open DevTools
   console and confirm zero CSP violations on load.
3. **P1-3.x** sender guard + argv validation + `check-jcode` timeout + preload
   unsubscribe + lifecycle (single-instance, before-quit cleanup). Test: normal
   chat send/stop, folder pick, theme toggle, voice start/stop, double-launch.
4. **P1-4.2a** maximize-state push + preload `onMaxState`. Test: winMax icon swaps.
5. **P1-5.2** global shortcut `Ctrl+Shift+J`. Test: summon from unfocused state;
   confirm no crash if chord is taken (simulate by binding it in another app first).
6. **P1-8.2** `asar:true`. Rebuild `dist:dir`, launch from `dist/`.
7. **Decide-then-maybe**: tray (section 6), export-to-file IPC (7.1.3),
   explicit renderer file list (8.1/B1), window-bounds persistence (4.2e).

---

## 10. Testing checklist (after root applies diffs)

- [ ] `npm start` - window maximised, themed correctly, no white flash.
- [ ] DevTools console: no CSP violation reports (validates 2.2); check
      `chrome://` policy via `document.querySelector('meta[http-equiv]')`.
- [ ] Chat send streams tokens; Stop button kills the child (3.1 must not block it).
- [ ] Markdown `https://` link opens in OS browser, app window stays put (2.1).
- [ ] `Ctrl+Shift+J` summons window from minimised/other-app focus (5.2).
- [ ] Launch app twice: second launch focuses first window, no duplicate (3.5).
- [ ] Quit with a chat running and voice running: no orphan `jcode` processes
      in Task Manager afterwards (3.5).
- [ ] `npm run dist:dir` builds; run the unpacked exe from `dist/`; quit cleanly.

*End of Agent 8 audit. Owned file: `docs/agents/electron-core.md` only.*
