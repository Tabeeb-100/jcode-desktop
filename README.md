# Jcode Desktop

A desktop chat app for your local **Jcode agent**, styled after Claude Desktop.
No more living in the terminal — same agent, tools, and sessions, in a window
that looks and feels like Claude.

![UI](renderer-not-included) — warm paper background, serif assistant prose,
clay `#d97757` accent, 264px sidebar, pill composer. See “Reverse-engineered
styles” below.

## Run it

```bat
cd C:\Users\tasne\jcode-desktop
npm start
```

That launches Electron. It finds `jcode` at `%LOCALAPPDATA%\jcode\bin\jcode.exe`
(or on your PATH, or set the `JCODE_BIN` env var).

...or build a real installer / portable app:

```bat
npm run dist        :: NSIS installer -> installs to your user profile, Start-menu + Desktop shortcuts
npm run dist:dir    :: unpacked folder in dist\win-unpacked\Jcode.exe (no install)
```

## What's included

- **Chat mode** — streaming markdown answers, collapsible tool activity and thinking, stop/retry/regenerate/edit messages, copy buttons, 👍/👎 feedback, attachments (paste/drop/pick images & files), voice dictation + live voice (`jcode --jarvis`), token-usage pill, in-conversation find (`Ctrl+F`), a send queue while streaming, and desktop notifications when a reply finishes in the background
- **Chat history** — every chat persists locally; pin, rename, archive/unarchive, search by title/content, group by date. Clicking the desktop shortcut (`--new-chat`) always lands on a fresh blank chat — old chats stay in the sidebar
- **Code mode** — file tree, tabbed editor (find/replace, Tab-size setting, JSON-aware Format), create/rename/delete, grep search, multi-tab terminal, git panel (status, stage/unstage, discard, diff view, commit, log, branch), live preview/Canvas from `package.json` dev scripts or static files, slash commands and `@file` references
- **Agent safety net, without click-fatigue** — agent edits apply automatically (diff cards show `✓ Auto-applied`); if something's wrong, one **Undo** (and Redo) rolls changes back, and persisted **Checkpoints** snapshot the whole project for one-click restore
- **Parallel agents** — Swarm launches multiple `jcode` runs in parallel over disjoint file slices and synthesizes their results
- **Panels & hub** — Ctrl+K command palette, capabilities browser, MCP server list with per-server Test/Sign-in, memory list/search with import/export, model/provider catalog, usage and version info, skills browser
- **Settings that persist** — display name, default folder, provider + model override, agent autonomy (auto-approve / plan-first / ask-before-edits instruction modes), custom instructions, notifications, theme (light/dark/system), editor font/wrap/tab size, tool-display mode, thinking level, web-search hint, panel widths, recent projects — with **settings export/import** to a JSON file

Settings and chats are stored only on your machine (`localStorage` keys `jcode-desktop-v1`, `jcode-ws-v3`, plus `theme.json` in the app profile). API keys never enter this UI — they stay in your local `jcode` config.

> Honest limits: plan/ask autonomy is enforced by prompt instructions (the `jcode` CLI executes its own tools); the editor is a lightweight textarea (no LSP), the terminal is one-shot commands (no PTY), and MCP servers are managed in `jcode`'s own config (this UI lists/tests/signs-in to them).

## Build a shortcut without installing

After `npm run dist:dir`, right-click `dist\win-unpacked\Jcode.exe` →
Send to → Desktop (create shortcut). Or just pin it to the taskbar.

## How it talks to Jcode

Each message spawns one headless run and streams its events live:

```
jcode run --ndjson --no-update [-p provider] [-m model] [-C folder] [--resume <session_id>] "<your message>"
```

| NDJSON event        | UI                                      |
|---------------------|-----------------------------------------|
| `start`             | captures `session_id` → next turn uses `--resume`, so context carries over |
| `text_delta`        | streamed into the serif prose block     |
| tool-ish events     | collapsible tool cards (name / input / result) |
| `tokens`, `connection_*`, `status_detail` | ignored (noise)          |
| process close       | finishes the turn, saves the chat       |

Chats, titles, folders, and session IDs persist in `localStorage`
(`jcode-desktop-v1`), exactly like the sidebar history in Claude Desktop.

## Use it

- **New chat** button, or `Ctrl+N`
- **Choose folder / Attach folder** — sets the working directory jcode runs in
- **Model pill** (bottom-left of the composer) — provider picker + custom model
- **Session folder** (top bar, or the session header in Code mode) — sets the working directory jcode runs in. Code mode is a single Claude-Code-style session stream: plan, tool steps, diffs and verify, with no terminal dock and no file-explorer pane.
- **Export** — copies the whole chat as Markdown
- **Settings** (gear, bottom-left) — display name, default folder, provider,
  model override
- `Enter` sends, `Shift+Enter` new line, `Esc` closes menus

## Reverse-engineered styles

Pulled straight from your installed Claude Desktop
(`%LOCALAPPDATA%\AnthropicClaude\app-18.57950.2\resources\ion-dist.asar`,
33 CSS bundles, ~1,900 `--cds-*` variables extracted — see
`claude-css-vars.txt` in this folder). The ones this app uses:

| Token (Claude)              | Value                     | Where it lands here            |
|-----------------------------|---------------------------|--------------------------------|
| `--cds-clay`                | `#d97757`                 | logo, send button, spinners    |
| `--cds-clay-emphasized`     | `#ba5b3c`                 | link / accent text             |
| `--cds-fill-brand-icon-only`| `#c6613f`                 | send-button hover              |
| `--bg`                      | `#fff` / `#1f1f1f` / `#1a1a19` | window paper `#faf9f5`     |
| `--cds-surface-sidebar`     | `#fafafa` (dark `#1f1f1f`)  | sidebar lane                   |
| `--cds-gray-*`              | `#fff … #0b0b0b` (900)    | text/border ramp               |
| `--cds-border`              | `#00000014`               | hairlines                      |
| `--cds-bg-neutral-hover`    | `#00000013` / `#ffffff13` | row hovers                     |
| `--cds-radius`              | `.5rem`                   | buttons, rows, cards           |
| `--cds-radius-composer`     | `.875rem` (14px)          | the composer box               |
| `--cds-font-voice`          | Anthropic Serif → Georgia | assistant prose + empty-state H1 |
| `--cds-font-sans/system`    | system-ui stack           | chrome / sidebar               |
| `--cds-font-weight-*`       | 400 / 435 / 520 / 580     | regular / control / header / semibold |
| `--cds-font-size-prose`     | `1rem`, leading `1.5`     | message text                   |

Not copied: Claude's fonts, icons, logo artwork, or any of its code — only
the measured token values and layout conventions, applied to an original
Jcode-branded UI.

## Files

```
main.js            Electron main: window, jcode process bridge (NDJSON → events)
preload.js         contextBridge API (sendChat, pickFolder, checkJcode, …)
renderer/index.html  shell: sidebar + topbar + composer
renderer/styles.css  the CDS-token stylesheet
renderer/app.js      markdown, streaming render, history, settings, menus
```

## Troubleshooting

- **“jcode not found”** — the dot next to your name should be green. Set
  `JCODE_BIN=C:\path\to\jcode.exe` before `npm start`, or install jcode.
- **Empty replies** — make sure you're logged in once in a terminal (`jcode`),
  then retry. The composer pill also lets you pick a different provider.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for how to run the app from source and the conventions to follow (IPC guard, settings plumbing, syntax checks).

## License

MIT — see [LICENSE](LICENSE).
