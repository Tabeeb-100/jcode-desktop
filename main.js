const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, globalShortcut, Notification, screen } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

let win = null;
/* Desktop shortcut launches with --new-chat: every click (cold start or
   clicking again while running) must land on a fresh chat, not resume the
   previous one. launchNewChat() in the renderer consumes the cold-start
   flag once via sendSync; second-instance clicks forward 'app:new-chat'. */
const NEW_CHAT_ARG = '--new-chat';
let pendingNewChat = process.argv.includes(NEW_CHAT_ARG);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_event, argv) => {
  const wantsNewChat = Array.isArray(argv) && argv.includes(NEW_CHAT_ARG);
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'launch.log'), new Date().toISOString() + ' second-instance (newChat=' + wantsNewChat + ', exe=' + process.execPath + ')\n'); } catch {}
  if (wantsNewChat) pendingNewChat = true;
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore(); win.show(); win.focus();
    if (wantsNewChat) { try { win.webContents.send('app:new-chat'); } catch {} }
  }
  else if (!win) { try { createWindow(); } catch {} }
});
function senderOk(e) { try { return !!win && !win.isDestroyed() && e.sender === win.webContents; } catch { return false; } }
const runs = new Map(); // id -> child
let themeMode = 'system';

function themeFile() { return path.join(app.getPath('userData'), 'theme.json'); }
function loadPersistedTheme() {
  try { const t = JSON.parse(fs.readFileSync(themeFile(), 'utf8')).theme; if (['light', 'dark', 'system'].includes(t)) return t; } catch {}
  return 'system';
}
function applyNativeTheme(mode, resolved) {
  themeMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
  const dark = (resolved === 'dark' || resolved === 'light') ? resolved === 'dark' : nativeTheme.shouldUseDarkColors;
  nativeTheme.themeSource = themeMode;
  if (win && !win.isDestroyed()) {
    win.setBackgroundColor(dark ? '#1a1a19' : '#faf9f5');
    win.setTitleBarOverlay({ color: '#00000000', symbolColor: dark ? '#ece8df' : '#3d3929', height: 40 });
  }
}

/* ---------- skills: same dirs the terminal agent loads ----------
   global  ~/.jcode/skills/<name>/SKILL.md
   project ./.jcode/skills/<name>/SKILL.md  and  ./.claude/skills/<name>/SKILL.md
   source  ~/.config/opencode/skills (synced into ~/.jcode/skills, never overwritten) */
const HOME_DIR = os.homedir();
const GLOBAL_SKILLS = path.join(HOME_DIR, '.jcode', 'skills');
const OPENCODE_SKILLS = path.join(HOME_DIR, '.config', 'opencode', 'skills');
function syncSkills() {
  let copied = 0;
  try {
    if (!fs.existsSync(OPENCODE_SKILLS)) return 0;
    for (const ent of fs.readdirSync(OPENCODE_SKILLS, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const src = path.join(OPENCODE_SKILLS, ent.name, 'SKILL.md');
      const dstDir = path.join(GLOBAL_SKILLS, ent.name);
      if (!fs.existsSync(src) || fs.existsSync(path.join(dstDir, 'SKILL.md'))) continue;
      fs.mkdirSync(dstDir, { recursive: true });
      fs.cpSync(path.join(OPENCODE_SKILLS, ent.name), dstDir, { recursive: true });
      copied++;
    }
  } catch {}
  return copied;
}
function parseSkill(file, source) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const get = (k) => { const m = fm && fm[1].match(new RegExp('^' + k + ':\\s*(.+)$', 'm')); return m ? m[1].trim().replace(/^["']|["']$/g, '') : ''; };
    return {
      name: get('name') || path.basename(path.dirname(file)),
      description: get('description'),
      path: file, dir: path.dirname(file), source,
      lines: raw.split(/\r?\n/).length,
    };
  } catch { return null; }
}
function listSkills(cwd) {
  const roots = [];
  if (cwd) { roots.push({ dir: path.join(cwd, '.jcode', 'skills'), source: 'project' }); roots.push({ dir: path.join(cwd, '.claude', 'skills'), source: 'project (.claude)' }); }
  roots.push({ dir: GLOBAL_SKILLS, source: 'global' });
  const out = [], seen = new Set();
  for (const { dir, source } of roots) {
    let dirs = [];
    try { dirs = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { continue; }
    for (const d of dirs) {
      const f = path.join(dir, d.name, 'SKILL.md');
      if (!fs.existsSync(f)) continue;
      const s = parseSkill(f, source);
      if (!s) continue;
      const key = s.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key); out.push(s);
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function windowStateFile() { return path.join(app.getPath('userData'), 'window-state.json'); }
function loadWindowState() {
  try {
    const s = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
    if (s && [s.x, s.y, s.width, s.height].every((v) => Number.isFinite(v)) && s.width >= 1100 && s.height >= 640) return s;
  } catch {}
  return null;
}
function createWindow() {
  themeMode = loadPersistedTheme();
  nativeTheme.themeSource = themeMode;
  const darkBg = nativeTheme.shouldUseDarkColors;
  const savedWin = loadWindowState();
  const savedVisible = savedWin && screen.getAllDisplays().some((d) => { const wa = d.workArea; return savedWin.x < wa.x + wa.width && savedWin.x + savedWin.width > wa.x && savedWin.y < wa.y + wa.height && savedWin.y + savedWin.height > wa.y; });
  const winOpts = savedVisible ? { x: savedWin.x, y: savedWin.y, width: savedWin.width, height: savedWin.height } : { width: 1400, height: 900 };
  win = new BrowserWindow({
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    ...winOpts, minWidth: 1100, minHeight: 640,
    title: 'Jcode',
    backgroundColor: darkBg ? '#1a1a19' : '#faf9f5',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: darkBg ? '#ece8df' : '#3d3929', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  win.removeMenu();
  if (!savedWin || savedWin.maximized) { try { win.maximize(); } catch {} }
  let winSaveTimer = null;
  const persistWindowState = () => {
    try {
      if (!win || win.isDestroyed()) return;
      const b = win.getNormalBounds();
      fs.mkdirSync(path.dirname(windowStateFile()), { recursive: true });
      fs.writeFileSync(windowStateFile(), JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() }));
    } catch {}
  };
  const scheduleWindowPersist = () => { clearTimeout(winSaveTimer); winSaveTimer = setTimeout(persistWindowState, 400); };
  win.on('resize', scheduleWindowPersist);
  win.on('move', scheduleWindowPersist);
  win.on('close', persistWindowState);
  const MEDIA = new Set(['media', 'speech', 'microphone']);
  const APP_ORIGIN = path.resolve(__dirname, 'renderer') + path.sep;
  const isAppUrl = (u) => { try { return path.resolve(decodeURIComponent(new URL(u).pathname)).startsWith(APP_ORIGIN); } catch { return false; } };
  win.webContents.on('will-navigate', (e, url) => { if (!isAppUrl(url)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.session.setPermissionRequestHandler((_wc, permission, cb, details) => cb(MEDIA.has(permission) && (!details?.requestingUrl || isAppUrl(details.requestingUrl))));
  win.webContents.session.setPermissionCheckHandler((_wc, permission, details) => MEDIA.has(permission) && (!details?.requestingUrl || isAppUrl(details.requestingUrl)));
  const emitMax = () => { if (win && !win.isDestroyed()) win.webContents.send('window:maxstate', win.isMaximized()); };
  win.on('maximize', emitMax); win.on('unmaximize', emitMax);
  win.webContents.on('render-process-gone', (_e, details) => { console.error('[renderer gone]', details.reason); });
  win.webContents.on('unresponsive', () => { console.warn('[renderer unresponsive]'); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function findJcode() {
  const candidates = [
    process.env.JCODE_BIN,
    path.join(process.env.LOCALAPPDATA || '', 'jcode', 'bin', 'jcode.exe'),
    'jcode.exe', 'jcode',
  ].filter(Boolean);
  for (const c of candidates) { try { if (fs.existsSync(c)) return c; } catch {} }
  return 'jcode';
}

app.whenReady().then(() => { try { syncSkills(); } catch {} createWindow(); try { const ok = globalShortcut.register('CommandOrControl+Shift+J', () => { if (!win || win.isDestroyed()) { createWindow(); return; } if (win.isMinimized()) win.restore(); win.show(); win.focus(); }); if (!ok) console.warn('[shortcut] CommandOrControl+Shift+J already taken'); } catch (e) { console.warn('[shortcut]', e.message); } });
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });
app.on('before-quit', () => { for (const [, ch] of runs) { try { ch.kill(); } catch {} } runs.clear(); try { for (const [, ch] of voiceRuns) { try { ch.kill(); } catch {} } voiceRuns.clear(); } catch {} });
app.on('window-all-closed', () => { for (const [, ch] of runs) { try { ch.kill(); } catch {} } if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle('window:minimize', (e) => { if (!senderOk(e)) return; win && win.minimize(); });
ipcMain.handle('app:version', () => app.getVersion() + '|' + process.execPath);
ipcMain.on('app:launch-new-chat', (e) => { e.returnValue = pendingNewChat; pendingNewChat = false; });
ipcMain.handle('window:maximize', (e) => { if (!senderOk(e) || !win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); });
ipcMain.handle('window:close', (e) => { if (!senderOk(e)) return; win && win.close(); });
ipcMain.handle('pick-folder', async (e) => { if (!senderOk(e)) return null;
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle('check-jcode', (e) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, bin: '', version: '' });
  const bin = findJcode();
  return new Promise((resolve) => {
    const p = spawn(bin, ['--version'], { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => { try { p.kill(); } catch {} resolve({ ok: false, bin, version: '' }); }, 5000);
    p.stdout.on('data', (d) => out += d);
    p.stderr.on('data', (d) => out += d);
    p.on('error', () => { clearTimeout(timer); resolve({ ok: false, bin, version: '' }); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, bin, version: out.trim().split('\n')[0] || '' }); });
  });
});
ipcMain.handle('open-terminal', (e, cwd) => { if (!senderOk(e)) return false;
  const target = cwd && fs.existsSync(cwd) ? cwd : process.env.USERPROFILE || '.';
  const p = spawn('cmd.exe', ['/c', 'start', 'cmd.exe', '/k', 'jcode'], { cwd: target, detached: true, shell: false });
  p.unref();
  return true;
});
ipcMain.handle('open-external', (e, url) => { if (!senderOk(e)) return false; try { const u = new URL(String(url || '')); if (u.protocol === 'http:' || u.protocol === 'https:') { shell.openExternal(u.href); return true; } } catch {} return false; });
const voiceRuns = new Map(); // kind -> child
function spawnVoice(kind, args, cwd) {
  const bin = findJcode();
  const prev = voiceRuns.get(kind);
  if (prev) { try { prev.kill(); } catch {} voiceRuns.delete(kind); }
  const child = spawn(bin, args, { cwd: cwd && fs.existsSync(cwd) ? cwd : undefined, windowsHide: false, shell: false, detached: true, env: { ...process.env, USERPROFILE: process.env.USERPROFILE || HOME_DIR, HOME: process.env.HOME || HOME_DIR } });
  voiceRuns.set(kind, child);
  child.unref();
  child.on('close', () => voiceRuns.delete(kind));
  child.on('error', () => voiceRuns.delete(kind));
  return { ok: true, pid: child.pid };
}
ipcMain.handle('voice:dictate', (e, cwd) => { if (!senderOk(e)) return { ok: false }; return spawnVoice('dictate', ['dictate', '--type'], cwd); });
ipcMain.handle('voice:live', (e, cwd) => { if (!senderOk(e)) return { ok: false }; return spawnVoice('jarvis', ['--jarvis'], cwd); });
ipcMain.handle('voice:stop', (e, kind) => { if (!senderOk(e)) return false; const ch = voiceRuns.get(kind); if (ch) { try { ch.kill(); } catch {} voiceRuns.delete(kind); } return true; });
ipcMain.handle('set-theme', (e, payload) => { if (!senderOk(e)) return themeMode;
  const { mode, resolved } = payload || {};
  applyNativeTheme(mode, resolved);
  try { fs.mkdirSync(path.dirname(themeFile()), { recursive: true }); fs.writeFileSync(themeFile(), JSON.stringify({ theme: themeMode })); } catch {}
  return themeMode;
});
ipcMain.handle('list-skills', (e, cwd) => { if (!senderOk(e)) return { skills: [], copied: 0, globalDir: GLOBAL_SKILLS, opencodeDir: OPENCODE_SKILLS };
  const copied = syncSkills();
  return { skills: listSkills(cwd && fs.existsSync(cwd) ? cwd : null), copied, globalDir: GLOBAL_SKILLS, opencodeDir: OPENCODE_SKILLS };
});

/* ---------- full Jcode access for panels/hub (allowlisted, argv only) ----------
   Verified against `jcode --help` on this machine. No shell, no free-form
   args: each channel maps to a fixed argv, optional query is one validated
   token. Output capped, 30s timeout. */
function runJcodeText(args, cwd, timeoutMs) {
  const bin = findJcode();
  const safeCwd = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) && fs.statSync(cwd).isDirectory() ? cwd : undefined;
  return new Promise((resolve) => {
    let out = '', err = '', done = false;
    const p = spawn(bin, args, { cwd: safeCwd, windowsHide: true, shell: false, env: { ...process.env, USERPROFILE: process.env.USERPROFILE || HOME_DIR, HOME: process.env.HOME || HOME_DIR } });
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { try { p.kill(); } catch {} finish({ ok: false, code: -1, stdout: out.slice(0, 200000), stderr: 'Timed out after 30s' }); }, timeoutMs || 30000);
    p.stdout.on('data', (d) => { if (out.length < 200000) out += d; });
    p.stderr.on('data', (d) => { if (err.length < 50000) err += d; });
    p.on('error', (e2) => finish({ ok: false, code: -1, stdout: out, stderr: String(e2.message || e2) }));
    p.on('close', (code) => finish({ ok: code === 0, code, stdout: out, stderr: err }));
  });
}
function parseMaybeJson(text) { try { return JSON.parse(text); } catch { return null; } }
const SAFE_QUERY = /^[A-Za-z0-9 ._:@/+=-]{1,120}$/;
ipcMain.handle('jcode:run-command', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, code: -1, stdout: '', stderr: 'blocked sender' });
  const { args, cwd } = payload || {};
  const ALLOW = new Set(['mcp list', 'memory list', 'memory stats', 'model list', 'provider list', 'provider current', 'usage --json', 'version --json', 'auth status']);
  if (!Array.isArray(args) || !args.length || args.length > 4 || args.some((a) => typeof a !== 'string' || /[\r\n;&|<>$`"']/.test(a) || a.length > 200)) return Promise.resolve({ ok: false, code: -1, stdout: '', stderr: 'Invalid args' });
  if (!ALLOW.has(args.join(' '))) return Promise.resolve({ ok: false, code: -1, stdout: '', stderr: 'Command not allowlisted: ' + args.join(' ') });
  return runJcodeText(args, cwd);
});
ipcMain.handle('jcode:list-mcp', (e, cwd) => senderOk(e) ? runJcodeText(['mcp', 'list'], cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, servers: parseMaybeJson(r.stdout) })) : Promise.resolve({ ok: false, servers: null }));
ipcMain.handle('jcode:list-memory', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, memories: null });
  const { cwd, query } = payload || {};
  const args = query && SAFE_QUERY.test(String(query)) ? ['memory', 'search', String(query).trim()] : ['memory', 'list'];
  return runJcodeText(args, cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, memories: parseMaybeJson(r.stdout), text: r.stdout }));
});
ipcMain.handle('jcode:list-models', (e, cwd) => senderOk(e) ? runJcodeText(['model', 'list'], cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, models: parseMaybeJson(r.stdout), text: r.stdout })) : Promise.resolve({ ok: false, models: null }));
ipcMain.handle('jcode:providers', (e, cwd) => senderOk(e) ? runJcodeText(['provider', 'list'], cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, text: r.stdout })) : Promise.resolve({ ok: false, text: '' }));
ipcMain.handle('jcode:usage', (e, cwd) => senderOk(e) ? runJcodeText(['usage', '--json'], cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, usage: parseMaybeJson(r.stdout), text: r.stdout })) : Promise.resolve({ ok: false, usage: null }));
ipcMain.handle('jcode:version', (e, cwd) => senderOk(e) ? runJcodeText(['version', '--json'], cwd && fs.existsSync(cwd) ? cwd : undefined).then((r) => ({ ...r, version: parseMaybeJson(r.stdout), text: r.stdout })) : Promise.resolve({ ok: false, version: null }));
ipcMain.handle('open-path', (e, target) => {
  if (!senderOk(e)) return Promise.resolve(false);
  try { const p = path.resolve(String(target || '')); if (!p || !fs.existsSync(p)) return Promise.resolve(false); return shell.openPath(p).then(() => true).catch(() => false); } catch { return Promise.resolve(false); }
});
ipcMain.handle('notify-done', (e, payload) => {
  if (!senderOk(e)) return false;
  if (payload && payload.enabled === false) return false;
  if (win && win.isFocused()) return false;
  try { const n = new Notification({ title: String((payload && payload.title) || 'Jcode').slice(0, 120), body: String((payload && payload.body) || 'Done').slice(0, 500) }); n.show(); return true; } catch { return false; }
});
ipcMain.handle('export:save-file', async (e, payload) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  try {
    let filename = path.basename(String((payload && payload.filename) || 'chat.md'));
    if (!filename || filename === '.') filename = 'chat.md';
    if (!filename.toLowerCase().endsWith('.md')) filename += '.md';
    const content = String((payload && payload.content) || '');
    if (content.length > 2000000) return { ok: false, error: 'File too large (max 2000000 chars)' };
    const r = await dialog.showSaveDialog(win, { defaultPath: filename, filters: [{ name: 'Markdown', extensions: ['md'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, content, 'utf8');
    return { ok: true, path: r.filePath };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
ipcMain.handle('settings:export-file', async (e, payload) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  try {
    let filename = path.basename(String((payload && payload.filename) || 'jcode-settings.json'));
    if (!filename || filename === '.') filename = 'jcode-settings.json';
    if (!filename.toLowerCase().endsWith('.json')) filename += '.json';
    const content = String((payload && payload.content) || '');
    if (content.length > 500000) return { ok: false, error: 'File too large (max 500000 chars)' };
    const r = await dialog.showSaveDialog(win, { defaultPath: filename, filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, content, 'utf8');
    return { ok: true, path: r.filePath };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
ipcMain.handle('settings:import-file', async (e) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  try {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    const chosen = r.filePaths[0];
    if (fs.statSync(chosen).size > 500000) return { ok: false, error: 'File too large (max 500000 bytes)' };
    const raw = fs.readFileSync(chosen, 'utf8');
    if (Buffer.byteLength(raw, 'utf8') > 500000) return { ok: false, error: 'File too large (max 500000 bytes)' };
    let parsed;
    try { parsed = JSON.parse(raw); } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    return { ok: true, data: parsed };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
function mcpArgs(arg, extra) {
  if (arg && typeof arg === 'object') return { cwd: arg.cwd, server: arg.server };
  return { cwd: arg, server: extra };
}
ipcMain.handle('jcode:mcp-test', (e, payload, serverArg) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, stderr: 'blocked sender' });
  const { cwd, server } = mcpArgs(payload, serverArg);
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(String(server || ''))) return Promise.resolve({ ok: false, stderr: 'Invalid server name' });
  return runJcodeText(['mcp', 'test', String(server)], cwd && fs.existsSync(cwd) ? cwd : undefined);
});
ipcMain.handle('jcode:mcp-login', (e, payload, serverArg) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, stderr: 'blocked sender' });
  const { cwd, server } = mcpArgs(payload, serverArg);
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(String(server || ''))) return Promise.resolve({ ok: false, stderr: 'Invalid server name' });
  return runJcodeText(['mcp', 'login', String(server)], cwd && fs.existsSync(cwd) ? cwd : undefined, 180000);
});
function cwdOf(arg) { return arg && typeof arg === 'object' ? arg.cwd : arg; }
ipcMain.handle('jcode:memory-export', async (e, payload) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  const cwd = cwdOf(payload);
  const r = await dialog.showSaveDialog(win, { defaultPath: 'jcode-memory.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  const res = await runJcodeText(['memory', 'export', r.filePath], cwd && fs.existsSync(cwd) ? cwd : undefined);
  return { ...res, path: r.filePath };
});
ipcMain.handle('jcode:memory-import', async (e, payload) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  const cwd = cwdOf(payload);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
  const res = await runJcodeText(['memory', 'import', r.filePaths[0]], cwd && fs.existsSync(cwd) ? cwd : undefined);
  return { ...res, path: r.filePaths[0] };
});

/* ---------- attachments + file/folder reading ----------
   Paste/drop/pick in the renderer. Media is saved under
   <cwd>/.jcode-desktop/attachments/ and referenced by path in the prompt
   (jcode run has no --image flag; the agent read tool views images).
   Text files are inlined (capped). All paths validated, sender guarded. */
const ATT_MAX_FILE = 25 * 1024 * 1024;
const ATT_MAX_TEXT = 64 * 1024;
const ATT_EXT_OK = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg', 'mp4', 'webm', 'mov', 'mkv', 'mp3', 'wav', 'ogg', 'm4a', 'pdf', 'txt', 'md', 'json', 'csv', 'log', 'js', 'ts', 'tsx', 'jsx', 'py', 'rs', 'go', 'java', 'c', 'cpp', 'h', 'cs', 'html', 'css', 'xml', 'yml', 'yaml', 'toml', 'ini', 'sh', 'ps1', 'sql']);
function attDirFor(cwd) {
  const base = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) && fs.statSync(cwd).isDirectory() ? cwd : HOME_DIR;
  const dir = path.join(base, '.jcode-desktop', 'attachments');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function safeBaseName(name) {
  const b = path.basename(String(name || 'paste')).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return b && b !== '.' ? b.slice(0, 120) : 'file';
}
function kindOf(name, mime) {
  const ext = (path.extname(name || '').slice(1) || '').toLowerCase();
  if ((mime || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'].includes(ext)) return 'image';
  if ((mime || '').startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'video';
  if ((mime || '').startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  return 'text';
}
function readTextHead(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(Math.min(ATT_MAX_TEXT + 1, fs.fstatSync(fd).size));
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const slice = buf.subarray(0, n);
    if (slice.includes(0)) return null;
    let text = slice.toString('utf8');
    if (n > ATT_MAX_TEXT) text = text.slice(0, ATT_MAX_TEXT) + '\n... [truncated at 64KB for the prompt; full file at path above]';
    return text;
  } finally { fs.closeSync(fd); }
}
ipcMain.handle('attach:save', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const { name, mime, dataBase64, cwd } = payload || {};
    if (typeof dataBase64 !== 'string' || !dataBase64) return Promise.resolve({ ok: false, error: 'No data' });
    const buf = Buffer.from(dataBase64, 'base64');
    if (!buf.length) return Promise.resolve({ ok: false, error: 'Empty file' });
    if (buf.length > ATT_MAX_FILE) return Promise.resolve({ ok: false, error: 'File too large (max 25MB): ' + safeBaseName(name) });
    const baseName = safeBaseName(name);
    const ext = (path.extname(baseName).slice(1) || '').toLowerCase();
    if (ext && !ATT_EXT_OK.has(ext)) return Promise.resolve({ ok: false, error: 'Unsupported type: .' + ext });
    const dir = attDirFor(cwd);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const stem = baseName.replace(/\.[^.]*$/, '') || 'paste';
    let fileName = stamp + '-' + stem + (ext ? '.' + ext : '');
    let target = path.join(dir, fileName);
    let n = 2;
    while (fs.existsSync(target)) { fileName = stamp + '-' + stem + '-' + n + (ext ? '.' + ext : ''); target = path.join(dir, fileName); n++; }
    fs.writeFileSync(target, buf);
    const kind = kindOf(baseName, mime);
    const out = { ok: true, path: target, name: fileName, kind, size: buf.length, mime: mime || '' };
    if (kind === 'text') { try { const t = readTextHead(target); if (t != null) out.text = t; } catch {} }
    return Promise.resolve(out);
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('attach:pick', async (e, payload) => {
  if (!senderOk(e)) return null;
  const { cwd, multiple } = payload || {};
  const r = await dialog.showOpenDialog(win, { properties: multiple ? ['openFile', 'multiSelections'] : ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const out = [];
  for (const p of r.filePaths.slice(0, 10)) {
    try {
      const st = fs.statSync(p);
      if (!st.isFile()) continue;
      if (st.size > ATT_MAX_FILE) { out.push({ ok: false, path: p, name: path.basename(p), error: 'Too large (max 25MB)' }); continue; }
      const kind = kindOf(p, '');
      const item = { ok: true, path: p, name: path.basename(p), kind, size: st.size };
      if (kind === 'text') { try { const t = readTextHead(p); if (t != null) item.text = t; } catch {} }
      out.push(item);
    } catch {}
  }
  return out.length ? out : null;
});
ipcMain.handle('files:list', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, entries: [], error: 'blocked sender' });
  try {
    const { cwd, sub } = payload || {};
    const base = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) && fs.statSync(cwd).isDirectory() ? cwd : HOME_DIR;
    const root = sub ? path.resolve(base, String(sub)) : base;
    if (root !== base && !root.startsWith(base + path.sep)) return Promise.resolve({ ok: false, entries: [], error: 'Path outside folder' });
    if (!fs.existsSync(root)) return Promise.resolve({ ok: false, entries: [], error: 'Folder not found' });
    const SKIP = new Set(['node_modules', '.git', 'dist', 'dist-v1.1', 'dist-v2', '.jcode-desktop']);
    const entries = fs.readdirSync(root, { withFileTypes: true })
      .filter((d) => !SKIP.has(d.name))
      .map((d) => {
        const p = path.join(root, d.name);
        let size = 0; try { size = fs.statSync(p).size; } catch {}
        return { name: d.name, isDir: d.isDirectory(), size, rel: path.relative(base, p).split(path.sep).join('/') };
      })
      .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
      .slice(0, 300);
    return Promise.resolve({ ok: true, base, root, entries });
  } catch (err) { return Promise.resolve({ ok: false, entries: [], error: String(err && err.message || err) }); }
});
ipcMain.handle('files:read', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const { cwd, rel } = payload || {};
    const base = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) ? cwd : HOME_DIR;
    const target = path.resolve(base, String(rel || ''));
    if (!target.startsWith(path.resolve(base) + path.sep) && target !== path.resolve(base)) return Promise.resolve({ ok: false, error: 'Path outside folder' });
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return Promise.resolve({ ok: false, error: 'File not found' });
    if (fs.statSync(target).size > ATT_MAX_FILE) return Promise.resolve({ ok: false, error: 'File too large (max 25MB)' });
    const kind = kindOf(target, '');
    if (kind === 'text') { const t = readTextHead(target); return Promise.resolve({ ok: true, path: target, kind, text: t == null ? '' : t, binary: t == null }); }
    return Promise.resolve({ ok: true, path: target, kind, text: '' });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});

ipcMain.on('chat:send', (e, payload) => {
  if (!senderOk(e)) return;
  const { id, message, cwd, sessionId, provider, model, autonomy, customInstructions } = payload || {};
  if (typeof id !== 'string' || !id || typeof message !== 'string') return;
  const safeTok = /^[A-Za-z0-9._:/?@+=-]{1,200}$/;
  const sSession = sessionId && safeTok.test(String(sessionId)) ? String(sessionId) : null;
  const sProvider = provider && provider !== 'auto' && safeTok.test(String(provider)) ? String(provider) : null;
  const sModel = model && safeTok.test(String(model)) ? String(model) : null;
  const sCwd = cwd && path.isAbsolute(cwd) && fs.existsSync(cwd) && fs.statSync(cwd).isDirectory() ? cwd : undefined;
  const bin = findJcode();
  const args = ['run', '--ndjson', '--no-update'];
  if (sSession) args.push('--resume', sSession);
  if (sProvider) args.push('-p', sProvider);
  if (sModel) args.push('-m', sModel);
  if (sCwd) args.push('-C', sCwd);
  args.push('--tools', '*');
  const AUTO_INSTRUCTION = '[AUTONOMOUS MODE: do not ask for permission or confirmation, do not stop to ask clarifying questions, and do not wait for plan approval. Make reasonable assumptions, execute the request fully, verify your work, and report only the final result. Only stop mid-task if a required secret or external service is unavailable; say so once in the final summary instead of pausing to ask. FORMAT YOUR REPLIES FOR THE USER FEED: short paragraphs (1-2 sentences), a blank line between paragraphs, and bullet lists for steps or findings \u2014 never one giant wall of text.]\n\n';
  const FORMAT_INSTRUCTION = 'FORMAT YOUR REPLIES FOR THE USER FEED: short paragraphs (1-2 sentences), a blank line between paragraphs, and bullet lists for steps or findings \u2014 never one giant wall of text.';
  const mode = autonomy === 'plan' || autonomy === 'ask' ? autonomy : 'auto';
  let modeInstruction = AUTO_INSTRUCTION;
  if (mode === 'plan') modeInstruction = '[PLAN MODE: do not edit files or run mutating commands. Read and inspect as needed, then present a concrete step-by-step plan and stop. Do not start implementing.]\n\n' + FORMAT_INSTRUCTION + '\n\n';
  else if (mode === 'ask') modeInstruction = '[ASK MODE: read-only inspection is fine, but before editing files or running mutating commands, stop and ask the user for approval with a brief summary of what you intend to change.]\n\n' + FORMAT_INSTRUCTION + '\n\n';
  const custom = String(customInstructions || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 4000).trim();
  const customBlock = custom ? '\n[CUSTOM INSTRUCTIONS FROM USER SETTINGS]\n' + custom + '\n\n' : '';
  let cleanMessage = message;
  if (sModel === 'qwen4-abliterated-iq2xs' || sProvider === 'local-qwen4') {
    /* Local Qwen4 (2-bit tier) burns its whole output budget in hidden reasoning
       when the "Reasoning effort: high" hint (prepended by workspace-v3) is present,
       returning empty replies that look like refusals. The provider config sets
       reasoning_effort=none at the API level; also strip the hint text here. */
    cleanMessage = cleanMessage.replace(/^(Use web search to verify current facts and cite sources\. )?Reasoning effort: (low|medium|high)\. Think carefully step by step\.\s*/, '$1');
  }
  args.push(cleanMessage.startsWith('/') ? cleanMessage : modeInstruction + customBlock + cleanMessage);
  const child = spawn(bin, args, { cwd: sCwd, windowsHide: true, shell: false, env: { ...process.env, USERPROFILE: process.env.USERPROFILE || HOME_DIR, HOME: process.env.HOME || HOME_DIR } });
  runs.set(id, child);
  let buf = '', sawFinal = false, killTimer = null;
  const send = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send('chat:event', { id, type, ...data }); };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line) continue;
      try {
        const ev = JSON.parse(line);
        classify(ev, send);
        if (ev && (ev.type === 'done' || ev.type === 'result' || ev.done === true)) {
          sawFinal = true;
          /* The CLI sometimes streams its final answer but then hangs instead of
             exiting (observed 35+ min). The turn only completes on process close,
             so force-exit shortly after the final event. */
          if (!killTimer) killTimer = setTimeout(() => { try { child.kill(); } catch {} }, 8000);
        }
      } catch { send('text', { text: line }); }
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { const t = String(d).trim(); if (t && !/update/i.test(t)) send('stderr', { text: t }); });
  child.on('error', (err) => send('error', { text: 'Could not start jcode (' + bin + '): ' + err.message + '. Start the app from a terminal where jcode is on PATH, or set JCODE_BIN.' }));
  child.on('close', (code) => {
    if (killTimer) clearTimeout(killTimer);
    runs.delete(id);
    if (buf.trim()) { try { classify(JSON.parse(buf.trim()), send); } catch { send('text', { text: buf }); } }
    send('done', { code, sawFinal });
  });
});

function classify(ev, send) {
  if (!ev || typeof ev !== 'object') return;
  const t = String(ev.type || ev.kind || ev.event || '');
  const lc = t.toLowerCase();
  // session bootstrap: capture session_id for --resume on the next turn
  if (ev.session_id || ev.sessionId) send('raw', { data: { session_id: ev.session_id || ev.sessionId } });
  if (lc === 'done' || lc === 'message_end') return; // main emits its own done
  if (/token|usage|cost/i.test(t)) { send('usage', { data: ev }); return; }
  const isTool = /tool/.test(lc) || ev.tool || (ev.name && (ev.input !== undefined || ev.result !== undefined || ev.args !== undefined));
  if (isTool) {
    send('tool', { name: ev.tool || ev.name || t, detail: ev.input ?? ev.args ?? ev.detail ?? '', result: ev.result ?? ev.output ?? '', status: ev.status || '' });
    return;
  }
  const text = ev.text ?? ev.delta ?? ev.content ?? ev.message ?? '';
  if (/think|reason/.test(lc) && typeof text === 'string' && text) { send('thinking', { text }); return; }
  if (typeof text === 'string' && text) send('text', { text });
  else if (ev.type && !/connection|tokens|^start$|status_detail|upstream/.test(lc)) send('raw', { data: ev });
}

ipcMain.on('chat:stop', (e, id) => {
  if (!senderOk(e)) return;
  const ch = runs.get(id);
  if (ch) { try { ch.kill(); } catch {} runs.delete(id); }
});

/* ---------- Code workspace: file ops, terminal, git, preview ----------
   Every path is resolved against an explicit project root and must stay
   inside it. Terminal commands run through cmd.exe in the project folder
   only (this is a local desktop app: the "isolated backend" is the
   project directory + sender guard + output cap, same trust model as the
   existing jcode agent runs). Preview serves files from the project root
   on 127.0.0.1 with its own generated port. */
const projRuns = new Map(); // termId -> {child, buf}
let previewServer = null, previewRoot = null, previewPort = 0, previewDev = null;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-v1.1', 'dist-v2', 'dist-verify', '.jcode-desktop', '.next', 'build', 'out', '.vite']);
function projBase(cwd) {
  try { if (cwd && path.isAbsolute(String(cwd))) { const b = path.resolve(String(cwd)); if (fs.existsSync(b) && fs.statSync(b).isDirectory()) return b; } } catch {}
  return HOME_DIR;
}
function inside(base, target) { const t = path.resolve(target); const b = path.resolve(base); return t === b || t.startsWith(b + path.sep); }
function relOf(base, p) { return path.relative(base, p).split(path.sep).join('/'); }
function mimeOf(file) {
  const e = (path.extname(file).slice(1) || '').toLowerCase();
  return ({ html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', wasm: 'application/wasm', map: 'application/json', woff: 'font/woff', woff2: 'font/woff2', mp3: 'audio/mpeg', mp4: 'video/mp4' })[e] || 'application/octet-stream';
}
function readFullText(file, cap) {
  const st = fs.statSync(file); const lim = cap || (2 * 1024 * 1024);
  if (st.size > lim) return { text: '', truncated: true, size: st.size };
  const fd = fs.openSync(file, 'r'); try { const buf = Buffer.alloc(st.size); fs.readSync(fd, buf, 0, st.size, 0); if (buf.includes(0)) return { text: '', binary: true, size: st.size }; return { text: buf.toString('utf8'), size: st.size }; } finally { fs.closeSync(fd); }
}
ipcMain.handle('ws:tree', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender', nodes: [] });
  try {
    const base = projBase(payload && payload.cwd); const maxDepth = Math.min(6, Math.max(1, (payload && payload.depth) || 4));
    const walk = (dir, depth) => {
      let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
      ents = ents.filter((d) => !SKIP_DIRS.has(d.name) && !d.name.endsWith('.log'));
      ents.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
      return ents.slice(0, 400).map((d) => {
        const p = path.join(dir, d.name); let size = 0; try { size = fs.statSync(p).size; } catch {}
        const node = { name: d.name, rel: relOf(base, p), isDir: d.isDirectory(), size };
        if (node.isDir && depth < maxDepth) node.children = walk(p, depth + 1);
        return node;
      });
    };
    return Promise.resolve({ ok: true, base, nodes: walk(base, 0) });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err), nodes: [] }); }
});
ipcMain.handle('ws:read', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const base = projBase(payload && payload.cwd); const target = path.resolve(base, String((payload && payload.rel) || ''));
    if (!inside(base, target)) return Promise.resolve({ ok: false, error: 'Path outside project' });
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return Promise.resolve({ ok: false, error: 'File not found' });
    const r = readFullText(target); return Promise.resolve({ ok: true, path: target, rel: relOf(base, target), ...r });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('ws:write', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const base = projBase(payload && payload.cwd); const target = path.resolve(base, String((payload && payload.rel) || ''));
    if (!inside(base, target) || target === base) return Promise.resolve({ ok: false, error: 'Path outside project' });
    const text = String((payload && payload.text) || '');
    if (Buffer.byteLength(text, 'utf8') > 5 * 1024 * 1024) return Promise.resolve({ ok: false, error: 'File too large (max 5MB)' });
    const existed = fs.existsSync(target);
    let backup = null;
    if (existed && fs.statSync(target).isFile()) { try { const r = readFullText(target); if (!r.binary) backup = r.text; } catch {} }
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, text, 'utf8');
    return Promise.resolve({ ok: true, path: target, rel: relOf(base, target), existed, backup });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('ws:mkdir', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const base = projBase(payload && payload.cwd); const target = path.resolve(base, String((payload && payload.rel) || ''));
    if (!inside(base, target) || target === base) return Promise.resolve({ ok: false, error: 'Path outside project' });
    fs.mkdirSync(target, { recursive: true });
    return Promise.resolve({ ok: true, rel: relOf(base, target) });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('ws:rename', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const base = projBase(payload && payload.cwd);
    const from = path.resolve(base, String((payload && payload.from) || ''));
    const to = path.resolve(base, String((payload && payload.to) || ''));
    if (!inside(base, from) || !inside(base, to) || from === base) return Promise.resolve({ ok: false, error: 'Path outside project' });
    if (!fs.existsSync(from)) return Promise.resolve({ ok: false, error: 'Not found' });
    if (fs.existsSync(to)) return Promise.resolve({ ok: false, error: 'Target already exists' });
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to);
    return Promise.resolve({ ok: true, rel: relOf(base, to) });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('ws:delete', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  try {
    const base = projBase(payload && payload.cwd); const target = path.resolve(base, String((payload && payload.rel) || ''));
    if (!inside(base, target) || target === base) return Promise.resolve({ ok: false, error: 'Path outside project' });
    if (!fs.existsSync(target)) return Promise.resolve({ ok: false, error: 'Not found' });
    let backup = null;
    try { if (fs.statSync(target).isFile()) { const r = readFullText(target); if (!r.binary) backup = r.text; } } catch {}
    fs.rmSync(target, { recursive: true, force: true });
    return Promise.resolve({ ok: true, backup });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
});
ipcMain.handle('ws:search', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, hits: [] });
  try {
    const base = projBase(payload && payload.cwd); const q = String((payload && payload.query) || '').trim();
    if (!q) return Promise.resolve({ ok: true, hits: [] });
    const hits = []; const needle = q.toLowerCase();
    const walk = (dir, depth) => {
      if (hits.length >= 200 || depth > 6) return;
      let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const d of ents) {
        if (hits.length >= 200) return;
        if (SKIP_DIRS.has(d.name)) continue;
        const p = path.join(dir, d.name);
        if (d.isDirectory()) walk(p, depth + 1);
        else if (d.isFile()) {
          try { const st = fs.statSync(p); if (st.size > 512 * 1024) continue; const r = readFullText(p, 512 * 1024); if (r.binary || !r.text) continue;
            const lines = r.text.split(/\r?\n/);
            for (let i = 0; i < lines.length && hits.length < 200; i++) if (lines[i].toLowerCase().includes(needle)) hits.push({ rel: relOf(base, p), line: i + 1, text: lines[i].trim().slice(0, 220) });
          } catch {}
        }
      }
    };
    walk(base, 0);
    return Promise.resolve({ ok: true, hits });
  } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err), hits: [] }); }
});
ipcMain.handle('ws:git', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, isRepo: false, files: [] });
  const base = projBase(payload && payload.cwd);
  return new Promise((resolve) => {
    const p = spawn('git', ['status', '--porcelain'], { cwd: base, windowsHide: true, shell: false });
    let out = ''; const t = setTimeout(() => { try { p.kill(); } catch {} resolve({ ok: false, isRepo: false, files: [] }); }, 8000);
    p.stdout.on('data', (d) => { if (out.length < 100000) out += d; });
    p.stderr.on('data', () => {});
    p.on('error', () => { clearTimeout(t); resolve({ ok: false, isRepo: false, files: [] }); });
    p.on('close', (code) => {
      clearTimeout(t);
      if (code !== 0) return resolve({ ok: false, isRepo: false, files: [] });
      const files = out.split(/\r?\n/).filter(Boolean).slice(0, 300).map((l) => ({ code: l.slice(0, 2).trim(), path: l.slice(3).trim().replace(/"/g, '') }));
      resolve({ ok: true, isRepo: true, files });
    });
  });
});
ipcMain.handle('ws:git-action', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender', code: -1, stdout: '', stderr: 'blocked sender', action: (payload && payload.action) || '' });
  const base = projBase(payload && payload.cwd);
  const action = String((payload && payload.action) || '');
  const FILE_ACTIONS = new Set(['diff-file', 'stage-file', 'unstage-file', 'discard-file']);
  let file = '';
  if (FILE_ACTIONS.has(action)) {
    file = String((payload && payload.file) || '');
    const bad = !file || file.length > 500 || file.startsWith('-') || path.isAbsolute(file) || /^[A-Za-z]:[\\/]/.test(file) || file.startsWith('/') || file.startsWith('\\') || /[\u0000-\u001F\u007F]/.test(file) || file.split(/[\\/]+/).includes('..') || !inside(base, path.resolve(base, file));
    if (bad) return Promise.resolve({ ok: false, error: 'Invalid file path', code: -1, stdout: '', stderr: 'Invalid file path', action });
  }
  let message = '';
  if (action === 'commit') {
    message = String((payload && payload.message) || '').replace(/[\r\n\u0000-\u001F\u007F]/g, '').trim();
    if (message.length < 1 || message.length > 200) return Promise.resolve({ ok: false, error: 'Invalid commit message', code: -1, stdout: '', stderr: 'Invalid commit message', action });
  }
  const ARGV = {
    'status': ['status', '--porcelain'],
    'diff': ['diff', '--no-color'],
    'diff-cached': ['diff', '--cached', '--no-color'],
    'diff-file': ['diff', '--no-color', '--', file],
    'add-all': ['add', '-A'],
    'stage-file': ['add', '--', file],
    'unstage-file': ['restore', '--staged', '--', file],
    'discard-file': ['restore', '--', file],
    'commit': ['commit', '-m', message],
    'log': ['log', '--oneline', '-20', '--no-color'],
    'branch': ['branch', '--show-current'],
  };
  if (!Object.prototype.hasOwnProperty.call(ARGV, action)) return Promise.resolve({ ok: false, error: 'Unknown git action' });
  const argv = ARGV[action];
  return new Promise((resolve) => {
    let stdout = '', stderr = '', total = 0, done = false;
    const p = spawn('git', argv, { cwd: base, windowsHide: true, shell: false });
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { try { p.kill(); } catch {} finish({ ok: false, code: -1, stdout: stdout.slice(0, 300000), stderr: (stderr + '\nTimed out after 20s').slice(0, 300000), action }); }, 20000);
    const append = (isErr, d) => {
      const s = String(d);
      if (total >= 300000) return;
      const room = 300000 - total;
      const chunk = s.length > room ? s.slice(0, room) : s;
      total += chunk.length;
      if (isErr) stderr += chunk; else stdout += chunk;
    };
    if (p.stdout) p.stdout.on('data', (d) => append(false, d));
    if (p.stderr) p.stderr.on('data', (d) => append(true, d));
    p.on('error', (err) => finish({ ok: false, code: -1, stdout, stderr: stderr || String(err && err.message || err), action }));
    p.on('close', (code) => finish({ ok: code === 0, code, stdout, stderr, action }));
  });
});
function termSend(termId, type, data) { if (win && !win.isDestroyed()) win.webContents.send('ws:term-event', { termId, type, ...data }); }
ipcMain.handle('ws:term-run', (e, payload) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false, error: 'blocked sender' });
  const { termId, cwd, command } = payload || {};
  if (typeof termId !== 'string' || !termId || typeof command !== 'string' || !command.trim()) return Promise.resolve({ ok: false, error: 'Invalid command' });
  const base = projBase(cwd);
  termSend(termId, 'data', { text: '$ ' + command.trim() + '\r\n' });
  const child = spawn('cmd.exe', ['/d', '/s', '/c', command], { cwd: base, windowsHide: true, shell: false, env: { ...process.env, USERPROFILE: process.env.USERPROFILE || HOME_DIR, HOME: process.env.HOME || HOME_DIR } });
  projRuns.set(termId, { child });
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => termSend(termId, 'data', { text: String(d) }));
  child.stderr.on('data', (d) => termSend(termId, 'data', { text: String(d) }));
  child.on('error', (err) => termSend(termId, 'data', { text: 'Could not start command: ' + err.message + '\r\n' }));
  child.on('close', (code) => { projRuns.delete(termId); termSend(termId, 'exit', { code }); });
  return Promise.resolve({ ok: true });
});
ipcMain.on('ws:term-stop', (e, termId) => {
  if (!senderOk(e)) return;
  const run = projRuns.get(termId); if (!run) return;
  try { spawn('taskkill', ['/pid', String(run.child.pid), '/T', '/F'], { windowsHide: true, shell: false }); } catch {}
  try { run.child.kill(); } catch {}
  projRuns.delete(termId);
});
function stopPreviewDev() { if (previewDev) { try { spawn('taskkill', ['/pid', String(previewDev.pid), '/T', '/F'], { windowsHide: true, shell: false }); } catch {} try { previewDev.kill(); } catch {} previewDev = null; } }
function startStaticServer(root) {
  return new Promise((resolve) => {
    if (previewServer && previewRoot === root) return resolve({ ok: true, port: previewPort, url: 'http://127.0.0.1:' + previewPort + '/' });
    if (previewServer) { try { previewServer.close(); } catch {} previewServer = null; }
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1');
        let rel = decodeURIComponent(u.pathname); if (rel === '/') rel = '/index.html';
        const target = path.resolve(root, '.' + rel);
        if (!inside(root, target)) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('Forbidden'); }
        let file = target;
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          const cand = path.join(target, 'index.html');
          if (fs.existsSync(cand)) file = cand; else { const idx = path.join(root, 'index.html'); if (fs.existsSync(idx)) file = idx; else { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('No index.html in project root. Create one or start the dev server.'); } }
        }
        const data = fs.readFileSync(file);
        res.writeHead(200, { 'Content-Type': mimeOf(file), 'Cache-Control': 'no-store' }); res.end(data);
      } catch (err) { try { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end(String(err && err.message || err)); } catch {} }
    });
    server.on('error', (err) => resolve({ ok: false, error: String(err && err.message || err) }));
    server.listen(0, '127.0.0.1', () => { previewServer = server; previewRoot = root; previewPort = server.address().port; resolve({ ok: true, port: previewPort, url: 'http://127.0.0.1:' + previewPort + '/', static: true }); });
  });
}
ipcMain.handle('ws:preview-start', async (e, payload) => {
  if (!senderOk(e)) return { ok: false, error: 'blocked sender' };
  const base = projBase(payload && payload.cwd);
  const mode = (payload && payload.mode) || 'auto';
  const pkgPath = path.join(base, 'package.json');
  let devCmd = null;
  try { if (fs.existsSync(pkgPath)) { const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')); const s = pkg.scripts || {}; if (s.dev) devCmd = 'npm run dev'; else if (s.start) devCmd = 'npm start'; else if (s.preview) devCmd = 'npm run preview'; } } catch {}
  if (mode === 'static' || !devCmd) {
    const r = await startStaticServer(base);
    return { ...r, cwd: base, note: !devCmd ? 'No dev script in package.json — serving project files statically on 127.0.0.1.' : r.note };
  }
  stopPreviewDev();
  const child = spawn('cmd.exe', ['/d', '/s', '/c', devCmd + ' -- --host 127.0.0.1 --port 5173'], { cwd: base, windowsHide: true, shell: false, env: { ...process.env } });
  previewDev = child;
  const url = 'http://127.0.0.1:5173/';
  const ready = await new Promise((resolve) => {
    let out = ''; const t0 = Date.now();
    const onData = (d) => { out += String(d); const m = out.match(/https?:\/\/127\.0\.0\.1:\d+\/?|https?:\/\/localhost:\d+\/?/); if (m) { clearInterval(iv); resolve({ ok: true, url: m[0].endsWith('/') ? m[0] : m[0] + '/', out }); } };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    const iv = setInterval(() => { if (Date.now() - t0 > 60000) { clearInterval(iv); resolve({ ok: (child.exitCode === null), url, out }); } }, 250);
    child.on('close', (code) => { clearInterval(iv); resolve({ ok: false, url, out, error: 'Dev server exited (' + code + '): ' + out.slice(-2000) }); });
  });
  return { ...ready, cwd: base, command: devCmd };
});
ipcMain.handle('ws:preview-stop', (e) => {
  if (!senderOk(e)) return Promise.resolve({ ok: false });
  stopPreviewDev();
  if (previewServer) { try { previewServer.close(); } catch {} previewServer = null; previewRoot = null; }
  return Promise.resolve({ ok: true });
});
app.on('before-quit', () => { stopPreviewDev(); if (previewServer) { try { previewServer.close(); } catch {} } for (const [, r] of projRuns) { try { r.child.kill(); } catch {} } projRuns.clear(); });
