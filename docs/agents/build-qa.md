# Build & QA — Agent 10/10 (verify-v2)

Owner lane: `scripts/verify-v2.cmd` + this file only. No app files edited.
Source root: `C:\Users\tasne\jcode-desktop` — `package.json` (`main: main.js`,
scripts `start` / `dist` / `dist:dir`, electron 33.4.11, electron-builder
25.1.8, build.files = main.js, preload.js, assets/**, renderer/**,
package.json, win.icon = assets/icon.ico, output = dist) and `main.js`
(loads `preload.js`, `assets/icon.ico`, `renderer/index.html`) were read.

## How to run

```bat
scripts\verify-v2.cmd          :: quick: toolchain + node --check + JSON + assets
scripts\verify-v2.cmd pack     :: quick + electron-builder --win dir --x64
scripts\verify-v2.cmd full     :: alias for pack
```

Pure Windows `cmd.exe` (no PowerShell, no bash). Exit `0` = no FAIL-level
items, `1` = at least one failure. WARNs (fresh clone, no node_modules)
do not fail the run. The script `cd`s to the repo root relative to itself,
so it works from any cwd.

Note on `FINAL_EXIT` in captured shell output: when scripting callers wrap
`scripts\verify-v2.cmd & echo FINAL_EXIT:%ERRORLEVEL%`, a trailing native
command can mask the code. In an interactive `cmd` prompt after running the
script directly, `%ERRORLEVEL%` is the script's exit code above. The
script itself uses `endlocal & exit /b 1` on failure and `exit /b 0` on
pass — verified below (pack run printed `RESULT: failures=1 / VERDICT:
FAIL`; its inner builder exit was 1).

## What it checks

1. **Toolchain** — `node` and `npm` on PATH (`where node`), both versioned.
2. **Syntax** — `node --check` on every app JS file (node_modules excluded):
   `main.js`, `preload.js`, `renderer\app.js`, `renderer\stage.js`.
3. **package.json** parses as JSON (`node -e JSON.parse(...)`).
4. **Referenced assets exist** — refs traced from source, not guessed:
   - `main.js`: `preload.js`, `assets\icon.ico`, `renderer\index.html`
   - `renderer\index.html` lines 9-11, 19, 80, 120-121: `renderer\logo.png`
     (favicon + sidebar `logo-img`), `renderer\styles.css`,
     `renderer\stage.css`, `renderer\swarm-mesh.jpg`, `renderer\app.js`,
     `renderer\stage.js`
   - `renderer\app.js` line 196: `logo.png` (empty-state spark image)
   - `package.json` build block: `main.js`, `preload.js`, `assets/**`,
     `renderer/**`, `assets\icon.ico`
   - Toolchain (WARN only): `node_modules\electron\dist\electron.exe`,
     `node_modules\.bin\electron-builder.cmd`
   - Optional (WARN only): `assets\logo-256.png`, `renderer\logo-full.jpg`,
     `assets\logo.jpg`, `assets\swarm-mesh.jpg` — present on disk, not
     referenced by the current HTML/main, so a miss warns instead of failing.
5. **Package (pack mode only)** — `call npm run dist:dir`
   (= `electron-builder --win dir --x64`, config from package.json `build`),
   then asserts `dist\win-unpacked\Jcode.exe` exists and prints its size.

Script bug found and fixed during this run: first version called
`:check_file` / `:check_warn_file` subroutines from inside the asset loop
and cmd reported `The system cannot find the batch label specified` while
still printing PASS with asset lines silently dropped. Asset checks are
now inlined in the two `for` loops; the re-run (below) lists every asset
and exits 0 cleanly. Lesson recorded so nobody reintroduces label calls
from a parenthesised loop in this file.

## Actual results — 2026-12-11 (node v26.13.1, npm 11.20.0)

Direct `node --check` run before writing the script:

| File | Result |
|---|---|
| `main.js` | OK (exit 0) |
| `preload.js` | OK (exit 0) |
| `renderer\app.js` | OK (exit 0) |
| `renderer\stage.js` | OK (exit 0) |
| `package.json` (JSON.parse) | OK |

Asset existence probe: all 12 primary paths OK (`main.js`, `preload.js`,
`package.json`, `renderer\index.html`, `renderer\styles.css`,
`renderer\stage.css`, `renderer\app.js`, `renderer\stage.js`,
`renderer\logo.png`, `renderer\swarm-mesh.jpg`, `assets\icon.ico`,
`assets\logo-256.png`), plus `node_modules\electron\dist\electron.exe`
and `node_modules\.bin\electron-builder.cmd` present.

`scripts\verify-v2.cmd` (quick), re-run after fix:

```
[1/5] Toolchain            node v26.13.1, npm 11.20.0
[2/5] Syntax               OK main.js / preload.js / renderer\app.js / renderer\stage.js
[3/5] package.json         OK
[4/5] Referenced assets    OK x11 required + OK x4 optional + electron/builder OK
[5/5] electron-builder     SKIP (mode=quick)
RESULT: failures=0  warnings=0   VERDICT: PASS
```

No pre-existing syntax or missing-asset failures to report.

## Package release check — pre-existing environment failure (not fixed, not mine)

`scripts\verify-v2.cmd pack` was actually run. It correctly reported:

```
electron-builder 25.1.8, packaging platform=win32 arch=x64 electron=33.4.11
appOutDir=dist\win-unpacked
remove ...\dist\win-unpacked\d3dcompiler_47.dll: Access is denied.
FAIL electron-builder --win dir exited non-zero
RESULT: failures=1  VERDICT: FAIL
```

Cause: a `Jcode.exe` instance is currently running from
`dist\win-unpacked` (PIDs 65608, 19020, 53688, 25252 and child `jcode.exe`
processes observed via `tasklist` at run time), holding `d3dcompiler_47.dll`
open, so app-builder cannot empty the output dir. This is pre-existing
environment state, not a code or config defect: the committed
`dist\win-unpacked\Jcode.exe` from 12/10/2026 23:40 (188,784,128 bytes)
still exists and `dist:dir` config is unchanged.

To get a green pack run (do not do this while the app is in use):

1. Close the running Jcode window (`Jcode.exe` processes above), or
2. Build to a scratch output that nothing locks:
   `node_modules\.bin\electron-builder.cmd --win dir --x64 --config.directories.output=dist-verify10`
   then confirm `dist-verify10\win-unpacked\Jcode.exe` exists, or
3. Re-run `scripts\verify-v2.cmd pack` after step 1.

Scratch-output build was also actually run
(`electron-builder --win dir --x64 --config.directories.output=dist-verify10`).
Packaging itself completed: `dist-verify10\win-unpacked\Jcode.exe` was
produced (188,784,128 bytes, 12/11/2026 13:57), proving the build config,
files list, and icon are fine. The run then failed in a later
winCodeSign step: downloading `winCodeSign-2.6.0.7z` succeeded but 7-Zip
extraction failed 4 times with `Cannot create symbolic link: A required
privilege is not held by the client` (darwin libcrypto/libssl symlinks in
the cache under `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign`) —
this shell lacks SeCreateSymbolicLinkPrivilege / Developer Mode. That is
a second pre-existing environment blocker, also not fixed here and not
fixable from `verify-v2.cmd`; on a machine with Developer Mode enabled or
an already-populated winCodeSign cache the same command completes.
The scratch `dist-verify10` output was removed after recording this.
Either way, `verify-v2.cmd pack` failing loudly (Access denied on the
locked `dist`, or this winCodeSign error) with a non-zero verdict is the
script working as designed — release sign-off needs both blockers
cleared. I did not kill the user's running app.

Also noted (pre-existing, cosmetic, other lane): electron-builder warns
`author is missed in the package.json`. Harmless for `dir`; the owner of
package.json may add an `author` before an NSIS release.

Full release (`npm run dist`, NSIS) is out of scope for the dir check but
uses the same `build` block plus `nsis` settings in package.json; run it
the same way (app closed) and confirm `dist\Jcode-Setup-1.0.0.exe`.

## Screenshot steps (manual, existing tooling)

There is no in-repo screenshot script owned by this lane; the established
pattern is `ui-test.ps1` (repo root, not edited here): bring the `Jcode`
window forward with Win32 `SetForegroundWindow`/`ShowWindow`, drive it
with `SetCursorPos` + `mouse_event` + `SendKeys`, then capture the primary
screen via `System.Drawing` (`CopyFromScreen` -> `Bitmap.Save`). The many
committed `verify*.png` / `screenshot*.png` files in the root are output
of exactly that flow. To capture release evidence:

1. Launch the app under test:
   - dev: `npm start` (electron .)
   - packaged: `dist\win-unpacked\Jcode.exe` (or the scratch output above)
2. Bring it forward and maximise. At 1920x1080 the composer sits around
   (1090, 915) per `ui-test.ps1`; adjust coordinates to the actual window
   rect on other resolutions — do not reuse blindly.
3. Capture the home/chat view to e.g. `verify-v2-home.png`; exercise the
   flows the existing shots cover (skills menu, slash menu, theme menu /
   dark mode, settings, voice home) and capture each as
   `verify-v2-<flow>.png`.
4. Capture packaged vs dev separately if both are sign-off artifacts, and
   keep the PNGs beside this doc's run record. A screenshot pass does not
   replace sections 2-5 above; it evidences the rendered UI only.

`bring-front.ps1` in the root provides the foreground helper used by
`ui-test.ps1`. No screenshot was taken by this lane in this run: the app
was already running and in use, and driving it remotely would have
disturbed that session for no added signal over the checks above.
