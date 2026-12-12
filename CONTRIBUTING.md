# Contributing to Jcode Desktop

Thanks for helping make the chat + agentic coding UI better. Issues and pull requests are welcome.

## Run it from source

You need [Node.js](https://nodejs.org/) and the [`jcode` CLI](https://github.com/) on your PATH (or set `JCODE_BIN` to your `jcode.exe`).

```bat
git clone https://github.com/Tabeeb-100/jcode-desktop.git
cd jcode-desktop
npm install
npm start
```

To build an unpacked Windows app:

```bat
npm run dist:dir
:: -> dist\win-unpacked\Jcode.exe
```

> Note: without Developer Mode / the symlink privilege, `electron-builder` may fail while extracting its `winCodeSign` cache (macOS dylib symlinks). Building with `-c.win.signAndEditExecutable=false` skips that step and works everywhere; the exe metadata/icon falls back to Electron defaults (the desktop shortcut and window icon are unaffected).

## Before opening a PR

- Run `node --check` on every `.js` file you touched (`main.js`, `preload.js`, `renderer/*.js`).
- Keep the two-process split clean: everything in `main.js` spawns processes with fixed argv (no shell), and every IPC handler must pass the existing `senderOk(e)` guard.
- Renderer state lives in `localStorage` keys `jcode-desktop-v1` (chats + settings) and `jcode-ws-v3` (workspace prefs). If you add a setting, thread it through: defaults in `renderer/app.js`, the settings modal in `renderer/workspace-v3.js` (including its save literal), and `applySettingsPatch`.
- No secrets in the repo: API keys belong in your local `jcode` config, never in this UI or in commits.
- Test the change in the real app (`npm start`), not just by reading code.

## Good first areas

- Permission/plan-mode enforcement beyond prompt instructions (needs upstream `jcode` support)
- Monaco/LSP editor integration, interactive PTY terminal
- Shortcut remapping, i18n, accessibility toggles
- GitHub Actions CI (syntax-check workflow)

By contributing, you agree your contributions are licensed under the MIT license.
