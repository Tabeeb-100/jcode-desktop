'use strict';
/* ============================================================
   workspace-v3.js — Chat / Code dual-mode workspace
   Layers over app.js (window.__jcodeDesk) without modifying it.
   - Global top nav: Chat/Code switch, project, palette, theme, status
   - Chat polish: search filter, pinning, date grouping, composer
     toggles (Web search / Thinking), message edit/feedback/regen
   - Code workspace: explorer, editor tabs, local highlighter,
     find/replace, integrated terminal, live preview, agent panel
     with snapshot diffs + accept/reject + undo
   - Ctrl+K command palette, v3 settings modal
   Browser fallback (no Electron bridge): in-memory virtual FS so
   every control still works honestly.
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const api = () => window.jcodeAPI || null;
  const desk = () => window.__jcodeDesk || null;
  const toast = (m) => { try { desk() && desk().toast(m); } catch { const t = $('#toast'); if (t) { t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); } } };
  const hasBridge = () => !!api();

  /* ---------- adaptive prompt boxes: grow with content instead of scrolling away the top ---------- */
  function growTa(ta, maxPx) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, maxPx) + 'px';
    ta.dataset._agv = ta.value;
    ta.dataset._agw = String(ta.clientWidth);
  }
  function installAutoGrow(id, maxPx) {
    const ta = document.getElementById(id);
    if (!ta) return null;
    ta.addEventListener('input', () => growTa(ta, maxPx));
    ta.addEventListener('change', () => growTa(ta, maxPx));
    growTa(ta, maxPx);
    return ta;
  }
  const _agComposer = installAutoGrow('composerInput', 640);
  const _agAgent = installAutoGrow('agentTa', 640);
  window.addEventListener('resize', () => { growTa(_agComposer, 640); growTa(_agAgent, 640); });
  /* Catch programmatic inserts (dictation, slash picks, suggested prompts) that set .value without an input event, and re-wrap on width changes. */
  setInterval(() => {
    if (_agComposer && (_agComposer.value !== _agComposer.dataset._agv || String(_agComposer.clientWidth) !== _agComposer.dataset._agw)) growTa(_agComposer, 640);
    if (_agAgent && (_agAgent.value !== _agAgent.dataset._agv || String(_agAgent.clientWidth) !== _agAgent.dataset._agw)) growTa(_agAgent, 640);
  }, 350);

  /* ---------- icons ---------- */
  const svg = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const IC = {
    chat: svg('<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/>'),
    code: svg('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 4l-3 16"/>'),
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    folderOpen: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m3 17 8.5-6L21 17"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.11 1.55h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a2 2 0 0 0 .34 1.87z"/>'),
    x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    refresh: svg('<path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/>'),
    terminal: svg('<path d="m4 17 6-5-6-5M12 19h8"/>'),
    eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    external: svg('<path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>'),
    chevR: svg('<path d="m9 6 6 6-6 6"/>'),
    panel: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    monitor: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    thumbUp: svg('<path d="M7 22V11M5 11H3v11h2zM7 11l4.5-8c1.8 0 3 1.4 2.5 3.2L13.6 9H20a2 2 0 0 1 2 2.4l-1.2 8A2 2 0 0 1 18.8 21H7"/>'),
    thumbDown: svg('<path d="M17 2v11M19 13h2V2h-2zM17 13l-4.5 8c-1.8 0-3-1.4-2.5-3.2L10.4 15H4a2 2 0 0 1-2-2.4l1.2-8A2 2 0 0 1 5.2 3H17"/>'),
    pencil: svg('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>'),
    brain: svg('<path d="M12 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5.2A3 3 0 0 1 15 18a3 3 0 0 1-3-2 3 3 0 0 1-3 2 3 3 0 0 1-3-2 3 3 0 0 1-2-5.8A3 3 0 0 1 9 7a3 3 0 0 1 3-3zM12 4v16"/>'),
    sparkles: svg('<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    wrench: svg('<path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z"/>'),
    trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
    file: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'),
    play: svg('<path d="m6 4 14 8-14 8z"/>'),
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    arrowUp: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
    pin: svg('<path d="M12 17v5M9 3h6l-1 7 3 3H7l3-3z"/>'),
    at: svg('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>'),
    undo: svg('<path d="M3 7v6h6M3 13a9 9 0 1 0 2-7.5L3 7"/>'),
    eraser: svg('<path d="m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21"/><path d="M22 21H7M5 11l9 9"/>'),
    save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>'),
    find: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    replace: svg('<path d="M17 3l4 4-4 4M3 7h17M7 21l-4-4 4-4M21 17H4"/>'),
    type: svg('<path d="M4 7V4h16v3M9 20h6M12 4v16"/>'),
    gauge: svg('<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>'),
  };
  function fileIcon(name, isDir) {
    if (isDir) return IC.folder;
    const e = (String(name).split('.').pop() || '').toLowerCase();
    const wrap = (inner, color) => '<span style="color:' + color + ';display:inline-flex">' + inner + '</span>';
    if (['js', 'mjs', 'cjs'].includes(e)) return wrap(IC.file, '#e8b93e');
    if (['ts', 'tsx'].includes(e)) return wrap(IC.file, '#4f8ff7');
    if (['jsx'].includes(e)) return wrap(IC.file, '#61dafb');
    if (e === 'py') return wrap(IC.file, '#4b8bbe');
    if (e === 'rs') return wrap(IC.file, '#e08a66');
    if (e === 'html' || e === 'htm') return wrap(IC.file, '#e8710a');
    if (e === 'css' || e === 'scss') return wrap(IC.file, '#7c5cd6');
    if (e === 'json') return wrap(IC.file, '#c9a227');
    if (e === 'md') return wrap(IC.file, '#7a8a99');
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico'].includes(e)) return wrap(IC.file, '#b07cd8');
    if (e === 'toml' || e === 'yml' || e === 'yaml' || e === 'ini') return wrap(IC.file, '#8a8578');
    if (['sh', 'ps1', 'bat', 'cmd'].includes(e)) return wrap(IC.terminal, '#7ee2a0');
    if (['tsx', 'vue'].includes(e)) return wrap(IC.file, '#42b883');
    return IC.file;
  }

  /* ---------- persistent v3 prefs ---------- */
  const PKEY = 'jcode-ws-v3';
  let P = { mode: 'chat', webSearch: false, thinking: 'auto', pinned: {}, feedback: {}, fontSize: 15, wordWrap: false, tabSize: 2, dockOpen: false, dockTab: 'terminal', canvasOpen: false, device: 'desktop', panelW: { left: 252, right: 360, canvas: 460 }, projects: [] };
  try { const d = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (d) P = { ...P, ...d, panelW: { ...P.panelW, ...(d.panelW || {}) } }; } catch {}
  if (!(P.fontSize >= 13)) P.fontSize = 15; // sanity floor only — honour an explicit 13.5px choice
  if (![2, 4, 8].includes(P.tabSize)) P.tabSize = 2;
  function saveP() { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch {} }
  function settings() { try { return JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').settings || {}; } catch { return {}; } }
  function getCwd() { const d = desk(); try { return (d && d.getCwd()) || settings().cwd || ''; } catch { return settings().cwd || ''; } }
  function projName(cwd) { if (!cwd) return 'Home folder'; return cwd.split(/[\\/]/).filter(Boolean).pop() || cwd; }
  function rememberProject(cwd) { if (!cwd) return; P.projects = [cwd, ...P.projects.filter((x) => x !== cwd)].slice(0, 8); if (!P.defaultProject) P.defaultProject = cwd; saveP(); }

  /* ---------- virtual FS (browser fallback, honest) ---------- */
  const VFS = {
    files: {
      'README.md': '# Demo project\n\nThis is a browser-only demo workspace (no Electron bridge).\nOpen the app with `npm start` for real files and the agent.\n\n- Ask the agent to inspect, explain, edit, debug or refactor this project\n',
      'index.html': '<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="UTF-8"><title>Demo</title>\n<style>body{font-family:system-ui;margin:40px;background:#faf9f5;color:#202020}h1{color:#ba5b3c}</style></head>\n<body>\n<h1>It works</h1>\n<p>Static preview of a virtual file. Edit index.html, then press Restart preview.</p>\n<script>console.log("hello from virtual preview")</' + 'script>\n</body></html>\n',
      'src/app.js': '// demo script\nfunction greet(name) {\n  return "Hello, " + name;\n}\nconsole.log(greet("world"));\n',
      'package.json': '{\n  "name": "demo-project",\n  "private": true,\n  "scripts": { "dev": "echo no dev server in browser mode" }\n}\n',
    },
    dirs: new Set(['', 'src']),
  };
  function vfsTree() {
    const root = { name: '(virtual)', rel: '', isDir: true, children: [] };
    const byPath = { '': root };
    const ensure = (rel) => { if (byPath[rel]) return byPath[rel]; const parts = rel.split('/'); let cur = root, curRel = ''; for (const p of parts) { if (!p) continue; curRel = curRel ? curRel + '/' + p : p; if (!byPath[curRel]) { const n = { name: p, rel: curRel, isDir: true, children: [] }; cur.children.push(n); byPath[curRel] = n; } cur = byPath[curRel]; } return cur; };
    [...VFS.dirs].forEach((d) => { if (d) ensure(d); });
    Object.keys(VFS.files).forEach((rel) => { const dirRel = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''; const parent = ensure(dirRel); parent.children.push({ name: rel.split('/').pop(), rel, isDir: false, size: VFS.files[rel].length }); });
    const sortKids = (n) => { n.children.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1)); n.children.forEach(sortKids); };
    sortKids(root);
    return root.children;
  }

  /* ============================================================
     GLOBAL NAV
     ============================================================ */
  const body = document.body;
  function fillChrome() {
    $('#modeChatBtn').innerHTML = IC.chat + '<span>Chat</span>';
    $('#modeCodeBtn').innerHTML = IC.code + '<span>Code</span>';
    $('#gnavSearch').innerHTML = IC.search + '<span class="gs-label">Search commands</span><kbd>Ctrl K</kbd>';
    $('#gnavSettings').innerHTML = IC.gear;
    updateThemeIcon();
    updateProjBtn(); updateNavStatus();
    // move window buttons into global nav (originals become inert duplicates; hide originals container)
    const src = $('.topbar .win-btns'); const dst = $('#gnavWinBtns');
    if (src && dst && !dst.children.length) { [...src.children].forEach((b) => dst.appendChild(b)); src.style.display = 'none'; }
    const av = $('#gnavAvatar'); av.textContent = (settings().name || 'jcode agent').trim().charAt(0).toUpperCase() || 'J';
    const sub = settings().provider && settings().provider !== 'auto' ? settings().provider : 'agent ready';
    $('#gnavSub').textContent = sub;
  }
  function updateThemeIcon() {
    const b = $('#gnavTheme'); if (!b) return;
    const t = settings().theme || 'system';
    b.innerHTML = t === 'dark' ? IC.moon : t === 'light' ? IC.sun : IC.monitor;
    b.title = 'Appearance: ' + t + ' — click to change';
  }
  function updateProjBtn() {
    const cwd = getCwd(); const b = $('#gnavProj');
    b.innerHTML = IC.folder + '<span class="pj-name">' + esc(projName(cwd)) + '</span>' + (cwd ? '<span class="pj-path">' + esc(cwd) + '</span>' : '');
    b.title = cwd || 'Choose a project folder';
    const pn = $('#wsProjName'); if (pn) pn.textContent = projName(cwd);
    updateSessionHeader();
  }
  function updateSessionHeader() {
    const cwd = getCwd() || WS.cwd || '';
    const nameEl = $('#ccSessProj'); const cwdEl = $('#ccSessCwd'); const modelEl = $('#ccSessModel'); const hintEl = $('#agentHint');
    if (nameEl) nameEl.textContent = cwd ? projName(cwd) : 'home folder';
    if (cwdEl) cwdEl.textContent = cwd || 'home folder';
    if (modelEl) { const st = settings(); const parts = []; if (st.model) parts.push(st.model); if (st.provider && st.provider !== 'auto') parts.push(st.provider); modelEl.textContent = parts.length ? parts.join(' · ') : 'auto'; }
    if (hintEl && !WS.agent.busy) hintEl.textContent = 'Enter sends · Shift+Enter newline · Ctrl+K commands';
  }
  function updateNavStatus(busy) {
    const el = $('#gnavStatus'); if (!el) return;
    const dot = el.querySelector('.dot'); const txt = el.querySelector('.st-txt');
    if (busy) { dot.className = 'dot busy'; txt.textContent = 'agent working…'; return; }
    const ok = hasBridge() && document.querySelector('#statusDot') && !document.querySelector('#statusDot').classList.contains('off');
    dot.className = 'dot' + (ok ? '' : ' off');
    txt.textContent = !hasBridge() ? 'browser preview — no agent' : ok ? 'agent ready' : 'agent not found';
  }
  function setMode(m) {
    P.mode = m === 'code' ? 'code' : 'chat'; saveP();
    body.classList.toggle('mode-code', P.mode === 'code');
    body.classList.toggle('mode-chat', P.mode !== 'code');
    $('#modeChatBtn').classList.toggle('active', P.mode === 'chat');
    $('#modeCodeBtn').classList.toggle('active', P.mode === 'code');
    try { document.title = P.mode === 'code' ? 'Jcode — Code' : 'Jcode'; } catch {}
    if (P.mode === 'code') { enterCode(); try { $('#agentTa')?.focus(); } catch {} }
    else { try { if (innerWidth > 900 && !settings().sidebarCollapsed) $('#app').classList.remove('sidebar-collapsed'); } catch {} setTimeout(() => { try { $('#composerInput')?.focus(); } catch {} }, 60); }
  }
  $('#modeChatBtn').addEventListener('click', () => setMode('chat'));
  $('#modeCodeBtn').addEventListener('click', () => setMode('code'));
  $('#gnavProj').addEventListener('click', async () => {
    const d = desk();
    if (d && d.pickFolderFlow) { await d.pickFolderFlow(); const cwd = getCwd(); rememberProject(cwd); updateProjBtn(); if (P.mode === 'code') loadTree(true); toast('Project: ' + (cwd || 'home')); }
    else toast('Folder picker needs the Electron app — browser preview uses a virtual demo project');
  });
  $('#gnavTheme').addEventListener('click', () => { const tb = $('#themeBtn'); if (tb) tb.click(); setTimeout(updateThemeIcon, 30); });
  $('#gnavSettings').addEventListener('click', openSettingsV3);
  $('#gnavAvatar').addEventListener('click', openSettingsV3);
  $('#gnavSearch').addEventListener('click', openPalette);

  /* ---------- window button rewire safety (moved nodes keep listeners in app.js) ---------- */
  /* originals keep their app.js handlers because we moved the same nodes */

  /* ============================================================
     CHAT POLISH
     ============================================================ */
  // sidebar search + grouping + pinning (observes app.js renders)
  let convQuery = '';
  function groupLabel(ts) {
    const now = new Date(); const d = new Date(ts || Date.now());
    const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(now) - start(d)) / 86400000);
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return 'Previous 7 days';
    if (diff < 30) return 'Previous 30 days';
    return 'Older';
  }
  let decoratingConv = false; let lastConvKey = '';
  function decorateConversations() {
    if (decoratingConv) return;
    const list = $('#convList'); if (!list) return;
    const d = desk(); const chats = d ? d.getChats() : [];
    // bail out when nothing changed since last decoration (observer fires on our own writes)
    const key = chats.map((c) => c.id + ':' + (c.title || '')).join('|') + '#' + convQuery + '#' + Object.keys(P.pinned).filter((k) => P.pinned[k]).join(',');
    const already = !!list.querySelector('.pin') && !!list.querySelector('.side-group');
    if (key === lastConvKey && already) return;
    decoratingConv = true;
    try {
    const byId = {}; chats.forEach((c) => { byId[c.id] = c; });
    // filter
    $$('.conv-item', list).forEach((el) => {
      const c = byId[el.dataset.chatId]; if (!c) return;
      const match = !convQuery || (c.title || '').toLowerCase().includes(convQuery);
      el.style.display = match ? '' : 'none';
      // pin button
      if (!el.querySelector('.pin')) {
        const pin = document.createElement('button'); pin.className = 'pin' + (P.pinned[c.id] ? ' on' : '');
        pin.innerHTML = IC.pin; pin.title = P.pinned[c.id] ? 'Unpin' : 'Pin conversation';
        pin.addEventListener('click', (e) => { e.stopPropagation(); P.pinned[c.id] = !P.pinned[c.id]; saveP(); decorateConversations(); toast(P.pinned[c.id] ? 'Pinned' : 'Unpinned'); });
        const del = el.querySelector('.del'); if (del) el.insertBefore(pin, del); else el.appendChild(pin);
      } else { el.querySelector('.pin').classList.toggle('on', !!P.pinned[c.id]); }
    });
    // grouping headers: rebuild order pinned first, then date groups
    if (!convQuery) {
      const items = $$('.conv-item', list);
      const pinned = items.filter((el) => P.pinned[el.dataset.chatId]);
      const rest = items.filter((el) => !P.pinned[el.dataset.chatId]);
      const frag = document.createDocumentFragment();
      const mkHead = (label) => { const h = document.createElement('div'); h.className = 'side-group'; h.textContent = label; return h; };
      if (pinned.length) frag.appendChild(mkHead('Pinned'));
      pinned.forEach((el) => frag.appendChild(el));
      let lastG = '';
      rest.forEach((el) => { const c = byId[el.dataset.chatId]; const g = groupLabel(c && c.created); if (g !== lastG) { frag.appendChild(mkHead(g)); lastG = g; } frag.appendChild(el); });
      // clear existing group headers then append in new order
      $$('.side-group', list).forEach((h) => h.remove());
      list.appendChild(frag);
    } else {
      $$('.side-group', list).forEach((h) => h.remove());
    }
    lastConvKey = key;
    } finally { decoratingConv = false; }
  }
  $('#convSearchIcon').innerHTML = IC.search;
  $('#convSearch').addEventListener('input', (e) => { convQuery = e.target.value.trim().toLowerCase(); decorateConversations(); });
  new MutationObserver(() => { if (P.mode === 'chat') decorateConversations(); }).observe($('#convList') || document.body, { childList: true, subtree: true });

  // composer toggles: web search + thinking level
  function decorateComposer() {
    const wrap = $('#compToggles'); if (!wrap || wrap.children.length) return;
    const web = document.createElement('button'); web.className = 'comp-tgl' + (P.webSearch ? ' on' : ''); web.innerHTML = IC.globe + '<span>Web search</span>'; web.title = 'Tell the agent to search the web (adds an instruction to your prompt)';
    web.addEventListener('click', () => { P.webSearch = !P.webSearch; saveP(); web.classList.toggle('on', P.webSearch); toast(P.webSearch ? 'Web search on — the agent will browse for current facts' : 'Web search off'); });
    const think = document.createElement('button'); think.className = 'think-sel'; think.title = 'Reasoning effort hint sent with your prompt';
    const label = () => 'Think: ' + P.thinking;
    think.innerHTML = IC.brain + '<span>' + esc(label()) + '</span>';
    think.addEventListener('click', () => {
      const order = ['auto', 'low', 'medium', 'high'];
      P.thinking = order[(order.indexOf(P.thinking) + 1) % order.length]; saveP();
      think.innerHTML = IC.brain + '<span>' + esc(label()) + '</span>'; toast('Reasoning: ' + P.thinking);
    });
    wrap.appendChild(web); wrap.appendChild(think);
  }
  // intercept send to prepend hints (capture phase, runs before app.js handler bubbles? app uses its own click; we wrap by patching input value on Enter/click)
  function promptHints() {
    const bits = [];
    if (P.webSearch) bits.push('Use web search to verify current facts and cite sources.');
    if (P.thinking && P.thinking !== 'auto') bits.push('Reasoning effort: ' + P.thinking + '. Think carefully step by step.');
    return bits.length ? bits.join(' ') + '\n\n' : '';
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const t = e.target;
    if (t && t.id === 'composerInput') { const h = promptHints(); if (h && !t.value.startsWith(h)) t.value = h + t.value; }
  }, true);
  $('#sendBtn')?.addEventListener('click', () => { const inp = $('#composerInput'); const h = promptHints(); if (inp && h && !inp.value.startsWith(h)) inp.value = h + inp.value; }, true);

  // message actions: edit user msg, feedback, regenerate
  let decoratingMsg = false;
  function decorateMessages() {
    if (decoratingMsg) return; decoratingMsg = true;
    try { decorateMessagesInner(); } finally { decoratingMsg = false; }
  }
  function decorateMessagesInner() {
    const inner = $('#scrollInner'); if (!inner) return;
    const d = desk(); const chats = d ? d.getChats() : [];
    const active = chats.find((c) => c.id === d?.getActiveId()) || chats[0];
    if (!active) return;
    const rows = $$('.row', inner);
    rows.forEach((row, idx) => {
      const m = active.messages[idx]; if (!m) return;
      if (m.role === 'user' && !row.querySelector('[data-v3edit]')) {
        const bar = document.createElement('div'); bar.className = 'msg-actions';
        bar.innerHTML = '<button class="act-btn" data-v3edit title="Edit and resend">' + IC.pencil + 'Edit</button><button class="act-btn" data-v3copy title="Copy">' + IC.copy + 'Copy</button>';
        row.appendChild(bar);
        bar.querySelector('[data-v3edit]').addEventListener('click', () => startEditUser(row, m, idx));
        bar.querySelector('[data-v3copy]').addEventListener('click', () => { navigator.clipboard?.writeText(m.text || '').then(() => toast('Copied')); });
      }
      if (m.role === 'assistant' && !row.querySelector('[data-v3fb]')) {
        const actions = row.querySelector('.msg-actions') || (() => { const x = document.createElement('div'); x.className = 'msg-actions'; row.appendChild(x); return x; })();
        const up = document.createElement('button'); up.className = 'act-btn' + (P.feedback[idx] === 'up' ? ' on' : ''); up.innerHTML = IC.thumbUp; up.title = 'Good response'; up.setAttribute('data-v3fb', 'up');
        const dn = document.createElement('button'); dn.className = 'act-btn' + (P.feedback[idx] === 'down' ? ' on' : ''); dn.innerHTML = IC.thumbDown; dn.title = 'Bad response'; dn.setAttribute('data-v3fb', 'down');
        const regen = document.createElement('button'); regen.className = 'act-btn'; regen.innerHTML = IC.refresh + 'Regenerate'; regen.title = 'Regenerate this reply';
        const setFb = (v) => { P.feedback[idx] = P.feedback[idx] === v ? '' : v; saveP(); up.classList.toggle('on', P.feedback[idx] === 'up'); dn.classList.toggle('on', P.feedback[idx] === 'down'); toast(P.feedback[idx] ? (v === 'up' ? 'Thanks — feedback saved' : 'Feedback saved — try Regenerate') : 'Feedback cleared'); };
        up.addEventListener('click', () => setFb('up'));
        dn.addEventListener('click', () => setFb('down'));
        regen.addEventListener('click', () => {
          const lastUser = [...active.messages].reverse().find((x) => x.role === 'user');
          const inp = $('#composerInput');
          if (lastUser && inp) { inp.value = lastUser.text; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); toast('Prompt restored — press Enter to regenerate'); }
        });
        actions.appendChild(up); actions.appendChild(dn); actions.appendChild(regen);
      }
    });
    // streaming syntax highlight for code blocks + welcome quick actions
    $$('.prose pre code', inner).forEach((code) => {
      if (code.dataset.hl) return; code.dataset.hl = '1';
      code.innerHTML = highlight(langFromPre(code), code.textContent || '');
    });
    const empty = inner.querySelector('.empty');
    if (empty && !empty.querySelector('.quick-grid')) {
      const q = document.createElement('div'); q.className = 'quick-grid';
      const items = [
        { icon: IC.search, label: 'Research', prompt: 'Research this topic thoroughly and summarize the key findings with sources: ' },
        { icon: IC.pencil, label: 'Write', prompt: 'Help me write this clearly and well: ' },
        { icon: IC.gauge, label: 'Analyze', prompt: 'Analyze the following data / situation and give me insights: ' },
        { icon: IC.brain, label: 'Explain', prompt: 'Explain this in simple terms, then go deeper: ' },
        { icon: IC.sparkles, label: 'Create', prompt: 'Create something original for me: ' },
      ];
      items.forEach((it) => { const b = document.createElement('button'); b.className = 'quick-chip'; b.innerHTML = it.icon + '<span>' + esc(it.label) + '</span>'; b.addEventListener('click', () => { const inp = $('#composerInput'); if (inp) { inp.value = it.prompt; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); } }); q.appendChild(b); });
      empty.appendChild(q);
    }
  }
  function langFromPre(code) { return ''; }
  function startEditUser(row, msg, idx) {
    if (row.querySelector('.edit-box')) return;
    const bubble = row.querySelector('.bubble-user'); if (!bubble) return;
    const box = document.createElement('div'); box.className = 'edit-box';
    box.innerHTML = '<textarea aria-label="Edit message"></textarea><div class="edit-row"><button class="edit-cancel">Cancel</button><button class="edit-send">Resend</button></div>';
    const ta = box.querySelector('textarea'); ta.value = msg.text || '';
    bubble.style.display = 'none'; bubble.after(box); ta.focus();
    box.querySelector('.edit-cancel').addEventListener('click', () => { box.remove(); bubble.style.display = ''; });
    box.querySelector('.edit-send').addEventListener('click', () => {
      const text = ta.value.trim(); if (!text) return;
      msg.text = text;
      const d = desk(); const chats = d ? d.getChats() : []; const active = chats.find((c) => c.id === d?.getActiveId());
      if (active) { active.messages = active.messages.slice(0, idx + 1); try { localStorage.setItem('jcode-desktop-v1', JSON.stringify({ chats, activeId: d.getActiveId(), settings: settings() })); } catch {} }
      const inp = $('#composerInput'); if (inp) { inp.value = text; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      toast('Message edited — press Enter to send the new version');
      setTimeout(() => { const send = $('#sendBtn'); if (send && !send.disabled) send.click(); }, 30);
    });
  }
  new MutationObserver(() => { if (P.mode === 'chat') { decorateMessages(); } }).observe($('#scrollInner') || document.body, { childList: true, subtree: true });

  /* ============================================================
     CODE WORKSPACE
     ============================================================ */
  const WS = {
    cwd: '', ready: false, tree: [], git: new Map(), openDirs: new Set(['']),
    tabs: [], activeRel: null, // {rel, text, saved, binary, truncated}
    terms: [], activeTerm: 0, termSeq: 0,
    preview: { url: '', running: false, starting: false, device: 'desktop' },
    agent: { runId: null, busy: false, ctx: 0, undoStack: [], redoStack: [], feedSeq: 0, snapshot: new Map(), attached: [] },
    searchHits: [],
  };
  function wsCwd() { return WS.cwd || getCwd(); }
  function enterCode() {
    const cwd = getCwd();
    $('#convSearch') && null;
    updateProjBtn(); updateNavStatus(WS.agent.busy);
    if (cwd !== WS.cwd || !WS.ready) { WS.cwd = cwd; WS.tabs = []; WS.activeRel = null; WS.snapshot = new Map(); loadTree(true); }
    updateSessionHeader();
    renderTabs(); renderEditorState(); renderPreviewBar();
    syncEditor();
    restoreCodeFeed();
    { document.getElementById('codeRoot')?.classList.toggle('code-landing', !WS._codeStarted); }
  }

  /* ---------- explorer ---------- */
  async function loadTree(force) {
    const cwd = wsCwd();
    const treeEl = $('#wsTree'); const hitsEl = $('#wsHits');
    treeEl.hidden = false; hitsEl.hidden = true;
    if (!hasBridge()) {
      WS.tree = vfsTree(); WS.git = new Map(); renderTree(); return;
    }
    treeEl.innerHTML = '<div class="ws-empty">Loading project…</div>';
    try {
      const [t, g] = await Promise.all([api().wsTree({ cwd, depth: 5 }), api().wsGit({ cwd }).catch(() => ({ files: [] }))]);
      if (t && t.ok) { WS.tree = t.nodes || []; WS.cwd = t.base || cwd; }
      else { WS.tree = []; toast('Could not read folder: ' + ((t && t.error) || 'unknown')); }
      WS.git = new Map((g && g.files || []).map((f) => [f.path, f.code]));
      rememberProject(WS.cwd); updateProjBtn();
    } catch (e) { WS.tree = []; }
    renderTree();
  }
  function fmtSize(n) { if (!n) return ''; return n < 1024 ? n + 'B' : n < 1024 * 1024 ? (n / 1024).toFixed(0) + 'K' : (n / 1048576).toFixed(1) + 'M'; }
  function gitBadge(code) {
    if (!code) return '';
    const c = String(code);
    if (/^\?\?/.test(c) || c.includes('A')) return '<span class="git a" title="Untracked / added">A</span>';
    if (c.includes('D')) return '<span class="git x" title="Deleted">D</span>';
    return '<span class="git m" title="Modified">M</span>';
  }
  function renderTree() {
    const el = $('#wsTree');
    if (!WS.tree.length) { el.innerHTML = '<div class="ws-empty">No files here yet.<br><br>Create a file with the + button, or open another folder.</div>'; return; }
    el.innerHTML = '';
    const renderNodes = (nodes, parent) => {
      nodes.forEach((n) => {
        const row = document.createElement('div');
        row.className = 'tn-row' + (n.rel === WS.activeRel ? ' active' : '') + (n.isDir && WS.openDirs.has(n.rel) ? ' open' : '');
        row.innerHTML = '<span class="tw">' + (n.isDir ? IC.chevR : '') + '</span><span class="fi">' + fileIcon(n.name, n.isDir) + '</span><span class="nm">' + esc(n.name) + '</span>' + gitBadge(WS.git.get(n.rel)) + (!n.isDir && n.size ? '<span class="sz">' + fmtSize(n.size) + '</span>' : '');
        row.title = n.rel;
        row.addEventListener('click', (e) => {
          if (e.target.closest('.tn-input')) return;
          if (n.isDir) { WS.openDirs.has(n.rel) ? WS.openDirs.delete(n.rel) : WS.openDirs.add(n.rel); renderTree(); }
          else openFile(n.rel);
        });
        row.addEventListener('dblclick', () => { if (!n.isDir) openFile(n.rel, true); });
        row.addEventListener('contextmenu', (e) => { e.preventDefault(); treeMenu(n); });
        parent.appendChild(row);
        if (n.isDir && WS.openDirs.has(n.rel) && n.children) { const kids = document.createElement('div'); kids.className = 'tn-kids'; parent.appendChild(kids); renderNodes(n.children, kids); }
      });
    };
    renderNodes(WS.tree, el);
  }
  function treeMenu(n) {
    const root = $('#menuRoot'); root.innerHTML = '';
    const m = document.createElement('div'); m.className = 'menu v3ctx';
    const item = (icon, label, fn, danger) => '<button class="menu-item" data-act="' + label + '"' + (danger ? ' style="color:var(--v2-danger)"' : '') + '>' + icon + esc(label) + '</button>';
    m.innerHTML = item(IC.file, 'Open', 0) + item(IC.pencil, 'Rename', 0) + item(IC.trash, 'Delete', 0, true);
    $('#menuRoot').appendChild(m);
    m.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      m.remove();
      const act = b.dataset.act;
      if (act === 'Open') { if (n.isDir) { WS.openDirs.add(n.rel); renderTree(); } else openFile(n.rel); }
      if (act === 'Rename') renameNode(n);
      if (act === 'Delete') {
        if (!confirm('Delete "' + n.rel + '" permanently?')) return;
        await deleteNode(n.rel);
      }
    }));
    const close = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', close); } };
    setTimeout(() => document.addEventListener('click', close), 0);
    m.style.position = 'fixed'; m.style.left = '12px'; m.style.top = '90px';
  }
  async function deleteNode(rel) {
    if (!hasBridge()) { delete VFS.files[rel]; WS.tabs = WS.tabs.filter((t) => t.rel !== rel); if (WS.activeRel === rel) WS.activeRel = WS.tabs[0]?.rel || null; WS.tree = vfsTree(); renderTree(); renderTabs(); syncEditor(); toast('Deleted ' + rel); return; }
    const r = await api().wsDelete({ cwd: WS.cwd, rel });
    if (r && r.ok) { WS.tabs = WS.tabs.filter((t) => t.rel !== rel); if (WS.activeRel === rel) WS.activeRel = WS.tabs[0]?.rel || null; if (r.backup != null) { WS.agent.undoStack.push({ rel, before: r.backup, after: null }); WS.agent.redoStack = []; } await loadTree(); renderTabs(); syncEditor(); toast('Deleted ' + rel); }
    else toast('Delete failed: ' + ((r && r.error) || 'unknown'));
  }
  function renameNode(n) {
    const rows = $$('.tn-row'); const row = rows.find((r) => r.title === n.rel); if (!row) { toast('Open the folder first, then rename'); return; }
    const nm = row.querySelector('.nm'); if (!nm) return;
    const input = document.createElement('input'); input.className = 'tn-input'; input.value = n.name;
    nm.replaceWith(input); input.focus(); input.select();
    const commit = async () => {
      const val = input.value.trim(); if (!val || val === n.name) { renderTree(); return; }
      const dir = n.rel.includes('/') ? n.rel.slice(0, n.rel.lastIndexOf('/') + 1) : '';
      const to = dir + val;
      if (!hasBridge()) { if (!n.isDir && VFS.files[n.rel] != null) { VFS.files[to] = VFS.files[n.rel]; delete VFS.files[n.rel]; } WS.tree = vfsTree(); renderTree(); toast('Renamed to ' + to); return; }
      const r = await api().wsRename({ cwd: WS.cwd, from: n.rel, to });
      if (r && r.ok) { WS.tabs.forEach((t) => { if (t.rel === n.rel) t.rel = to; }); if (WS.activeRel === n.rel) WS.activeRel = to; await loadTree(); renderTabs(); toast('Renamed to ' + to); }
      else { toast('Rename failed: ' + ((r && r.error) || 'unknown')); renderTree(); }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') renderTree(); e.stopPropagation(); });
    input.addEventListener('blur', commit);
  }
  async function createNode(isDir) {
    const name = prompt(isDir ? 'New folder name (relative to project root):' : 'New file name (relative to project root):', isDir ? 'new-folder' : 'new-file.txt');
    if (!name || !name.trim()) return;
    const rel = name.trim().replace(/^[\\/]+/, '');
    if (!hasBridge()) {
      if (isDir) VFS.dirs.add(rel); else VFS.files[rel] = '';
      WS.tree = vfsTree(); WS.openDirs.add(rel.split('/')[0]); renderTree();
      if (!isDir) openFile(rel);
      toast('Created ' + rel); return;
    }
    try {
      if (isDir) { const r = await api().wsMkdir({ cwd: WS.cwd, rel }); if (!r.ok) return toast('Create failed: ' + r.error); }
      else { const r = await api().wsWrite({ cwd: WS.cwd, rel, text: '' }); if (!r.ok) return toast('Create failed: ' + r.error); }
      await loadTree(); expandTo(rel); if (!isDir) openFile(rel); toast('Created ' + rel);
    } catch (e) { toast('Create failed: ' + e.message); }
  }
  function expandTo(rel) { const parts = rel.split('/'); let cur = ''; for (let i = 0; i < parts.length - 1; i++) { cur = cur ? cur + '/' + parts[i] : parts[i]; WS.openDirs.add(cur); } }
  /* Open files the agent writes/edits so code appears in the editor live, as it is produced. */
  function maybeOpenLiveFile(cand) {
    if (!cand || !/\.[a-z0-9]{1,8}$/i.test(cand)) return;
    const now = Date.now();
    if (now - (WS._liveOpenAt || 0) < 700) return;
    WS._liveOpenAt = now;
    const t = WS.tabs.find((x) => x.rel === cand);
    if (t && WS.activeRel === cand) {
      if (hasBridge()) api().wsRead({ cwd: WS.cwd, rel: cand }).then((r) => { if (r && r.ok && t.text === t.saved) { t.text = r.text || ''; t.saved = r.text || ''; syncEditor(); } }).catch(() => {});
      return;
    }
    openFile(cand, false);
  }
  async function openFile(rel, focus) {
    if (document.getElementById('codeRoot')?.classList.contains('cv-preview-mode')) toggleCanvas(false);
    expandTo(rel);
    let tab = WS.tabs.find((t) => t.rel === rel);
    if (!tab) {
      if (!hasBridge()) { const text = VFS.files[rel]; if (text == null) return toast('File not found: ' + rel); tab = { rel, text, saved: text, binary: /\0/.test(text) }; }
      else {
        const r = await api().wsRead({ cwd: WS.cwd, rel });
        if (!r || !r.ok) return toast('Could not open: ' + ((r && r.error) || 'unknown'));
        tab = { rel, text: r.text || '', saved: r.text || '', binary: !!r.binary, truncated: !!r.truncated };
      }
      WS.tabs.push(tab);
    }
    WS.activeRel = rel;
    renderTabs(); renderTree(); syncEditor();
    if (focus !== false) setTimeout(() => $('#wsCode')?.focus(), 30);
  }
  $('#wsNewFile').innerHTML = IC.file; $('#wsNewFolder').innerHTML = IC.folder; $('#wsRefresh').innerHTML = IC.refresh;
  $('#wsSearchIcon').innerHTML = IC.search;
  $('#wsNewFile').addEventListener('click', () => createNode(false));
  $('#wsNewFolder').addEventListener('click', () => createNode(true));
  $('#wsRefresh').addEventListener('click', () => loadTree(true).then(() => toast('Project refreshed')));
  $('#wsOpenFolder').addEventListener('click', async () => { const d = desk(); if (d?.pickFolderFlow) { await d.pickFolderFlow(); WS.cwd = getCwd(); loadTree(true); } else toast('Folder picker needs the Electron app'); });
  $('#wsGitBtn').addEventListener('click', async () => {
    if (!hasBridge()) return toast('Git status needs the Electron app (browser preview is virtual)');
    const g = await api().wsGit({ cwd: WS.cwd });
    if (!g || !g.isRepo) return toast('Not a git repository (or git is unavailable)');
    WS.git = new Map((g.files || []).map((f) => [f.path, f.code]));
    renderTree(); toast(g.files.length ? g.files.length + ' changed file(s)' : 'Working tree clean');
  });
  let searchTimer = null;
  $('#wsSearchIn').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    searchTimer = setTimeout(async () => {
      const treeEl = $('#wsTree'); const hitsEl = $('#wsHits');
      if (!q) { hitsEl.hidden = true; treeEl.hidden = false; return; }
      let hits = [];
      if (!hasBridge()) {
        Object.entries(VFS.files).forEach(([rel, text]) => text.split('\n').forEach((line, i) => { if (line.toLowerCase().includes(q.toLowerCase())) hits.push({ rel, line: i + 1, text: line.trim().slice(0, 220) }); }));
      } else { const r = await api().wsSearch({ cwd: WS.cwd, query: q }); hits = (r && r.hits) || []; }
      WS.searchHits = hits;
      treeEl.hidden = true; hitsEl.hidden = false;
      hitsEl.innerHTML = hits.length ? '' : '<div class="ws-empty">No matches for "' + esc(q) + '"</div>';
      hits.forEach((h) => {
        const b = document.createElement('button'); b.className = 'hit-row';
        b.innerHTML = '<span class="hp">' + esc(h.rel) + '</span> <span class="hl">:' + h.line + '</span><span class="ht">' + esc(h.text) + '</span>';
        b.addEventListener('click', async () => { await openFile(h.rel); const ta = $('#wsCode'); if (ta) { const lines = ta.value.split('\n'); let pos = 0; for (let i = 0; i < h.line - 1; i++) pos += (lines[i] || '').length + 1; ta.setSelectionRange(pos, pos + (lines[h.line - 1] || '').length); highlightCurrentLine(); ta.focus(); } });
        hitsEl.appendChild(b);
      });
    }, 280);
  });

  /* ---------- editor ---------- */
  const codeEl = () => $('#wsCode');
  function activeTab() { return WS.tabs.find((t) => t.rel === WS.activeRel) || null; }
  function renderTabs() {
    const el = $('#wsTabs'); if (!el) return;
    el.innerHTML = '';
    if (!WS.tabs.length) { el.innerHTML = '<span style="display:inline-flex;align-items:center;padding:0 10px;font-size:12px;color:var(--v2-text-faint)">No file open — pick one in the explorer</span>'; return; }
    WS.tabs.forEach((t) => {
      const name = t.rel.split('/').pop();
      const b = document.createElement('button'); b.className = 'ws-tab' + (t.rel === WS.activeRel ? ' active' : '');
      b.innerHTML = '<span class="fi">' + fileIcon(name, false) + '</span><span>' + esc(name) + '</span>' + (t.text !== t.saved ? '<span class="dirty" title="Unsaved changes"></span>' : '') + '<span class="path">' + esc(t.rel.includes('/') ? t.rel : '') + '</span><span class="tx" title="Close tab">' + (t.text !== t.saved ? IC.x : IC.x) + '</span>';
      b.addEventListener('click', (e) => { if (e.target.closest('.tx')) { closeTab(t.rel); return; } WS.activeRel = t.rel; renderTabs(); renderTree(); syncEditor(); });
      el.appendChild(b);
    });
  }
  function closeTab(rel) {
    const t = WS.tabs.find((x) => x.rel === rel);
    if (t && t.text !== t.saved) { if (!confirm('Close "' + rel + '" with unsaved changes?')) return; }
    WS.tabs = WS.tabs.filter((x) => x.rel !== rel);
    if (WS.activeRel === rel) WS.activeRel = WS.tabs[WS.tabs.length - 1]?.rel || null;
    renderTabs(); renderTree(); syncEditor();
  }
  function langOf(rel) { const e = (rel.split('.').pop() || '').toLowerCase(); return ({ js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'ts', tsx: 'ts', py: 'py', html: 'html', css: 'css', scss: 'css', json: 'json', md: 'md', rs: 'rs', go: 'go', java: 'java', c: 'c', cpp: 'c', cs: 'c', sh: 'sh', ps1: 'sh', yml: 'yml', yaml: 'yml', toml: 'toml', sql: 'sql', xml: 'html' })[e] || ''; }
  function highlight(lang, src) {
    let s = esc(src);
    // operate on escaped text with token regex (esc keeps quotes as &quot; etc handled below)
    s = s.replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;|`[^`]*?`)/g, '\u0001$1\u0002');
    s = s.replace(/\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|import|from|export|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|void|delete|yield|static|get|set)\b/g, '\u0001<em class="tok-k">$1</em>\u0002');
    s = s.replace(/\b(true|false|null|undefined|this|None|True|False)\b/g, '\u0001<em class="tok-n">$1</em>\u0002');
    s = s.replace(/\b(\d[\d_]*\.?\d*)\b/g, '\u0001<em class="tok-n">$1</em>\u0002');
    s = s.replace(/(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)/g, '\u0001<em class="tok-c">$1</em>\u0002');
    s = s.replace(/\u0001/g, '').replace(/\u0002/g, '');
    // strings
    s = s.replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, '<em class="tok-s">$1</em>');
    return s + '\n';
  }
  function syncEditor() {
    const ta = codeEl(); const t = activeTab();
    const hl = $('#wsHl'); const gut = $('#wsGutter');
    if (!t) { ta.value = ''; ta.placeholder = 'Open a file from the explorer, or create one with +'; if (hl) hl.innerHTML = ''; if (gut) gut.innerHTML = ''; renderEditorState(); return; }
    if (ta.value !== t.text) ta.value = t.text;
    ta.readOnly = !!t.binary;
    ta.placeholder = t.binary ? 'Binary file — editing disabled' : '';
    updateGutter(t); updateHighlight(); renderEditorState();
  }
  function braceErrors(text) {
    const errs = new Set(); const stack = []; const pairs = { '{': '}', '(': ')', '[': ']' };
    let inStr = null, inLine = false, inBlock = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], nx = text[i + 1];
      if (inLine) { if (ch === '\n') inLine = false; continue; }
      if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
      if (inStr) { if (ch === '\\') { i++; continue; } if (ch === inStr) inStr = null; continue; }
      if (ch === '/' && nx === '/') { inLine = true; continue; }
      if (ch === '/' && nx === '*') { inBlock = true; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
      if (pairs[ch]) { stack.push({ ch, i }); continue; }
      if (ch === '}' || ch === ')' || ch === ']') {
        const top = stack.pop();
        if (!top || pairs[top.ch] !== ch) { const line = text.slice(0, i).split('\n').length; errs.add(line); }
      }
    }
    stack.forEach((s) => errs.add(text.slice(0, s.i).split('\n').length));
    return errs;
  }
  let gutterErrs = new Set();
  function updateGutter(t) {
    const ta = codeEl(); const gut = $('#wsGutter'); if (!gut || !ta) return;
    const lines = ta.value.split('\n').length;
    gutterErrs = t && /\.js$|tsx?$/.test(t.rel || '') ? braceErrors(ta.value) : new Set();
    let html = ''; for (let i = 1; i <= lines; i++) html += '<div' + (gutterErrs.has(i) ? ' class="errline" title="Unmatched bracket"' : '') + '>' + i + '</div>';
    gut.innerHTML = html; gut.scrollTop = ta.scrollTop;
  }
  function updateHighlight() {
    const ta = codeEl(); const hl = $('#wsHl'); const t = activeTab(); if (!ta || !hl) return;
    hl.innerHTML = highlight(langOf(t ? t.rel : ''), ta.value);
    // anchor overlay to the textarea itself (it sits after the gutter in the flex row)
    hl.style.left = ta.offsetLeft + 'px'; hl.style.top = ta.offsetTop + 'px';
    hl.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
    hl.style.width = (ta.scrollWidth + 40) + 'px'; hl.style.height = (ta.scrollHeight + 40) + 'px';
    const gut = $('#wsGutter'); if (gut) gut.scrollTop = ta.scrollTop;
  }
  function highlightCurrentLine() { /* gutter emphasis handled via scroll sync; keep light */ }
  /* ---------- Code/Preview view toggle (Gemini-style) ----------
     Canvas stays hidden until there is visual output: an agent run that
     creates/edits web files (or mentions a localhost URL) opens Preview
     automatically; the toggle in the editor bar switches Code <-> Preview. */
  function canvasVisible() { const c = $('#wsCanvas'); return !!c && !c.classList.contains('gone'); }
  function viewToggleHtml() {
    const on = canvasVisible();
    return '<span class="cv-viewtoggle" role="group" aria-label="Code or preview">'
      + '<button class="ebtn cv-viewbtn' + (!on ? ' on' : '') + '" data-cvview="code" title="Show code only">&lt;/&gt; Code</button>'
      + '<button class="ebtn cv-viewbtn' + (on ? ' on' : '') + '" data-cvview="preview" title="Show live preview">Preview</button></span>';
  }
  function bindViewToggle(bar) {
    (bar || document).querySelectorAll('[data-cvview]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.cvview === 'code') toggleCanvas(false);
      else { toggleCanvas(true); if (!WS.preview.running && !WS.preview.starting) startPreview(false); }
      renderEditorState();
    }));
  }
  function openPreviewView() {
    toggleCanvas(true);
    if (!WS.preview.running && !WS.preview.starting) startPreview(false);
    renderEditorState();
  }
  function renderEditorState() {
    const bar = $('#wsEditorbar'); const st = $('#wsStatus'); const t = activeTab(); const ta = codeEl();
    if (!bar || !st) return;
    if (!t) { bar.innerHTML = '<span class="crumb">No file open</span><span class="grow"></span>' + viewToggleHtml(); bindViewToggle(bar); st.innerHTML = '<span>' + esc(projName(WS.cwd)) + '</span>'; return; }
    const val = ta ? ta.value : t.text;
    const lines = val.split('\n').length;
    const pos = (() => { try { const p = ta.selectionStart || 0; const upto = val.slice(0, p); return { ln: upto.split('\n').length, col: p - upto.lastIndexOf('\n') }; } catch { return { ln: 1, col: 1 }; } })();
    const dirty = t.text !== t.saved;
    bar.innerHTML = '<span class="crumb" title="' + esc(WS.cwd + '/' + t.rel) + '">' + esc(t.rel) + (dirty ? ' •' : '') + '</span><span class="grow"></span>' + viewToggleHtml() +
      '<button class="ebtn" data-eb="save" title="Save (Ctrl+S)">' + IC.save + 'Save</button>' +
      '<button class="ebtn" data-eb="revert" title="Revert to saved version">' + IC.undo + 'Revert</button>' +
      '<button class="ebtn" data-eb="find" title="Find & replace (Ctrl+H)">' + IC.find + 'Find</button>' +
      '<button class="ebtn" data-eb="wrap" title="Toggle word wrap">' + IC.type + 'Wrap</button>' +
      '<button class="ebtn" data-eb="format" title="Format (basic: trim trailing whitespace, normalize indent of blank lines)">' + IC.wrench + 'Format</button>';
    bar.querySelector('[data-eb="save"]').addEventListener('click', saveActive);
    bar.querySelector('[data-eb="revert"]').addEventListener('click', () => { if (!confirm('Revert "' + t.rel + '" to the saved version?')) return; t.text = t.saved; syncEditor(); renderTabs(); toast('Reverted ' + t.rel); });
    bar.querySelector('[data-eb="find"]').addEventListener('click', toggleFind);
    bar.querySelector('[data-eb="wrap"]').addEventListener('click', (e) => { P.wordWrap = !P.wordWrap; saveP(); applyWrap(); e.currentTarget.classList.toggle('on', P.wordWrap); });
    bar.querySelector('[data-eb="format"]').addEventListener('click', formatActive);
    bindViewToggle(bar);
    const errTxt = gutterErrs.size ? '<span class="st-err">' + gutterErrs.size + ' bracket error(s)</span>' : '<span>ok</span>';
    st.innerHTML = '<span>Ln ' + pos.ln + ', Col ' + pos.col + '</span><span>' + lines + ' lines</span><span>' + esc(langOf(t.rel) || 'plain') + '</span>' + (dirty ? '<span style="color:var(--v2-warning)">unsaved</span>' : '<span>saved</span>') + '<span class="grow"></span>' + errTxt + '<span>' + esc(t.rel) + '</span>';
  }
  function applyWrap() { const ta = codeEl(); if (ta) ta.style.whiteSpace = P.wordWrap ? 'pre-wrap' : 'pre'; updateHighlight(); }
  async function saveActive() {
    const t = activeTab(); if (!t) return;
    if (!hasBridge()) { VFS.files[t.rel] = t.text; t.saved = t.text; WS.tree = vfsTree(); renderTree(); renderTabs(); renderEditorState(); toast('Saved ' + t.rel + ' (virtual)'); return; }
    const beforeSave = t.saved;
    const r = await api().wsWrite({ cwd: WS.cwd, rel: t.rel, text: t.text });
    if (r && r.ok) { t.saved = t.text; WS.agent.undoStack.push({ rel: t.rel, before: (r.backup != null ? r.backup : beforeSave), after: t.text }); WS.agent.redoStack = []; renderTabs(); renderEditorState(); toast('Saved ' + t.rel); }
    else toast('Save failed: ' + ((r && r.error) || 'unknown'));
  }
  function formatActive() {
    const t = activeTab(); if (!t) return;
    const ta = codeEl();
    let out;
    if (/\.json$/i.test(t.rel)) {
      try { out = JSON.stringify(JSON.parse(ta.value), null, 2); }
      catch { out = ta.value.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n'); }
    } else {
      const kept = []; let blanks = 0;
      ta.value.split('\n').forEach((l) => {
        const c = l.replace(/[ \t]+$/, '');
        if (c === '') { blanks++; if (blanks <= 2) kept.push(c); }
        else { blanks = 0; kept.push(c); }
      });
      out = kept.join('\n');
    }
    if (out !== ta.value) { ta.value = out; t.text = out; updateGutter(t); updateHighlight(); renderTabs(); renderEditorState(); toast('Formatted ' + t.rel); }
    else toast('Already formatted');
  }
  function toggleFind(force) {
    const f = $('#wsFind'); const open = force != null ? force : !f.classList.contains('open');
    f.classList.toggle('open', open);
    if (open && !f.children.length) {
      f.innerHTML = '<input id="findIn" placeholder="Find" aria-label="Find"><input id="replIn" placeholder="Replace with" aria-label="Replace with">' +
        '<button class="ebtn" id="findNext">' + IC.find + 'Next</button><button class="ebtn" id="findAll">' + IC.replace + 'Replace all</button><button class="ebtn" id="findClose">Close</button><span id="findCount" style="font-size:12px;color:var(--v2-text-faint)"></span>';
      const doFind = (fromStart) => {
        const ta = codeEl(); const q = $('#findIn').value; const cnt = $('#findCount');
        if (!q) { cnt.textContent = ''; return; }
        const idx = ta.value.indexOf(q, fromStart ? 0 : (ta.selectionEnd || 0));
        const found = idx >= 0 ? idx : ta.value.indexOf(q);
        if (found < 0) { cnt.textContent = '0 matches'; return; }
        ta.focus(); ta.setSelectionRange(found, found + q.length);
        const total = ta.value.split(q).length - 1; cnt.textContent = total + ' match(es)';
      };
      $('#findIn').addEventListener('input', () => doFind(true));
      $('#findNext').addEventListener('click', () => doFind(false));
      $('#findAll').addEventListener('click', () => {
        const ta = codeEl(); const q = $('#findIn').value; const r = $('#replIn').value;
        if (!q) return;
        const n = ta.value.split(q).length - 1;
        ta.value = ta.value.split(q).join(r);
        const t = activeTab(); if (t) t.text = ta.value;
        updateGutter(t); updateHighlight(); renderTabs(); renderEditorState();
        $('#findCount').textContent = n + ' replaced'; toast('Replaced ' + n + ' occurrence(s) — Ctrl+S to save');
      });
      $('#findClose').addEventListener('click', () => toggleFind(false));
    }
    if (open) setTimeout(() => $('#findIn')?.focus(), 30);
  }
  codeEl()?.addEventListener('input', () => { const t = activeTab(); if (t) { t.text = codeEl().value; } updateGutter(t); updateHighlight(); renderTabs(); renderEditorState(); });
  codeEl()?.addEventListener('scroll', updateHighlight);
  codeEl()?.addEventListener('click', renderEditorState);
  codeEl()?.addEventListener('keyup', renderEditorState);
  codeEl()?.addEventListener('keydown', (e) => {
    const ta = e.currentTarget;
    if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveActive(); return; }
    if (e.key === 'h' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); toggleFind(); return; }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (ta.readOnly) return;
      const ts = [2, 4, 8].includes(P.tabSize) ? P.tabSize : 2;
      const s = ta.selectionStart, en = ta.selectionEnd;
      if (e.shiftKey) {
        const lineStart = ta.value.lastIndexOf('\n', s - 1) + 1;
        let n = 0; while (n < ts && ta.value[lineStart + n] === ' ') n++;
        n = Math.min(n, Math.max(0, s - lineStart));
        if (n > 0) {
          ta.setRangeText('', lineStart, lineStart + n, 'end');
          ta.setSelectionRange(Math.max(lineStart, s - n), Math.max(lineStart, s - n));
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } else {
        const ins = ' '.repeat(ts);
        ta.setRangeText(ins, s, en, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (e.key === 'Enter') {
      // auto-indent to current line indent
      const s = ta.selectionStart;
      const upto = ta.value.slice(0, s);
      const lineStart = upto.lastIndexOf('\n') + 1;
      const curLine = upto.slice(lineStart);
      const m = curLine.match(/^(\s*)/);
      const indent = m ? m[1] : '';
      const prev = curLine.trim();
      const extra = /[{(\[]$/.test(prev) ? '  ' : '';
      if (indent || extra) {
        setTimeout(() => {
          const add = indent + extra;
          if (!add.trim() && !extra) return;
          ta.value = ta.value.slice(0, s) + add + ta.value.slice(s);
          ta.setSelectionRange(s + add.length, s + add.length);
          const t = activeTab(); if (t) t.text = ta.value;
          updateGutter(t); updateHighlight();
        }, 0);
      }
    }
  });

  /* ---------- terminal ---------- */
  function newTerm() {
    WS.termSeq++;
    const t = { id: 'term-' + WS.termSeq, label: 'shell ' + WS.termSeq, out: '', running: false, history: [], histIdx: -1 };
    WS.terms.push(t); WS.activeTerm = WS.terms.length - 1;
    renderTerms(); return t;
  }
  function curTerm() { return WS.terms[WS.activeTerm] || WS.terms[0]; }
  function renderTerms() {
    const tabs = $('#termTabs'); if (!tabs) return;
    tabs.innerHTML = '';
    WS.terms.forEach((t, i) => {
      const b = document.createElement('button'); b.className = 'term-tab' + (i === WS.activeTerm ? ' active' : '');
      b.innerHTML = '<span class="term-run-dot' + (t.running ? ' busy' : '') + '"></span>' + esc(t.label);
      b.addEventListener('click', () => { WS.activeTerm = i; renderTerms(); paintTerm(); });
      tabs.appendChild(b);
    });
    paintTerm();
  }
  function paintTerm() {
    const out = $('#termOut'); const t = curTerm(); if (!out) return;
    out.textContent = t ? t.out : '';
    out.scrollTop = out.scrollHeight;
    const stop = $('#wsTermStop'); if (stop) stop.innerHTML = IC.stop + '<span>Stop</span>';
  }
  function termAppend(termId, text) {
    const t = WS.terms.find((x) => x.id === termId); if (!t) return;
    t.out = (t.out + text).slice(-120000);
    if (t === curTerm()) paintTerm();
    renderTerms();
  }
  async function runTerm(cmd) {
    const t = curTerm(); if (!t || t.running) return;
    t.history.push(cmd); t.histIdx = t.history.length;
    if (!hasBridge()) {
      t.running = true; renderTerms();
      t.out += '$ ' + cmd + '\r\n';
      setTimeout(() => {
        if (/^echo\s/.test(cmd)) t.out += cmd.slice(5).trim() + '\r\n';
        else if (cmd.trim() === 'dir' || cmd.trim() === 'ls') t.out += Object.keys(VFS.files).join('\r\n') + '\r\n';
        else if (cmd.trim() === 'clear' || cmd.trim() === 'cls') t.out = '';
        else t.out += '(browser preview: commands do not execute — open the Electron app for a real terminal)\r\n';
        t.running = false; paintTerm(); renderTerms();
      }, 120);
      paintTerm(); return;
    }
    t.running = true; renderTerms();
    try { const r = await api().wsTermRun({ termId: t.id, cwd: WS.cwd, command: cmd }); if (r && !r.ok) t.out += 'Error: ' + r.error + '\r\n'; }
    catch (e) { t.out += 'Error: ' + e.message + '\r\n'; }
    paintTerm();
  }
  $('#termIn')?.addEventListener('keydown', (e) => {
    const t = curTerm();
    if (e.key === 'Enter') { const v = e.currentTarget.value.trim(); e.currentTarget.value = ''; if (v) runTerm(v); }
    if (e.key === 'ArrowUp' && t && t.history.length) { e.preventDefault(); t.histIdx = Math.max(0, t.histIdx - 1); e.currentTarget.value = t.history[t.histIdx] || ''; }
    if (e.key === 'ArrowDown' && t) { e.preventDefault(); t.histIdx = Math.min(t.history.length, t.histIdx + 1); e.currentTarget.value = t.history[t.histIdx] || ''; }
    if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); if (t) { t.out = ''; paintTerm(); } }
  });
  $('#wsTermNew').innerHTML = IC.plus + '<span>New</span>';
  $('#wsTermClear').innerHTML = IC.eraser + '<span>Clear</span>';
  $('#wsTermStop').innerHTML = IC.stop + '<span>Stop</span>';
  $('#wsDockHide').innerHTML = IC.x;
  $('#wsTermNew').addEventListener('click', () => { newTerm(); toast('New terminal session'); });
  $('#wsTermClear').addEventListener('click', () => { const t = curTerm(); if (t) { t.out = ''; paintTerm(); } });
  $('#wsTermStop').addEventListener('click', () => {
    const t = curTerm(); if (!t) return;
    if (hasBridge()) api().wsTermStop(t.id);
    t.running = false; t.out += '\r\n[stopped]\r\n'; paintTerm(); renderTerms(); toast('Stopped ' + t.label);
  });
  if (hasBridge() && api().onTermEvent) {
    api().onTermEvent((ev) => {
      if (ev.type === 'data') termAppend(ev.termId, ev.text || '');
      if (ev.type === 'exit') { const t = WS.terms.find((x) => x.id === ev.termId); if (t) { t.running = false; t.out += '\r\n[exit ' + ev.code + ']\r\n'; renderTerms(); paintTerm(); } }
    });
  }
  function setDock(tab) {
    P.dockTab = tab; P.dockOpen = true; saveP();
    const dock = $('#wsDock'); if (dock) dock.classList.remove('hidden');
    const isGit = tab === 'git';
    const tb = $('#termBody'); if (tb) tb.classList.toggle('hidden', isGit);
    const gp = $('#wsGitPanel'); if (gp) gp.classList.toggle('hidden', !isGit);
    const dt = $('#dockTermTab'); if (dt) dt.classList.toggle('active', !isGit);
    const dg = $('#dockGitTab'); if (dg) dg.classList.toggle('active', isGit);
    if (isGit) refreshGitPanel();
  }
  $('#dockTermTab').innerHTML = IC.terminal + '<span>Terminal</span>';
  $('#dockPrevTab').innerHTML = IC.eye + '<span>Canvas</span>';
  $('#dockTermTab').addEventListener('click', () => setDock('terminal'));
  $('#dockPrevTab').addEventListener('click', () => setDock('terminal'));
  $('#wsDockHide').addEventListener('click', () => { P.dockOpen = false; saveP(); $('#wsDock').classList.add('hidden'); });
  /* ---------- git panel ---------- */
  function ensureGitPanel() {
    const dock = $('#wsDock'); if (!dock || $('#wsGitPanel')) return;
    const tab = document.createElement('button'); tab.className = 'ws-docktab'; tab.id = 'dockGitTab'; tab.innerHTML = IC.refresh + '<span>Git</span>';
    const prevTab = $('#dockPrevTab'); if (prevTab && prevTab.nextSibling) dock.querySelector('.ws-dockbar')?.insertBefore(tab, prevTab.nextSibling); else dock.querySelector('.ws-dockbar')?.appendChild(tab);
    tab.addEventListener('click', () => setDock('git'));
    const panel = document.createElement('div'); panel.className = 'git-panel ws-dockbody hidden'; panel.id = 'wsGitPanel';
    /* The dock sits in the editor column, which the Code/agent layout hides;
       mount the panel in the agent column instead so it is actually visible. */
    const rhs = $('#wsRight'); const ain = rhs ? rhs.querySelector('.agent-input') : null;
    if (rhs && ain) rhs.insertBefore(panel, ain); else dock.appendChild(panel);
  }
  async function gitAction(payload) {
    const a = api(); if (!a || typeof a.wsGitAction !== 'function') return { ok: false, error: 'Git bridge unavailable' };
    return a.wsGitAction(payload);
  }
  async function refreshGitPanel() {
    ensureGitPanel();
    const panel = $('#wsGitPanel'); if (!panel) return;
    const cwd = WS.cwd || getCwd();
    if (!api() || typeof api().wsGitAction !== 'function') { panel.innerHTML = '<div class="ws-empty">Git panel unavailable — bridge missing (wsGitAction).</div>'; return; }
    if (WS._gitBusy) return; WS._gitBusy = true;
    try {
      const [st, br, lg] = [await gitAction({ cwd, action: 'status' }), await gitAction({ cwd, action: 'branch' }), await gitAction({ cwd, action: 'log' })];
      const fail = [st, br, lg].find((r) => r && !r.ok && (r.stderr || r.error));
      const branch = String((br && br.stdout) || '').trim().split('\n').map((l) => l.replace(/^\*\s*/, '').trim()).filter(Boolean)[0] || '—';
      const files = String((st && st.stdout) || '').split('\n').filter(Boolean).map((line) => { const x = line[0] || ' ', y = line[1] || ' '; let p = line.slice(3).trim(); if (p.includes(' -> ')) p = p.split(' -> ').pop(); return { x, y, path: p, staged: x !== ' ' && x !== '?' }; });
      const logLines = String((lg && lg.stdout) || '').split('\n').filter(Boolean).slice(0, 30);
      if (fail && !files.length && !logLines.length) { panel.innerHTML = '<div class="ws-empty">' + esc(fail.stderr || fail.error || 'Git failed') + '</div><pre class="git-diff-view">' + esc([st, br, lg].map((r) => (r && (r.stderr || r.error)) || '').filter(Boolean).join('\n')) + '</pre>'; WS.git = new Map(); renderTree(); return; }
      WS.git = new Map(files.map((f) => [f.path, f.x + f.y]));
      panel.innerHTML =
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px 0"><b>Branch:</b><span>' + esc(branch) + '</span><span style="flex:1"></span>' +
        '<button class="ebtn git-action-btn" data-git="refresh" type="button">Refresh</button><button class="ebtn git-action-btn" data-git="add-all" type="button">Stage all</button></div>' +
        '<div>' + (files.length ? files.map((f) => '<div class="git-file-row" data-path="' + esc(f.path) + '"><span>' + esc((f.x === ' ' ? '·' : f.x) + (f.y === ' ' ? '' : f.y)) + '</span><span class="fn">' + esc(f.path) + '</span>' +
          '<button class="ebtn git-action-btn" data-git="' + (f.staged ? 'unstage-file' : 'stage-file') + '" type="button">' + (f.staged ? 'Unstage' : 'Stage') + '</button>' +
          '<button class="ebtn git-action-btn" data-git="discard-file" type="button">Discard</button>' +
          '<button class="ebtn git-action-btn" data-git="diff" type="button" data-staged="' + (f.staged ? '1' : '') + '">View diff</button></div>').join('') : '<div class="ws-empty">Working tree clean</div>') + '</div>' +
        '<div style="display:flex;gap:6px;align-items:center;padding:6px 0"><input class="git-commit-input" type="text" placeholder="Commit message" aria-label="Commit message"><button class="ebtn git-action-btn" data-git="commit" type="button">Commit</button></div>' +
        '<div>' + logLines.map((l) => '<div class="git-log-row">' + esc(l) + '</div>').join('') + '</div>' +
        '<pre class="git-diff-view" hidden></pre>';
      panel.querySelector('[data-git="refresh"]')?.addEventListener('click', () => refreshGitPanel());
      panel.querySelector('[data-git="add-all"]')?.addEventListener('click', async () => { const r = await gitAction({ cwd, action: 'add-all' }); if (r && !r.ok) toast('Stage all failed: ' + ((r.stderr || r.error) || 'unknown')); await loadTree(); refreshGitPanel(); });
      panel.querySelector('[data-git="commit"]')?.addEventListener('click', async (e) => {
        const inp = panel.querySelector('.git-commit-input'); const msg = inp ? inp.value.trim() : '';
        if (!msg) return toast('Enter a commit message first');
        const r = await gitAction({ cwd, action: 'commit', message: msg });
        if (r && !r.ok) return toast('Commit failed: ' + ((r.stderr || r.error) || 'unknown'));
        toast('Committed'); await loadTree(); refreshGitPanel();
      });
      panel.querySelectorAll('.git-file-row').forEach((row) => {
        const path = row.dataset.path;
        row.querySelectorAll('.git-action-btn').forEach((b) => b.addEventListener('click', async () => {
          const act = b.dataset.git; if (act === 'refresh' || act === 'commit' || act === 'add-all') return;
          if (act === 'discard-file' && !confirm('Discard changes to "' + path + '"? This cannot be undone.')) return;
          if (b.disabled) return; b.disabled = true;
          try {
            if (act === 'diff') {
              const r = await gitAction({ cwd, action: b.dataset.staged ? 'diff-cached' : 'diff-file', file: path });
              const pre = panel.querySelector('.git-diff-view'); if (pre) { pre.hidden = false; pre.textContent = String((r && (r.stdout || r.stderr || r.error)) || '(no diff)').slice(0, 20000); }
              b.disabled = false; return;
            }
            const r = await gitAction({ cwd, action: act, file: path });
            if (r && !r.ok) toast('Git ' + act + ' failed: ' + ((r.stderr || r.error) || 'unknown'));
          } catch (err) { toast('Git failed: ' + err.message); }
          b.disabled = false; await loadTree(); refreshGitPanel();
        }));
      });
      renderTree();
    } catch (e) { panel.innerHTML = '<div class="ws-empty">Git failed: ' + esc(e.message) + '</div>'; }
    finally { WS._gitBusy = false; }
  }
  ensureGitPanel();

  /* ---------- preview (Canvas) ---------- */
  function setCanvasState(kind, label) {
    const el = $('#canvasState'); if (!el) return;
    el.className = 'canvas-state ' + kind;
    el.innerHTML = '<span class="cdot"></span>' + esc(label);
  }
  function toggleCanvas(forceShow) {
    const c = $('#wsCanvas'); const r = $('#wsResizeC'); if (!c) return;
    const show = forceShow != null ? forceShow : c.classList.contains('gone');
    c.classList.toggle('gone', !show); if (r) r.style.display = show ? '' : 'none';
    P.canvasOpen = show; saveP();
    const _cr = document.getElementById('codeRoot'); if (_cr) _cr.classList.toggle('cv-preview-mode', show);
    if (!show) { try { syncEditor(); } catch {} } /* resync highlight overlay after editor was hidden in Preview */
    const _pv = document.getElementById('cvViewPreview2'), _cd = document.getElementById('cvViewCode2');
    if (_pv) _pv.classList.toggle('on', show); if (_cd) _cd.classList.toggle('on', !show);
    if (show) { renderPreviewBar(); if (!WS.preview.running && !WS.preview.starting) maybeAutoPreview(); }
    try { renderEditorState(); } catch {}
  }
  function applyDevice(dev) {
    WS.preview.device = dev; P.device = dev;
    const stage = $('#canvasStage'); if (stage) { stage.classList.remove('dev-desktop', 'dev-tablet', 'dev-mobile'); stage.classList.add('dev-' + dev); }
    $$('#canvasFoot [data-dev]').forEach((b) => b.classList.toggle('dev-on', b.dataset.dev === dev));
    saveP();
  }
  function renderCanvasFoot() {
    const foot = $('#canvasFoot'); if (!foot) return;
    const dev = WS.preview.device || 'desktop';
    foot.innerHTML = '<span>Device:</span>' +
      '<button class="ebtn' + (dev === 'desktop' ? ' dev-on' : '') + '" data-dev="desktop">Desktop</button>' +
      '<button class="ebtn' + (dev === 'tablet' ? ' dev-on' : '') + '" data-dev="tablet">Tablet 768</button>' +
      '<button class="ebtn' + (dev === 'mobile' ? ' dev-on' : '') + '" data-dev="mobile">Mobile 390</button>' +
      '<span class="grow"></span><span id="canvasFootState">' + esc(WS.preview.url || 'no server yet') + '</span>';
    foot.querySelectorAll('[data-dev]').forEach((b) => b.addEventListener('click', () => applyDevice(b.dataset.dev)));
  }
  async function maybeAutoPreview() {
    if (WS.preview.running || WS.preview.starting) return;
    const cwd = WS.cwd; if (!cwd) return;
    let runnable = false;
    if (!hasBridge()) runnable = !!VFS.files['index.html'];
    else { try { const r = await api().wsRead({ cwd, rel: 'package.json' }); if (r && r.ok) { try { const pkg = JSON.parse(r.text || '{}'); runnable = !!(pkg.scripts && (pkg.scripts.dev || pkg.scripts.start || pkg.scripts.preview)); } catch {} } if (!runnable) { const h = await api().wsRead({ cwd, rel: 'index.html' }); runnable = !!(h && h.ok); } } catch {} }
    if (runnable) startPreview(false);
  }
  function renderPreviewBar() {
    const bar = $('#prevBar'); const empty = $('#prevEmpty'); const frame = $('#prevFrame');
    if (!bar) return;
    bar.innerHTML = '<button class="ebtn" id="pvStart" title="Run the project in the canvas (dev server from package.json, or static server for plain HTML projects)">' + IC.play + 'Run</button>' +
      '<button class="ebtn" id="pvRestart" title="Restart the preview server">' + IC.refresh + 'Restart</button>' +
      '<input class="preview-url" id="pvUrl" value="' + esc(WS.preview.url || 'Not running — press Run') + '" readonly aria-label="Preview URL">' +
      '<button class="ebtn" id="pvOpen" title="Open in browser">' + IC.external + 'Open</button>' +
      '<button class="ebtn" id="pvStop" title="Stop preview server">' + IC.stop + 'Stop</button>';
    $('#pvStart').addEventListener('click', () => startPreview(false));
    $('#pvRestart').addEventListener('click', () => startPreview(true));
    $('#pvOpen').addEventListener('click', () => { if (WS.preview.url) { if (hasBridge()) api().openExternal(WS.preview.url); else window.open(WS.preview.url, '_blank'); } else toast('Start the preview first'); });
    $('#pvStop').addEventListener('click', stopPreview);
    if (empty) empty.innerHTML = IC.eye + '<div><b style="color:var(--v2-text-primary)">Canvas is empty</b><br>Press <b>Run</b> to build and show the live result here.<br>Vite/React projects run their <code>dev</code> script; plain HTML projects are served statically on 127.0.0.1.</div><button class="ebtn" id="pvStart2">' + IC.play + 'Run in canvas</button>';
    $('#pvStart2')?.addEventListener('click', () => startPreview(false));
  }
  async function startPreview(restart) {
    const c = $('#wsCanvas'); if (c && c.classList.contains('gone')) toggleCanvas(true);
    WS.preview.starting = true; setCanvasState('busy', 'starting…');
    const empty = $('#prevEmpty'); const frame = $('#prevFrame');
    if (empty) { empty.hidden = false; empty.innerHTML = IC.refresh + '<div>Starting preview in <b>' + esc(projName(WS.cwd)) + '</b>…</div>'; }
    if (!hasBridge()) {
      // virtual static preview via blob URL of index.html
      const html = VFS.files['index.html'];
      if (!html) { if (empty) empty.innerHTML = '<div>No index.html in the virtual project. Create one, then Restart.</div>'; return; }
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      WS.preview = { url, running: true, starting: false, device: WS.preview.device || P.device || 'desktop' };
      setCanvasState('run', 'running'); renderCanvasFoot();
      if (frame) { frame.src = url; frame.hidden = false; }
      if (empty) empty.hidden = true;
      renderPreviewBar(); toast('Virtual preview running (browser mode)');
      return;
    }
    try {
      if (restart) await api().wsPreviewStop();
      const r = await api().wsPreviewStart({ cwd: WS.cwd, mode: 'auto' });
      if (r && r.ok && r.url) {
        WS.preview = { url: r.url, running: true, starting: false, device: WS.preview.device || P.device || 'desktop', note: r.note || '' };
        setCanvasState('run', 'running'); renderCanvasFoot();
        if (frame) { frame.src = r.url; frame.hidden = false; }
        if (empty) empty.hidden = true;
        renderPreviewBar();
        toast(r.note ? r.note : 'Preview running at ' + r.url);
        if (r.out) { const t = curTerm(); if (t) { t.out += '\r\n[preview] ' + String(r.out).slice(-800) + '\r\n'; paintTerm(); } }
      } else {
        WS.preview.starting = false; setCanvasState('err', 'failed');
        if (empty) empty.innerHTML = IC.x + '<div><b style="color:var(--v2-danger)">Canvas failed to start</b><br>' + esc((r && (r.error || r.out)) || 'Unknown error') + '<br><br>Dev-server output is in the Terminal below. Fix the error, then press Restart.</div>';
        toast('Canvas failed — see Canvas panel');
      }
    } catch (e) { WS.preview.starting = false; setCanvasState('err', 'failed'); if (empty) empty.innerHTML = '<div>Canvas error: ' + esc(e.message) + '</div>'; }
  }
  async function stopPreview() {
    const frame = $('#prevFrame'); const empty = $('#prevEmpty');
    if (hasBridge()) { try { await api().wsPreviewStop(); } catch {} }
    WS.preview = { url: '', running: false, starting: false, device: WS.preview.device };
    setCanvasState('', 'not running'); renderCanvasFoot();
    if (frame) { frame.hidden = true; frame.removeAttribute('src'); }
    if (empty) { empty.hidden = false; }
    renderPreviewBar(); toast('Preview stopped');
  }

  /* ---------- agent panel ---------- */
  const feed = () => $('#agentFeed');
  /* ---------- code feed persistence (survives restart, per project folder) ---------- */
  const FEED_KEY = 'jcode-code-feed-v1';
  const CSESS_KEY = 'jcode-code-sessions-v1';
  let codeSessions = [];
  let activeCodeSessionId = null;
  try { const _csd = JSON.parse(localStorage.getItem(CSESS_KEY) || '{}'); codeSessions = Array.isArray(_csd.sessions) ? _csd.sessions : []; activeCodeSessionId = _csd.activeId || null; } catch {}
  function saveCodeSessions() {
    try {
      codeSessions = codeSessions.slice(0, 20);
      localStorage.setItem(CSESS_KEY, JSON.stringify({ sessions: codeSessions, activeId: activeCodeSessionId }));
    } catch {}
  }
  function activeCodeSession() { return codeSessions.find((s) => s.id === activeCodeSessionId) || null; }
  function ensureCodeSession(titleText) {
    let s = activeCodeSession();
    if (!s) {
      s = { id: uid(), title: String(titleText || 'New session').slice(0, 56), cwd: WS.cwd || getCwd() || '', ts: Date.now(), jcodeSessionId: null, feed: '' };
      codeSessions.unshift(s);
      activeCodeSessionId = s.id;
    }
    saveCodeSessions();
    return s;
  }
  function renderCodeSessions() {
    const panel = $('#codeSessionPanel'); if (!panel) return;
    if (!codeSessions.length) { panel.innerHTML = '<div class="csess-empty">No Code sessions yet.<br>Run a task and it will appear here.</div>'; return; }
    panel.innerHTML = '';
    codeSessions.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'csess-item' + (s.id === activeCodeSessionId ? ' active' : '');
      const when = new Date(s.ts || Date.now());
      row.innerHTML = '<span class="csess-t">' + esc(s.title || 'New session') + '</span><span class="csess-meta">' + esc((s.cwd || '').split(/[\\/]/).filter(Boolean).pop() || 'home') + ' \u00b7 ' + when.toLocaleDateString() + ' ' + when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</span>';
      const del = document.createElement('button'); del.className = 'csess-del'; del.title = 'Delete session'; del.textContent = '×';
      del.addEventListener('click', (e) => { e.stopPropagation(); codeSessions = codeSessions.filter((x) => x.id !== s.id); if (activeCodeSessionId === s.id) { activeCodeSessionId = null; WS.agent.sessionId = null; } saveCodeSessions(); renderCodeSessions(); });
      row.addEventListener('click', () => switchCodeSession(s.id));
      row.appendChild(del);
      panel.appendChild(row);
    });
  }
  function switchCodeSession(id) {
    if (WS.agent.busy) return toast('Agent is working — wait for it to finish');
    saveCodeFeed();
    const s = codeSessions.find((x) => x.id === id);
    if (!s) return;
    activeCodeSessionId = id;
    WS.agent.sessionId = s.jcodeSessionId || null;
    WS.agent.accText = ''; WS.agent.accThink = ''; WS.agent.accTools = '';
    const f = feed();
    if (f) { f.innerHTML = ''; if (s.feed) f.innerHTML = s.feed; else renderAgentEmpty(); f.scrollTop = f.scrollHeight; }
    WS._codeStarted = !!s.feed;
    document.getElementById('codeRoot')?.classList.toggle('code-landing', !s.feed);
    saveCodeSessions(); renderCodeSessions();
    toast('Code session: ' + (s.title || 'New session'));
  }
  function newCodeSession() {
    if (WS.agent.busy) return toast('Agent is working — wait for it to finish');
    saveCodeFeed();
    WS._codeStarted = false; document.getElementById('codeRoot')?.classList.add('code-landing');
    activeCodeSessionId = null;
    WS.agent.sessionId = null;
    WS.agent.accText = ''; WS.agent.accThink = ''; WS.agent.accTools = ''; WS.agent.ctx = 0;
    const bar = $('#ctxMeter i'); if (bar) bar.style.width = '0%';
    const f = feed(); if (f) f.innerHTML = '';
    renderAgentEmpty();
    saveCodeSessions(); renderCodeSessions();
    toast('New Code session');
    try { $('#agentTa')?.focus(); } catch {}
  }
  /* Display formatter: break wall-of-text paragraphs into short readable lines (display only). */
  function formatAgentText(s) {
    return String(s || '').split('\n').map((para) => {
      const t = para.trim();
      if (t.length <= 240 || /^[-\u2022*>]/.test(t) || /^```/.test(t) || !/[.!?]\s/.test(t)) return para;
      const sentences = t.match(/[^.!?]+[.!?]+["')\]]*\s*|\S[^.!?]*$/g) || [t];
      const lines = []; let cur = '';
      sentences.forEach((sent) => {
        const piece = sent.trim();
        if (!piece) return;
        if (!cur) cur = piece;
        else if ((cur + ' ' + piece).length <= 150) cur += ' ' + piece;
        else { lines.push(cur); cur = piece; }
      });
      if (cur) lines.push(cur);
      return lines.join('\n');
    }).join('\n');
  }

  function saveCodeFeed() {
    try {
      const f = feed(); if (!f) return;
      if (!f.querySelector('.agent-msg,.diff-card,.act-card')) return;
      let html = f.innerHTML;
      if (html.length > 300000) html = html.slice(html.length - 300000);
      const data = JSON.parse(localStorage.getItem(FEED_KEY) || '{}');
      data[WS.cwd || getCwd() || ''] = html;
      if (getCwd() && getCwd() !== (WS.cwd || '')) data[getCwd()] = html;
      localStorage.setItem(FEED_KEY, JSON.stringify(data));
      const _as = activeCodeSession();
      if (_as) { _as.feed = html.length > 200000 ? html.slice(html.length - 200000) : html; _as.ts = Date.now(); if (WS.agent.sessionId) _as.jcodeSessionId = WS.agent.sessionId; saveCodeSessions(); }
    } catch {}
  }
  function restoreCodeFeed() {
    try {
      const f = feed(); if (!f) return;
      if (f.querySelector('.agent-msg,.diff-card,.act-card')) return;
      if (!WS._codeStarted) return; /* fresh launch lands on welcome; reopen sessions from History */
      const data = JSON.parse(localStorage.getItem(FEED_KEY) || '{}');
      const _as0 = activeCodeSession();
      let html = (_as0 && _as0.feed) || data[WS.cwd || getCwd() || ''] || data[getCwd() || ''] || '';
      if (!html) { const ks = Object.keys(data).filter((k) => data[k]); if (ks.length === 1) html = data[ks[0]]; }
      if (html) { f.innerHTML = html; f.scrollTop = f.scrollHeight; }
    } catch {}
  }
  function agentEmptyHtml() {
    return '<div class="agent-empty">' + IC.sparkles + '<b>Describe the task</b>Ask the agent to inspect, explain, edit, debug or refactor this project in the folder above. It plans, runs tools, edits files and verifies, showing every step here.</div>';
  }
  function renderAgentEmpty() { const f = feed(); if (f && !f.querySelector('.act-card,.diff-card,.agent-msg')) f.innerHTML = agentEmptyHtml(); }
  function addActCard(title, bodyText, status) {
    const f = feed(); if (!f) return null;
    f.querySelector('.agent-empty')?.remove();
    const card = document.createElement('div'); card.className = 'act-card open';
    card.dataset.v3act = String(++WS.agent.feedSeq);
    card.innerHTML = '<button class="act-head"><span class="act-dot ' + (status || 'run') + '"></span><span>' + esc(title) + '</span><span class="st">' + (status === 'run' ? 'running' : status || '') + '</span><span class="chev">' + svg('<path d="m6 9 6 6 6-6"/>') + '</span></button><div class="act-body">' + esc(bodyText || '') + '</div>';
    card.querySelector('.act-head').addEventListener('click', () => card.classList.toggle('open'));
    f.appendChild(card); f.scrollTop = f.scrollHeight;
    return card;
  }
  function setAct(card, dotClass, stText, bodyText) {
    if (!card) return;
    const d = card.querySelector('.act-dot'); if (d) d.className = 'act-dot ' + dotClass;
    const s = card.querySelector('.st'); if (s) s.textContent = stText;
    if (bodyText != null) { const b = card.querySelector('.act-body'); if (b) b.textContent = formatAgentText(bodyText); }
  }
  function addAgentText(kind, text) {
    const f = feed(); if (!f) return;
    const div = document.createElement('div');
    div.className = kind === 'user' ? 'agent-msg cc-user' : 'agent-msg';
    div.style.cssText = kind === 'user' ? 'align-self:flex-end;background:var(--v2-fill-user);border-radius:14px 14px 4px 14px;padding:9px 13px;font-size:13.5px;line-height:1.55;color:var(--v2-text-primary);max-width:92%;white-space:pre-wrap' : 'font-size:13.5px;line-height:1.65;color:var(--v2-text-secondary);white-space:pre-wrap';
    div.textContent = kind === 'user' ? text : formatAgentText(text);
    f.appendChild(div); f.scrollTop = f.scrollHeight;
    return div;
  }
  function diffLines(a, b) {
    const A = String(a || '').split('\n'); const B = String(b || '').split('\n');
    const out = [];
    // simple LCS (files edited by agent run are usually small; cap work)
    const n = A.length, m = B.length;
    if (n * m > 400000) { A.forEach((l) => out.push({ t: 'del', text: l })); B.forEach((l) => out.push({ t: 'add', text: l })); return out; }
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (A[i] === B[j]) { out.push({ t: 'ctx', text: A[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: 'del', text: A[i] }); i++; } else { out.push({ t: 'add', text: B[j] }); j++; } }
    while (i < n) out.push({ t: 'del', text: A[i++] });
    while (j < m) out.push({ t: 'add', text: B[j++] });
    return out;
  }
  async function snapshotFile(rel) {
    const cleanRel = normalizeProjectRel(rel);
    if (!cleanRel || WS.snapshot.has(cleanRel)) return;
    if (!hasBridge()) { WS.snapshot.set(cleanRel, VFS.files[cleanRel] ?? null); return; }
    try { const r = await api().wsRead({ cwd: WS.cwd, rel: cleanRel }); WS.snapshot.set(cleanRel, r && r.ok && !r.binary ? (r.text || '') : null); } catch { WS.snapshot.set(cleanRel, null); }
  }
  async function showDiffsForOpenTabs(phaseLabel) {
    // Compare snapshot vs current disk for tabs that existed before the run + any dirty agent-touched files tracked in snapshot
    const f = feed(); if (!f) return;
    const rels = [...WS.snapshot.keys()];
    // Created files mentioned in agent output that were not in the pre-run snapshot.
    inferProjectRefs(((WS.agent.accTools || '') + ' ' + (WS.agent.accText || ''))).forEach((rel) => { if (!WS.snapshot.has(rel) && !rels.includes(rel)) { WS.snapshot.set(rel, null); rels.push(rel); } });
    let autoAccepted = 0;
    const changedRels = [];
    for (const rel of rels) {
      let now = null;
      if (!hasBridge()) now = VFS.files[rel] ?? null;
      else { try { const r = await api().wsRead({ cwd: WS.cwd, rel }); now = r && r.ok ? (r.text || '') : null; } catch {} }
      const before = WS.snapshot.get(rel);
      if (before === now) continue;
      const isNew = before == null;
      const lines = diffLines(before || '', now || '');
      const add = lines.filter((l) => l.t === 'add').length; const del = lines.filter((l) => l.t === 'del').length;
      /* Skip noise: binary/cache churn from background processes (no text change, or cache dirs) — accept silently, no card. */
      if ((add === 0 && del === 0) || /^\.(cargo|android|cache|npm|gradle)\//.test(rel) || rel.includes('/node_modules/') || rel.startsWith('node_modules/')) { WS.snapshot.set(rel, now); continue; }
      const card = document.createElement('div'); card.className = 'diff-card';
      card.innerHTML = '<div class="diff-head"><span class="fn" title="' + esc(rel) + '">' + esc(rel) + '</span><span class="tag ' + (isNew ? 'new' : 'mod') + '">' + (isNew ? 'NEW' : 'MODIFIED') + '</span><span style="font-size:11px;color:var(--v2-text-faint)">+' + add + ' −' + del + '</span></div>' +
        '<div class="diff-body">' + lines.map((l) => '<div class="diff-line ' + l.t + '">' + esc((l.t === 'add' ? '+ ' : l.t === 'del' ? '− ' : '  ') + l.text) + '</div>').join('') + '</div>' +
        '<div class="diff-actions"><span class="diff-auto">✓ Auto-applied</span><div class="diff-done">' + esc(phaseLabel || 'Undo available — no need to approve each file') + '</div></div>';
      WS.agent.undoStack.push({ rel, before, after: now });
      WS.snapshot.set(rel, now);
      const t = WS.tabs.find((x) => x.rel === rel); if (t) { t.text = now || ''; t.saved = now || ''; }
      if (WS.activeRel === rel) syncEditor();
      autoAccepted++; changedRels.push(rel);
      f.appendChild(card);
    }
    if (autoAccepted) { renderTabs(); if (WS.preview.running) startPreview(true); }
    f.scrollTop = f.scrollHeight;
    return changedRels;
  }
  function normalizeProjectRel(path) {
    let p = String(path || '').trim().replace(/\\/g, '/');
    p = p.replace(/^"+|"+$/g, '').replace(/^'+|'+$/g, '').replace(/^[([{<]+/, '').replace(/[\])}>.,;:]+$/, '');
    if (!p || p.includes(':')) return null;
    const roots = [WS.cwd, getCwd()].filter(Boolean).map((r) => String(r).replace(/\\/g, '/').replace(/\/$/, ''));
    for (const root of roots) {
      if (p.toLowerCase() === root.toLowerCase()) return '';
      if (p.toLowerCase().startsWith(root.toLowerCase() + '/')) { p = p.slice(root.length + 1); break; }
    }
    p = p.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
    if (!p || p.split('/').some((part) => part === '..')) return null;
    return p;
  }
  function collectProjectFiles(nodes, out) {
    (nodes || []).forEach((n) => {
      if (!n) return;
      if (!n.isDir && n.rel) out.push(n.rel);
      if (n.children) collectProjectFiles(n.children, out);
    });
  }
  function inferProjectRefs(text) {
    const blob = String(text || '').replace(/\\/g, '/');
    const found = new Set();
    const known = [];
    collectProjectFiles(WS.tree, known);
    if (hasBridge()) known.forEach((rel) => { if (rel && blob.includes(rel)) found.add(rel); });
    const matches = blob.match(/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.[A-Za-z0-9]+/g) || [];
    matches.forEach((cand) => { const rel = normalizeProjectRel(cand); if (rel) found.add(rel); });
    return [...found].slice(0, 48);
  }
  async function snapshotCurrentProject(reason) {
    if (!hasBridge()) { collectWatchFiles(); return; }
    const rels = new Set();
    WS.tabs.forEach((t) => rels.add(t.rel));
    const active = activeTab(); if (active) rels.add(active.rel);
    WS.agent.attached.forEach((rel) => rels.add(rel));
    inferProjectRefs(reason).forEach((rel) => rels.add(rel));
    const treeFiles = [];
    collectProjectFiles(WS.tree, treeFiles);
    treeFiles.slice(0, 192).forEach((rel) => rels.add(rel));
    await Promise.all([...rels].slice(0, 192).map((rel) => snapshotFile(rel)));
  }
  function collectWatchFiles() {
    // files the agent may touch: all open tabs (snapshot now so diff works even if agent edits an open file)
    WS.tabs.forEach((t) => snapshotFile(t.rel));
    const t = activeTab(); if (t) snapshotFile(t.rel);
  }
  let agentUnsub = null;
  function listenAgentEvents() {
    if (agentUnsub || !hasBridge() || !api().onChatEvent) return;
    agentUnsub = api().onChatEvent((ev) => {
      if (!WS.agent.runId || ev.id !== WS.agent.runId) return;
      const card = WS.agent.currentCard;
      if (ev.type === 'raw' && ev.data && (ev.data.session_id || ev.data.sessionId)) { WS.agent.sessionId = ev.data.session_id || ev.data.sessionId; const _as2 = activeCodeSession(); if (_as2) { _as2.jcodeSessionId = WS.agent.sessionId; saveCodeSessions(); } }
      else if (ev.type === 'text') { WS.agent.accText = (WS.agent.accText || '') + (ev.text || ''); if (WS.agent.textEl) { WS.agent.textEl.textContent = formatAgentText(WS.agent.accText); feed().scrollTop = feed().scrollHeight; } bumpCtx((ev.text || '').length); }
      else if (ev.type === 'thinking') { WS.agent.accThink = (WS.agent.accThink || '') + (ev.text || ''); if (card) setAct(card, 'run', 'thinking', WS.agent.accThink); }
      else if (ev.type === 'tool') {
        if (!card) return;
        const name = ev.name || 'tool';
        const detail = typeof ev.detail === 'string' ? ev.detail : JSON.stringify(ev.detail || '');
        WS.agent.accTools = (WS.agent.accTools || '') + '\n• ' + name + (detail ? ' — ' + detail.slice(0, 300) : '') + ((ev.result) ? '\n  → ' + String(ev.result).slice(0, 400) : '');
        setAct(card, 'run', name, (WS.agent.accThink ? WS.agent.accThink + '\n' : '') + WS.agent.accTools.trim());
        card.classList.add('open');
        // infer edited files from tool payloads so diffs appear even for files not open
        const blob = name + ' ' + detail + ' ' + String(ev.result || '');
        const cands = inferProjectRefs(blob);
        cands.forEach((cand) => { if (!WS.snapshot.has(cand)) snapshotFile(cand).catch(() => {}); });
        if (/write|edit|patch|create|apply/i.test(name)) cands.forEach((cand) => maybeOpenLiveFile(cand));
      }
      else if (ev.type === 'error') { addAgentText('agent', 'Error: ' + (ev.text || 'unknown')); }
      else if (ev.type === 'done') { finishAgentRun(ev); }
    });
  }
  function bumpCtx(chars) { WS.agent.ctx = Math.min(100, WS.agent.ctx + chars / 60000); const bar = $('#ctxMeter i'); if (bar) bar.style.width = Math.round(WS.agent.ctx * 100) + '%'; }
  async function finishAgentRun(ev) {
    const card = WS.agent.currentCard;
    setAct(card, 'done', 'done', ((WS.agent.accThink || '') + (WS.agent.accTools || '')).trim() || 'Completed');
    if (card) card.classList.remove('open');
    WS.agent.busy = false; WS.agent.runId = null;
    updateAgentSend(); updateNavStatus(false);
    const changedRels = await showDiffsForOpenTabs('Verified against the pre-task snapshot.');
    const firstChanged = (changedRels || []).find((rel) => /\.(html?|jsx?|tsx?|css)$/i.test(rel)) || (changedRels || [])[0];
    if (firstChanged) { try { await openFile(firstChanged, false); } catch {} }
    if (/127\.0\.0\.1|localhost/i.test((WS.agent.accText || '') + ' ' + (WS.agent.accTools || '')) || (changedRels || []).some((rel) => /\.(html?|css|jsx?|tsx?)$/i.test(rel) || rel === 'package.json')) openPreviewView();
    await loadTree();
    // refresh open tabs from disk if not dirty diverged unexpectedly: adopt disk text when saved==old snapshot
    for (const t of WS.tabs) {
      if (!hasBridge()) continue;
      try { const r = await api().wsRead({ cwd: WS.cwd, rel: t.rel }); if (r && r.ok && t.text === t.saved) { t.text = r.text || ''; t.saved = r.text || ''; } } catch {}
    }
    if (activeTab()) syncEditor();
    renderTabs();
    addActCard('Run complete', 'Review each change above: Accept to keep it, or Reject to restore the previous version.', 'done')?.classList.remove('open');
    saveCodeFeed();
    toast('Agent run complete — review the changes');
  }
  function updateAgentSend() {
    const b = $('#agentSend'); if (!b) return;
    b.classList.toggle('stop', WS.agent.busy);
    b.innerHTML = WS.agent.busy ? IC.stop : IC.arrowUp;
    b.title = WS.agent.busy ? 'Stop generation' : 'Run task';
    b.disabled = false;
    const hint = $('#agentHint'); if (hint) hint.textContent = WS.agent.busy ? 'Agent is working…' : 'Enter sends · Shift+Enter newline · Ctrl+K commands';
  }
  async function sendAgentTask() {
    const ta = $('#agentTa'); const raw = ta.value.trim();
    if (WS.agent.busy) { // stop
      if (hasBridge() && WS.agent.runId) api().stopChat(WS.agent.runId);
      const card = WS.agent.currentCard; setAct(card, 'err', 'stopped', ((WS.agent.accThink || '') + (WS.agent.accTools || '')).trim() || 'Stopped by user');
      WS.agent.busy = false; WS.agent.runId = null; updateAgentSend(); updateNavStatus(false);
      toast('Agent stopped'); return;
    }
    if (!raw) return;
    WS._codeStarted = true; document.getElementById('codeRoot')?.classList.remove('code-landing');
    ta.value = '';
    ensureCodeSession(raw);
    addAgentText('user', raw);
    WS.agent.accText = ''; WS.agent.accThink = ''; WS.agent.accTools = '';
    const plan = addActCard('Understanding the request', 'Planning in ' + projName(WS.cwd) + '…', 'run');
    WS.agent.currentCard = plan;
    addAgentText('agent', '');
    WS.agent.textEl = feed().lastElementChild;
    WS.agent.redoStack = [];
    WS.agent.busy = true; WS.agent.runId = uid();
    updateAgentSend(); updateNavStatus(true);
    bumpCtx(raw.length);
    await snapshotCurrentProject(raw + ' ' + WS.agent.attached.join(' ') + ' ' + (activeTab() ? activeTab().rel : ''));
    if (!hasBridge()) {
      setTimeout(() => { setAct(plan, 'err', 'no agent', 'No jcode agent is connected in browser preview. Launch the app with npm start (Electron) so tasks run against your real project.'); WS.agent.busy = false; WS.agent.runId = null; updateAgentSend(); updateNavStatus(false); }, 500);
      return;
    }
    listenAgentEvents();
    const st = settings();
    const ctxBits = WS.agent.attached.map((r) => 'Context file: ' + r).join('\n');
    const cur = activeTab() ? '\nCurrent file: ' + activeTab().rel : '';
    const built = promptHints() + (ctxBits ? ctxBits + '\n' : '') + raw + cur + '\n\nWork in the project folder "' + WS.cwd + '". Inspect files before editing, make the smallest correct change, then verify (run tests/build if the project has them) and summarize what changed.';
    api().sendChat({ id: WS.agent.runId, message: built, cwd: WS.cwd || undefined, sessionId: WS.agent.sessionId || (activeCodeSession() || {}).jcodeSessionId || undefined, provider: st.provider === 'auto' ? undefined : st.provider, model: st.model || undefined });
  }
  $('#agentSend').innerHTML = IC.arrowUp;
  $('#agentSend').addEventListener('click', sendAgentTask);
  $('#agentTa').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAgentTask(); } });
  $('#agentAtFile').innerHTML = IC.at + '<span>@ file</span>';
  $('#agentAtFile').addEventListener('click', () => {
    const t = activeTab(); if (!t) return toast('Open a file first');
    if (!WS.agent.attached.includes(t.rel)) WS.agent.attached.push(t.rel);
    renderAgentChips(); toast('Attached ' + t.rel + ' as context');
  });
  $('#agentUndo').innerHTML = IC.undo;
  try { const _rb = document.createElement('button'); _rb.className = 'ws-ibtn'; _rb.id = 'agentRedo'; _rb.title = 'Redo last undone file change'; _rb.innerHTML = svg('<path d="M21 17v-6h-6M21 11a9 9 0 1 0 2 7.5L21 11"/>'); const _ub = $('#agentUndo'); if (_ub && _ub.parentNode) _ub.parentNode.insertBefore(_rb, _ub.nextSibling); } catch {}
  $('#agentClear').innerHTML = IC.eraser;
  /* ---------- persisted checkpoints ---------- */
  const CKPT_KEY = 'jcode-checkpoints-v1';
  function loadCheckpoints() { try { const d = JSON.parse(localStorage.getItem(CKPT_KEY) || '{}'); return (d && typeof d === 'object') ? d : {}; } catch { return {}; } }
  async function captureCheckpoint() {
    const cwd = WS.cwd || getCwd();
    const rels = new Set(); const leaves = []; collectProjectFiles(WS.tree, leaves); leaves.forEach((r) => rels.add(r)); WS.tabs.forEach((t) => rels.add(t.rel));
    if (!rels.size && !hasBridge()) Object.keys(VFS.files).forEach((r) => rels.add(r));
    const files = {};
    for (const rel of rels) {
      if (!hasBridge()) { const txt = VFS.files[rel]; if (typeof txt === 'string' && txt.length <= 200 * 1024 && !/\0/.test(txt)) files[rel] = txt; continue; }
      try { const r = await api().wsRead({ cwd, rel }); if (r && r.ok && !r.binary && !r.truncated && typeof r.text === 'string' && r.text.length <= 200 * 1024) files[rel] = r.text; } catch {}
    }
    const cp = { id: uid(), name: 'Checkpoint ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ts: Date.now(), files };
    const all = loadCheckpoints(); const list = [cp, ...(Array.isArray(all[cwd]) ? all[cwd] : [])].slice(0, 10);
    const candidate = { ...all, [cwd]: list };
    let ser = ''; try { ser = JSON.stringify(candidate); } catch {}
    if (ser.length > 1800000) { toast('Checkpoint too large to save (limit ~1.8MB) — not saved'); return; }
    try { localStorage.setItem(CKPT_KEY, ser); } catch { toast('Checkpoint could not be saved (storage full)'); return; }
    toast('Checkpoint saved — ' + Object.keys(files).length + ' file(s)');
  }
  function openCheckpointsModal() {
    const root = $('#modalRoot'); if (!root) return;
    const cwd = WS.cwd || getCwd();
    const render = () => {
      const all = loadCheckpoints(); const list = Array.isArray(all[cwd]) ? all[cwd] : [];
      const rowsHtml = list.length ? list.map((c) => '<div class="checkpoint-row" data-cpid="' + esc(c.id) + '"><span><b>' + esc(c.name || 'Checkpoint') + '</b> <span style="font-size:12px;color:var(--v2-text-faint)">' + esc(new Date(c.ts || Date.now()).toLocaleString()) + ' · ' + Object.keys(c.files || {}).length + ' file(s)</span></span><span><button class="btn ckpt-restore">Restore</button> <button class="btn ckpt-delete" style="color:var(--v2-danger)">Delete</button></span></div>').join('') : '<div class="ws-empty">No checkpoints for this project yet.<br>Create one with the Checkpoint button.</div>';
      root.innerHTML = '<div class="modal-backdrop"><div class="modal"><h2>Checkpoints</h2><p class="desc">' + esc(cwd || 'home folder') + '</p><div id="ckptList">' + rowsHtml + '</div><div class="modal-actions"><button class="btn" id="ckptClose">Close</button></div></div></div>';
      const close = () => { root.innerHTML = ''; }; $('#ckptClose')?.addEventListener('click', close);
      root.querySelector('.modal-backdrop')?.addEventListener('click', (e) => { if (e.target.classList.contains('modal-backdrop')) close(); });
      $$('.checkpoint-row', root).forEach((row) => {
        const cp = list.find((c) => c.id === row.dataset.cpid); if (!cp) return;
        row.querySelector('.ckpt-restore')?.addEventListener('click', async () => {
          if (!confirm('Restore checkpoint "' + (cp.name || 'Checkpoint') + '"? Checkpoint files will overwrite current files with the same path. Files not in the checkpoint are kept.')) return;
          let n = 0;
          for (const [rel, text] of Object.entries(cp.files || {})) {
            try {
              if (hasBridge()) { const r = await api().wsWrite({ cwd: WS.cwd || getCwd(), rel, text }); if (r && r.ok) n++; }
              else { VFS.files[rel] = text; n++; }
            } catch {}
          }
          WS.tabs.forEach((t) => { if (cp.files && cp.files[t.rel] != null) { t.text = cp.files[t.rel]; t.saved = cp.files[t.rel]; } });
          close(); await loadTree(true); if (activeTab()) syncEditor(); renderTabs();
          toast('Checkpoint restored — ' + n + ' file(s) written');
        });
        row.querySelector('.ckpt-delete')?.addEventListener('click', () => {
          const a = loadCheckpoints(); a[cwd] = (a[cwd] || []).filter((c) => c.id !== cp.id);
          try { localStorage.setItem(CKPT_KEY, JSON.stringify(a)); } catch {}
          render(); toast('Checkpoint deleted');
        });
      });
    };
    render();
  }
  /* Code sessions: New + History buttons in the agent bar, history panel above it */
  try {
    const _bar = $('.agent-bar');
    const _send = $('#agentSend');
    if (_bar && _send) {
      const _nb = document.createElement('button'); _nb.className = 'ebtn'; _nb.id = 'codeNewSession'; _nb.title = 'Start a new Code session'; _nb.textContent = '+ New';
      const _hb = document.createElement('button'); _hb.className = 'ebtn'; _hb.id = 'codeHistoryBtn'; _hb.title = 'Code session history'; _hb.textContent = '\u25f7 History';
      const _cb = document.createElement('button'); _cb.className = 'ebtn'; _cb.id = 'agentCodeBtn'; _cb.title = 'Open coding workspace (files, editor, preview)'; _cb.textContent = '</> Code';
      _cb.addEventListener('click', () => { document.getElementById('codeRoot')?.classList.remove('code-landing'); try { $('#agentTa')?.focus(); } catch {} });
      const _cpb = document.createElement('button'); _cpb.className = 'ebtn'; _cpb.id = 'codeCheckpointBtn'; _cpb.title = 'Save a checkpoint of the current project files'; _cpb.textContent = '\u2691 Checkpoint';
      const _cpsb = document.createElement('button'); _cpsb.className = 'ebtn'; _cpsb.id = 'codeCheckpointsBtn'; _cpsb.title = 'Restore or delete saved checkpoints'; _cpsb.textContent = 'Checkpoints';
      _cpb.addEventListener('click', () => captureCheckpoint());
      _cpsb.addEventListener('click', openCheckpointsModal);
      const _gb = document.createElement('button'); _gb.className = 'ebtn'; _gb.id = 'codeGitBtn'; _gb.title = 'Open Git panel (status, stage, commit, log)'; _gb.textContent = '⎇ Git';
      _gb.addEventListener('click', () => { ensureGitPanel(); const gp = $('#wsGitPanel'); if (gp && !gp.classList.contains('hidden')) { gp.classList.add('hidden'); _gb.classList.remove('git-open'); } else { setDock('git'); _gb.classList.add('git-open'); } });
      _bar.insertBefore(_cb, _send);
      _bar.insertBefore(_gb, _send);
      _bar.insertBefore(_cpsb, _send); _bar.insertBefore(_cpb, _send);
      _bar.insertBefore(_hb, _send); _bar.insertBefore(_nb, _send);
      const _panel = document.createElement('div'); _panel.id = 'codeSessionPanel'; _panel.hidden = true;
      const _wr = $('#wsRight'); (_wr || document.body).appendChild(_panel);
      _nb.addEventListener('click', newCodeSession);
      _hb.addEventListener('click', () => { _panel.hidden = !_panel.hidden; if (!_panel.hidden) renderCodeSessions(); });
      renderCodeSessions();
    }
  } catch {}
  function normUndo(e) { if (!e) return null; return { rel: e.rel, before: ('before' in e ? e.before : (e.text != null ? e.text : null)), after: ('after' in e ? e.after : (e.text != null ? e.text : null)) }; }
  async function applyUndoEntry(entry, content) {
    if (!hasBridge()) { if (content == null) delete VFS.files[entry.rel]; else VFS.files[entry.rel] = content; if (!hasBridge()) WS.tree = vfsTree(); }
    else if (content == null) { const r = await api().wsDelete({ cwd: WS.cwd || getCwd(), rel: entry.rel }); if (!r || !r.ok) throw new Error((r && r.error) || 'delete failed'); }
    else { const r = await api().wsWrite({ cwd: WS.cwd || getCwd(), rel: entry.rel, text: content }); if (!r || !r.ok) throw new Error((r && r.error) || 'write failed'); }
    const t = WS.tabs.find((x) => x.rel === entry.rel);
    if (content == null) { if (t) { WS.tabs = WS.tabs.filter((x) => x.rel !== entry.rel); if (WS.activeRel === entry.rel) WS.activeRel = WS.tabs[0]?.rel || null; } }
    else if (t) { t.text = content; t.saved = content; }
    if (WS.activeRel === entry.rel) syncEditor();
  }
  $('#agentUndo').addEventListener('click', async () => {
    if (WS.agent.busy) return toast('Agent is working — wait for it to finish');
    const last = normUndo(WS.agent.undoStack[WS.agent.undoStack.length - 1]);
    if (!last) return toast('Nothing to undo');
    try { await applyUndoEntry(last, last.before); } catch (e) { return toast('Undo failed: ' + e.message); }
    WS.agent.undoStack.pop(); WS.agent.redoStack.push(last);
    await loadTree(); renderTabs(); toast('Undid last change to ' + last.rel);
  });
  $('#agentRedo')?.addEventListener('click', async () => {
    if (WS.agent.busy) return toast('Agent is working — wait for it to finish');
    const entry = normUndo(WS.agent.redoStack[WS.agent.redoStack.length - 1]);
    if (!entry) return toast('Nothing to redo');
    try { await applyUndoEntry(entry, entry.after); } catch (e) { return toast('Redo failed: ' + e.message); }
    WS.agent.redoStack.pop(); WS.agent.undoStack.push(entry);
    await loadTree(); renderTabs(); toast('Redid change to ' + entry.rel);
  });
  $('#agentClear').addEventListener('click', () => {
    if (!confirm('Clear the agent task context and feed?')) return;
    feed().innerHTML = agentEmptyHtml();
    WS.agent.ctx = 0; const bar = $('#ctxMeter i'); if (bar) bar.style.width = '0%';
    WS.agent.attached = []; WS.agent.snapshot = new Map(); renderAgentChips();
    toast('Agent context cleared');
  });
  function renderAgentChips() {
    const wrap = $('#agentCtxChips'); if (!wrap) return;
    wrap.innerHTML = '';
    WS.agent.attached.forEach((rel) => {
      const c = document.createElement('span'); c.className = 'agent-file-chip';
      c.innerHTML = esc(rel) + ' <button title="Remove">' + IC.x + '</button>';
      c.querySelector('button').addEventListener('click', () => { WS.agent.attached = WS.agent.attached.filter((x) => x !== rel); renderAgentChips(); });
      wrap.appendChild(c);
    });
  }
  renderAgentEmpty(); updateAgentSend();

  /* ---------- panel resizing ---------- */
  function dragResize(handleId, apply) {
    const h = $(handleId); if (!h) return;
    h.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startX = e.clientX, startY = e.clientY;
      const start = apply.start();
      const move = (ev) => apply.move(ev.clientX - startX, ev.clientY - startY, start);
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); saveP(); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
  }
  dragResize('#wsResizeL', { start: () => $('#wsLeft').offsetWidth, move: (dx, _dy, start) => { const w = Math.min(420, Math.max(170, start + dx)); $('#wsLeft').style.width = w + 'px'; P.panelW.left = w; } });
  dragResize('#wsResizeR', { start: () => $('#wsRight').offsetWidth, move: (dx, _dy, start) => { const w = Math.min(560, Math.max(260, start - dx)); $('#wsRight').style.width = w + 'px'; P.panelW.right = w; } });
  dragResize('#wsResizeC', { start: () => $('#wsCanvas').offsetWidth, move: (dx, _dy, start) => { const w = Math.min(900, Math.max(280, start - dx)); $('#wsCanvas').style.width = w + 'px'; P.panelW.canvas = w; } });
  dragResize('#wsResizeH', { start: () => $('#wsDock').offsetHeight, move: (_dx, dy, start) => { const body = $('.ws-dockbody:not(.hidden)'); const h = Math.min(480, Math.max(110, start - dy)); if (body) body.style.height = h + 'px'; } });
  function applyPanelW() { const l = $('#wsLeft'), r = $('#wsRight'), c = $('#wsCanvas'); if (l) l.style.width = P.panelW.left + 'px'; if (r) r.style.width = P.panelW.right + 'px'; if (c && P.panelW.canvas) c.style.width = P.panelW.canvas + 'px'; }

  // mobile tabs
  $$('.ws-mtab').forEach((b) => b.addEventListener('click', () => {
    $$('.ws-mtab').forEach((x) => x.classList.toggle('active', x === b));
    body.classList.remove('ws-mtab-files', 'ws-mtab-code', 'ws-mtab-agent');
    body.classList.add('ws-mtab-' + b.dataset.mtab);
  }));

  /* ============================================================
     COMMAND PALETTE (Ctrl+K)
     ============================================================ */
  let palIndex = 0, palItems = [];
  function paletteCommands() {
    const d = desk(); const chats = d ? d.getChats() : [];
    const cmds = [
      { group: 'Actions', icon: IC.plus, label: 'New chat', sub: 'Ctrl+N', run: () => { setMode('chat'); d?.newChatFlow(); } },
      { group: 'Actions', icon: IC.chat, label: 'Go to Chat mode', run: () => setMode('chat') },
      { group: 'Actions', icon: IC.code, label: 'Go to Code / Work mode', run: () => setMode('code') },
      { group: 'Actions', icon: IC.folder, label: 'Open project folder…', run: () => $('#gnavProj').click() },
      { group: 'Actions', icon: IC.file, label: 'New file in project…', run: () => { setMode('code'); createNode(false); } },
      { group: 'Actions', icon: IC.folder, label: 'New folder in project…', run: () => { setMode('code'); createNode(true); } },
      { group: 'Actions', icon: IC.eye, label: 'Start live preview', run: () => { setMode('code'); startPreview(false); } },
      { group: 'Actions', icon: IC.search, label: 'Search in files…', run: () => { setMode('code'); $('#wsSearchIn')?.focus(); } },
      { group: 'Actions', icon: IC.gear, label: 'Open settings', run: openSettingsV3 },
      { group: 'Actions', icon: IC.sun, label: 'Appearance: cycle theme', run: () => $('#themeBtn')?.click() },
      { group: 'Actions', icon: IC.sparkles, label: 'All capabilities (hub)', run: () => $('#capabilitiesBtn')?.click() },
      { group: 'Actions', icon: IC.copy, label: 'Export chat as Markdown', run: () => { try { d?.exportChatFlow(); } catch {} } },
      { group: 'Actions', icon: IC.undo, label: 'Undo last file change', run: () => { setMode('code'); $('#agentUndo')?.click(); } },
      { group: 'Actions', icon: IC.undo, label: 'Redo last file change', run: () => { setMode('code'); $('#agentRedo')?.click(); } },
      { group: 'Actions', icon: IC.save, label: 'Save checkpoint', run: () => { setMode('code'); captureCheckpoint(); } },
      { group: 'Actions', icon: IC.refresh, label: 'Open Git panel', run: () => { setMode('code'); setDock('git'); } },
    ];
    chats.slice(0, 12).forEach((c) => cmds.push({ group: 'Conversations', icon: IC.chat, label: c.title || 'New chat', sub: groupLabel(c.created), run: () => { setMode('chat'); d?.switchChat(c.id); } }));
    // file quick-open from tree
    const flat = [];
    const walk = (nodes) => (nodes || []).forEach((n) => { if (n.isDir) walk(n.children); else flat.push(n); });
    walk(WS.tree);
    flat.slice(0, 40).forEach((n) => cmds.push({ group: 'Files', icon: fileIcon(n.name, false), label: n.name, sub: n.rel, run: () => { setMode('code'); openFile(n.rel); WS.agent.attached = WS.agent.attached.includes(n.rel) ? WS.agent.attached : [...WS.agent.attached, n.rel]; renderAgentChips(); } }));
    return cmds;
  }
  function openPalette() {
    closePalette();
    const back = document.createElement('div'); back.className = 'cmdk-back'; back.id = 'cmdkBack';
    back.innerHTML = '<div class="cmdk" role="dialog" aria-label="Command palette"><div class="cmdk-in">' + IC.search + '<input id="cmdkIn" placeholder="Type a command, file, or conversation…" aria-label="Command search"></div><div class="cmdk-list" id="cmdkList"></div><div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></div></div>';
    document.body.appendChild(back);
    const input = $('#cmdkIn'); const list = $('#cmdkList');
    const all = paletteCommands();
    const render = (q) => {
      const query = q.trim().toLowerCase();
      palItems = all.filter((c) => !query || (c.label + ' ' + c.sub + ' ' + c.group).toLowerCase().includes(query));
      palIndex = Math.min(palIndex, Math.max(0, palItems.length - 1));
      let html = ''; let lastG = '';
      palItems.forEach((c, i) => {
        if (c.group !== lastG) { html += '<div class="cmdk-lab">' + esc(c.group) + '</div>'; lastG = c.group; }
        html += '<button class="cmdk-item' + (i === palIndex ? ' sel' : '') + '" data-i="' + i + '">' + c.icon + '<span>' + esc(c.label) + '</span>' + (c.sub ? '<span class="sub">' + esc(c.sub) + '</span>' : '') + '</button>';
      });
      list.innerHTML = html || '<div style="padding:18px;text-align:center;color:var(--v2-text-faint);font-size:13px">No matches</div>';
      $$('.cmdk-item', list).forEach((b) => b.addEventListener('click', () => runPal(+b.dataset.i)));
    };
    const runPal = (i) => { const c = palItems[i]; closePalette(); if (c) setTimeout(() => c.run(), 20); };
    window.__cmdkRun = runPal;
    input.addEventListener('input', () => { palIndex = 0; render(input.value); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); palIndex = Math.min(palItems.length - 1, palIndex + 1); render(input.value); }
      if (e.key === 'ArrowUp') { e.preventDefault(); palIndex = Math.max(0, palIndex - 1); render(input.value); }
      if (e.key === 'Enter') { e.preventDefault(); runPal(palIndex); }
    });
    back.addEventListener('click', (e) => { if (e.target === back) closePalette(); });
    render('');
    setTimeout(() => input.focus(), 20);
  }
  function closePalette() { $('#cmdkBack')?.remove(); }

  /* ============================================================
     SETTINGS V3
     ============================================================ */
  function openSettingsV3() {
    const d = desk(); const st = { ...(settings()), ...(d ? {} : {}) };
    const modalRoot = $('#modalRoot'); if (!modalRoot) return;
    // snapshot current via __jcodeDesk applySettingsPatch for saving
    const name = st.name || 'jcode agent', cwd = st.cwd || '', provider = st.provider || 'auto', model = st.model || '', theme = st.theme || 'system', toolDisplay = st.toolDisplay || 'summary';
    const providers = ['auto', 'jcode', 'claude', 'openai', 'openai-api', 'openrouter', 'deepseek', 'groq', 'ollama', 'lmstudio', 'copilot', 'gemini', 'cursor', 'xai', 'mistral', 'togetherai', 'perplexity', 'zai'];
    const connOk = hasBridge() && !$('#statusDot')?.classList.contains('off');
    modalRoot.innerHTML = '<div class="modal-backdrop"><div class="modal setv3">' +
      '<h2>Settings</h2><p class="desc">Saved locally in this app. The agent runs through your local <code>jcode</code> binary — keys stay in jcode\'s own config, never in this UI.</p>' +
      '<div class="set-tabs" id="setTabs">' +
      ['General', 'Appearance', 'Model & provider', 'Chat', 'Code', 'Shortcuts', 'Privacy'].map((t, i) => '<button class="set-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '">' + t + '</button>').join('') +
      '</div><div id="setBody"></div>' +
      '<div class="modal-actions"><span class="conn-pill ' + (connOk ? 'ok' : 'off') + '" style="margin-right:auto"><span class="dot"></span>' + (connOk ? 'Agent ready' : hasBridge() ? 'Agent not found' : 'Browser preview — no agent') + '</span><button class="btn" id="setCancel3">Cancel</button><button class="btn primary" id="setSave3">Save</button></div>' +
      '</div></div>';
    const bodyEl = $('#setBody');
    const pending = { name, cwd, provider, model, theme, toolDisplay, fontSize: P.fontSize, wordWrap: P.wordWrap, webSearch: P.webSearch, thinking: P.thinking, autonomy: ['auto', 'plan', 'ask'].includes(st.autonomy) ? st.autonomy : 'auto', customInstructions: typeof st.customInstructions === 'string' ? st.customInstructions : '', notifications: st.notifications !== false, showArchivedChats: !!st.showArchivedChats, tabSize: [2, 4, 8].includes(P.tabSize) ? P.tabSize : 2 };
    const rows = {
      General: () =>
        '<div class="set-row"><div class="lab"><b>Display name</b><span>Shown in the sidebar.</span></div><input type="text" id="svName" value="' + esc(pending.name) + '"></div>' +
        '<div class="set-row"><div class="lab"><b>Default project folder</b><span>Used for new chats and the Code workspace. Leave empty for your home folder.</span></div><input type="text" id="svCwd" value="' + esc(pending.cwd) + '" placeholder="C:\\Users\\you\\project"></div>' +
        '<div class="set-row"><div class="lab"><b>Agent connection</b><span>' + (hasBridge() ? 'Bridge: Electron IPC ✓' : 'No bridge — open via npm start for real agent and files.') + '</span></div><span class="conn-pill ' + (connOk ? 'ok' : 'off') + '"><span class="dot"></span>' + (connOk ? 'jcode found' : 'jcode not found') + '</span></div>',
      Appearance: () =>
        '<div class="set-row"><div class="lab"><b>Theme</b><span>Light is warm paper; Dark is deep charcoal. System follows Windows.</span></div><select id="svTheme">' + ['light', 'dark', 'system'].map((t) => '<option value="' + t + '"' + (pending.theme === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Editor font size</b><span>Code workspace only.</span></div><select id="svFont">' + [13.5, 15, 16.5, 18].map((s) => '<option value="' + s + '"' + (pending.fontSize === s ? ' selected' : '') + '>' + s + 'px</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Word wrap in editor</b><span>Wrap long lines instead of horizontal scrolling.</span></div><button class="switch' + (pending.wordWrap ? ' on' : '') + '" id="svWrap" aria-label="Toggle word wrap"></button></div>',
      'Model & provider': () =>
        '<div class="set-row"><div class="lab"><b>Provider</b><span>Sent to <code>jcode run -p</code>. “auto” uses your jcode default. Configure keys inside jcode itself.</span></div><select id="svProvider">' + providers.map((p) => '<option value="' + p + '"' + (pending.provider === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Model override</b><span>Blank = provider default. Example: claude-sonnet-4-5.</span></div><input type="text" id="svModel" value="' + esc(pending.model) + '" placeholder="provider default"></div>' +
        '<div class="set-row"><div class="lab"><b>Agent autonomy</b><span>Sets the agent instruction mode: auto-approve tools, plan first with no edits, or ask before edits.</span></div><select id="svAutonomy">' + [['auto', 'Auto-approve tools'], ['plan', 'Plan first (no edits)'], ['ask', 'Ask before edits']].map(([v, l]) => '<option value="' + v + '"' + (pending.autonomy === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Custom instructions</b><span>Extra instructions included with agent prompts.</span></div><textarea id="svCustom" rows="3">' + esc(pending.customInstructions) + '</textarea></div>' +
        '<div class="set-row"><div class="lab"><b>Reasoning hint</b><span>Added to chat prompts when not “auto”.</span></div><select id="svThink">' + ['auto', 'low', 'medium', 'high'].map((t) => '<option value="' + t + '"' + (pending.thinking === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Catalog</b><span>Live model list comes from your jcode installation.</span></div><button class="btn" id="svModels">Refresh models</button></div><div id="svModelsOut" style="font-size:12.5px;color:var(--v2-text-muted);line-height:1.6;white-space:pre-wrap;max-height:180px;overflow:auto"></div>',
      Chat: () =>
        '<div class="set-row"><div class="lab"><b>Tool activity</b><span>How tool steps appear in replies.</span></div><select id="svTools">' + [['summary', 'Summary'], ['full', 'Full'], ['hidden', 'Hidden']].map(([v, l]) => '<option value="' + v + '"' + (pending.toolDisplay === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Web search hint</b><span>Prepend a “search the web” instruction to new prompts.</span></div><button class="switch' + (pending.webSearch ? ' on' : '') + '" id="svWeb" aria-label="Toggle web search hint"></button></div>' +
        '<div class="set-row"><div class="lab"><b>Notifications</b><span>Show notifications for completed agent runs and alerts.</span></div><input type="checkbox" id="svNotifications"' + (pending.notifications ? ' checked' : '') + ' aria-label="Notifications"></div>' +
        '<div class="set-row"><div class="lab"><b>Show archived chats</b><span>Include archived conversations in the chat list.</span></div><input type="checkbox" id="svShowArchived"' + (pending.showArchivedChats ? ' checked' : '') + ' aria-label="Show archived chats"></div>' +
        '<div class="set-row"><div class="lab"><b>Clear all chats</b><span>Deletes conversation history stored in this app.</span></div><button class="btn" id="svClearChats" style="color:var(--v2-danger)">Delete all</button></div>',
      Code: () =>
        '<div class="set-row"><div class="lab"><b>Session folder</b><span>The folder shown in the Code session header. The agent runs in this folder.</span></div><span style="font-size:12.5px;color:var(--v2-text-muted);text-align:right;max-width:240px;word-break:break-all">' + esc(getCwd() || 'home folder') + '</span></div>' +
        '<div class="set-row"><div class="lab"><b>Recent projects</b><span>Folders you have opened, newest first.</span></div><span style="font-size:12.5px;color:var(--v2-text-muted);text-align:right;max-width:240px;word-break:break-all">' + esc((P.projects || []).join('\n') || '—') + '</span></div>' +
        '<div class="set-row"><div class="lab"><b>Tab size</b><span>Spaces inserted by the Tab key in the editor.</span></div><select id="svTabSize">' + [2, 4, 8].map((n) => '<option value="' + n + '"' + (pending.tabSize === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' +
        '<div class="set-row"><div class="lab"><b>Open project folder</b><span>Pick the workspace root the agent works in.</span></div><button class="btn" id="svPickFolder">Choose folder…</button></div>',
      Shortcuts: () =>
        [['Ctrl+K', 'Command palette'], ['Ctrl+N', 'New chat'], ['Ctrl+F', 'Find in conversation (Chat)'], ['Enter', 'Send message / run task'], ['Shift+Enter', 'New line'], ['/', 'Skills & commands (in chat box)'], ['Ctrl+/', 'Capabilities hub'], ['Ctrl+,', 'Settings'], ['Ctrl+B', 'Toggle sidebar'], ['Ctrl+Shift+T', 'Appearance menu'], ['Ctrl+S', 'Save file (Code editor)'], ['Ctrl+H', 'Find & replace (Code editor)'], ['Esc', 'Close menus and dialogs'], ['Ctrl+Shift+J', 'Show Jcode window (anywhere)']].map(([k, d]) => '<div class="kbd-row"><span>' + esc(d) + '</span><kbd>' + esc(k) + '</kbd></div>').join(''),
      Privacy: () =>
        '<div class="set-row"><div class="lab"><b>Where data lives</b><span>Chats and settings are stored locally in this app\'s browser storage. Files and the agent run on this machine through Electron IPC — nothing is sent to a Jcode-hosted server by this UI.</span></div></div>' +
        '<div class="set-row"><div class="lab"><b>API keys</b><span>Never enter keys here. Provider credentials belong in your local jcode config (<code>jcode auth</code> / <code>jcode provider</code>).</span></div></div>' +
        '<div class="set-row"><div class="lab"><b>Export settings</b><span>Save app settings and workspace preferences to a JSON file.</span></div><button class="btn" id="svExportSettings">Export…</button></div>' +
        '<div class="set-row"><div class="lab"><b>Import settings</b><span>Load settings and workspace preferences from a JSON file exported here.</span></div><button class="btn" id="svImportSettings">Import…</button></div>' +
        '<div class="set-row"><div class="lab"><b>Reset workspace preferences</b><span>Mode, pins, panel sizes and toggles back to defaults. Chats are kept.</span></div><button class="btn" id="svReset" style="color:var(--v2-danger)">Reset</button></div>',
    };
    let curTab = 'General';
    const renderTab = () => { bodyEl.innerHTML = rows[curTab](); wireTab(); };
    function wireTab() {
      const wrapBtn = $('#svWrap'); if (wrapBtn) wrapBtn.addEventListener('click', () => { pending.wordWrap = !pending.wordWrap; wrapBtn.classList.toggle('on', pending.wordWrap); });
      const webBtn = $('#svWeb'); if (webBtn) webBtn.addEventListener('click', () => { pending.webSearch = !pending.webSearch; webBtn.classList.toggle('on', pending.webSearch); });
      const dockBtn = $('#svDock'); if (dockBtn) dockBtn.addEventListener('click', () => { pending.dockOpen = !pending.dockOpen; dockBtn.classList.toggle('on', pending.dockOpen); });
      const notifCb = $('#svNotifications'); if (notifCb) notifCb.addEventListener('change', () => { pending.notifications = notifCb.checked; });
      const archCb = $('#svShowArchived'); if (archCb) archCb.addEventListener('change', () => { pending.showArchivedChats = archCb.checked; });
      const clearBtn = $('#svClearChats'); if (clearBtn) clearBtn.addEventListener('click', () => { if (confirm('Delete ALL chats?')) { try { const s0 = settings(); localStorage.setItem('jcode-desktop-v1', JSON.stringify({ chats: [], activeId: null, settings: s0 })); } catch {} toast('Chats cleared — reload to apply'); } });
      const pickBtn = $('#svPickFolder'); if (pickBtn) pickBtn.addEventListener('click', async () => { const dd = desk(); if (dd?.pickFolderFlow) { await dd.pickFolderFlow(); pending.cwd = getCwd(); const inp = $('#svCwd'); if (inp) inp.value = pending.cwd; toast('Project folder updated'); } });
      const resetBtn = $('#svReset'); if (resetBtn) resetBtn.addEventListener('click', () => { localStorage.removeItem(PKEY); P = { mode: 'chat', webSearch: false, thinking: 'auto', pinned: {}, feedback: {}, fontSize: 15, wordWrap: false, tabSize: 2, dockOpen: false, dockTab: 'terminal', panelW: { left: 252, right: 360 }, projects: pending.projects || [] }; saveP(); toast('Workspace preferences reset'); renderTab(); });
      const expBtn = $('#svExportSettings'); if (expBtn) expBtn.addEventListener('click', async () => {
        const a = api(); if (!a || typeof a.settingsExportFile !== 'function') return toast('Settings export needs the Electron app');
        try { const content = JSON.stringify({ settings: settings(), wsPrefs: P }, null, 2); const r = await a.settingsExportFile({ filename: 'jcode-settings.json', content }); if (r && r.canceled) return toast('Export canceled'); toast(r && r.ok ? 'Settings exported' : 'Export failed: ' + ((r && (r.error || r.stderr)) || 'unknown')); } catch (e) { toast('Export failed: ' + e.message); }
      });
      const impBtn = $('#svImportSettings'); if (impBtn) impBtn.addEventListener('click', async () => {
        const a = api(); if (!a || typeof a.settingsImportFile !== 'function') return toast('Settings import needs the Electron app');
        try {
          const r = await a.settingsImportFile();
          if (!r || r.canceled) return toast('Import canceled');
          if (!r.ok || !r.data || typeof r.data !== 'object') return toast('Import failed: ' + ((r && r.error) || 'invalid file'));
          const merged = { ...settings() };
          const src = (r.data.settings && typeof r.data.settings === 'object') ? r.data.settings : {};
          ['name', 'cwd', 'provider', 'model', 'theme', 'toolDisplay', 'customInstructions'].forEach((k) => { if (typeof src[k] === 'string') merged[k] = src[k]; });
          if (['auto', 'plan', 'ask'].includes(src.autonomy)) merged.autonomy = src.autonomy;
          if (typeof src.notifications === 'boolean') merged.notifications = src.notifications;
          if (typeof src.showArchivedChats === 'boolean') merged.showArchivedChats = src.showArchivedChats;
          try { const stored = JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}'); stored.settings = merged; localStorage.setItem('jcode-desktop-v1', JSON.stringify(stored)); } catch {}
          const wp = (r.data.wsPrefs && typeof r.data.wsPrefs === 'object') ? r.data.wsPrefs : {};
          if (['chat', 'code'].includes(wp.mode)) P.mode = wp.mode;
          if (typeof wp.fontSize === 'number') P.fontSize = wp.fontSize;
          if (typeof wp.wordWrap === 'boolean') P.wordWrap = wp.wordWrap;
          if (typeof wp.webSearch === 'boolean') P.webSearch = wp.webSearch;
          if (typeof wp.thinking === 'string') P.thinking = wp.thinking;
          if ([2, 4, 8].includes(wp.tabSize)) P.tabSize = wp.tabSize;
          if (['desktop', 'tablet', 'mobile'].includes(wp.device)) P.device = wp.device;
          saveP();
          try { window.__jcodeDesk?.applySettingsPatch?.(merged); } catch {}
          pending.name = merged.name || pending.name; pending.cwd = merged.cwd || pending.cwd; pending.provider = merged.provider || pending.provider; pending.model = merged.model || ''; pending.theme = merged.theme || pending.theme; pending.toolDisplay = merged.toolDisplay || pending.toolDisplay; pending.autonomy = merged.autonomy || pending.autonomy; pending.customInstructions = merged.customInstructions || ''; pending.notifications = merged.notifications !== false; pending.showArchivedChats = !!merged.showArchivedChats; pending.tabSize = P.tabSize; pending.fontSize = P.fontSize; pending.wordWrap = P.wordWrap; pending.webSearch = P.webSearch; pending.thinking = P.thinking;
          toast('Settings imported'); renderTab();
        } catch (e) { toast('Import failed: ' + e.message); }
      });
      const modelsBtn = $('#svModels'); if (modelsBtn) modelsBtn.addEventListener('click', async () => {
        const out = $('#svModelsOut');
        if (!hasBridge() || !api().listModels) { out.textContent = 'Model catalog needs the Electron app (jcode model list).'; return; }
        out.textContent = 'Loading…';
        try { const r = await api().listModels(pending.cwd || undefined); out.textContent = (r && (r.text || JSON.stringify(r.models || r, null, 2))) || 'No output'; } catch (e) { out.textContent = 'Failed: ' + e.message; }
      });
    }
    $$('#setTabs .set-tab').forEach((b) => b.addEventListener('click', () => {
      // harvest current tab fields into pending
      const g = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
      if (g('svName') != null) pending.name = g('svName');
      if (g('svCwd') != null) pending.cwd = g('svCwd');
      if (g('svTheme') != null) pending.theme = g('svTheme');
      if (g('svFont') != null) pending.fontSize = parseFloat(g('svFont'));
      if (g('svProvider') != null) pending.provider = g('svProvider');
      if (g('svModel') != null) pending.model = g('svModel');
      if (g('svThink') != null) pending.thinking = g('svThink');
      if (g('svTools') != null) pending.toolDisplay = g('svTools');
      if (g('svAutonomy') != null) pending.autonomy = g('svAutonomy');
      if (g('svCustom') != null) pending.customInstructions = g('svCustom');
      if (g('svTabSize') != null) pending.tabSize = parseInt(g('svTabSize'), 10);
      { const _n = document.getElementById('svNotifications'); if (_n) pending.notifications = _n.checked; const _sa = document.getElementById('svShowArchived'); if (_sa) pending.showArchivedChats = _sa.checked; }
      curTab = b.dataset.tab;
      $$('#setTabs .set-tab').forEach((x) => x.classList.toggle('active', x === b));
      renderTab();
    }));
    renderTab();
    const close = () => { modalRoot.innerHTML = ''; };
    $('#setCancel3').addEventListener('click', close);
    modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => { if (e.target.classList.contains('modal-backdrop')) close(); });
    $('#setSave3').addEventListener('click', () => {
      const g = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
      if (g('svName') != null) pending.name = g('svName');
      if (g('svCwd') != null) pending.cwd = g('svCwd');
      if (g('svTheme') != null) pending.theme = g('svTheme');
      if (g('svFont') != null) pending.fontSize = parseFloat(g('svFont'));
      if (g('svProvider') != null) pending.provider = g('svProvider');
      if (g('svModel') != null) pending.model = g('svModel');
      if (g('svThink') != null) pending.thinking = g('svThink');
      if (g('svTools') != null) pending.toolDisplay = g('svTools');
      if (g('svAutonomy') != null) pending.autonomy = g('svAutonomy');
      if (g('svCustom') != null) pending.customInstructions = g('svCustom');
      if (g('svTabSize') != null) pending.tabSize = parseInt(g('svTabSize'), 10);
      { const _n = document.getElementById('svNotifications'); if (_n) pending.notifications = _n.checked; const _sa = document.getElementById('svShowArchived'); if (_sa) pending.showArchivedChats = _sa.checked; }
      const d = desk();
      if (d && d.applySettingsPatch) d.applySettingsPatch({ ...settings(), name: pending.name, cwd: pending.cwd, provider: pending.provider, model: pending.model, theme: pending.theme, toolDisplay: pending.toolDisplay, autonomy: pending.autonomy, customInstructions: pending.customInstructions, notifications: pending.notifications, showArchivedChats: pending.showArchivedChats });
      else { // browser fallback: write settings directly
        try { const cur = settings(); localStorage.setItem('jcode-desktop-v1', JSON.stringify({ chats: (JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').chats || []), activeId: (JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').activeId || null), settings: { ...cur, name: pending.name, cwd: pending.cwd, provider: pending.provider, model: pending.model, theme: pending.theme, toolDisplay: pending.toolDisplay, autonomy: pending.autonomy, customInstructions: pending.customInstructions, notifications: pending.notifications, showArchivedChats: pending.showArchivedChats } })); } catch {}
      }
      if ('dockOpen' in pending && pending.dockOpen != null) P.dockOpen = pending.dockOpen;
      P.fontSize = pending.fontSize; P.wordWrap = pending.wordWrap; P.webSearch = pending.webSearch; P.thinking = pending.thinking; P.tabSize = [2, 4, 8].includes(pending.tabSize) ? pending.tabSize : 2;
      saveP();
      const ta = codeEl(); if (ta) { ta.style.fontSize = P.fontSize + 'px'; }
      const hl = $('#wsHl'); if (hl) hl.style.fontSize = P.fontSize + 'px';
      const gut = $('#wsGutter'); if (gut) gut.style.fontSize = P.fontSize + 'px';
      applyWrap();
      updateThemeIcon(); updateProjBtn(); fillChromeAvatar();
      if (pending.cwd && pending.cwd !== WS.cwd) { WS.cwd = pending.cwd; WS.tabs = []; WS.activeRel = null; if (P.mode === 'code') loadTree(true); }
      close(); toast('Settings saved');
    });
  }
  function fillChromeAvatar() { const av = $('#gnavAvatar'); if (av) av.textContent = ((settings().name || 'jcode agent').trim().charAt(0) || 'J').toUpperCase(); }

  /* ---------- global keys ---------- */
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#cmdkBack')) closePalette(); else openPalette(); return; }
    if (e.key === 'Escape') { closePalette(); }
  }, true);

  /* ---------- boot ---------- */
  function boot() {
    fillChrome();
    decorateComposer();
    applyPanelW();
    const ta = codeEl(); if (ta) ta.style.fontSize = P.fontSize + 'px';
    const hl = $('#wsHl'); if (hl) hl.style.fontSize = P.fontSize + 'px';
    const gut = $('#wsGutter'); if (gut) gut.style.fontSize = P.fontSize + 'px';
    applyWrap();
    WS.cwd = getCwd();
    renderPreviewBar(); renderCanvasFoot(); applyDevice(WS.preview.device || P.device || 'desktop'); renderAgentEmpty(); updateAgentSend();
    if (P.dockOpen) setDock(P.dockTab === 'git' ? 'git' : 'terminal');
    else { const dock0 = $('#wsDock'); if (dock0) dock0.classList.add('hidden'); }
    $('#canvasIc').innerHTML = IC.monitor;
    $('#cvRefresh').innerHTML = IC.refresh + '<span>Reload</span>';
    $('#cvOpen').innerHTML = IC.external + '<span>Open</span>';
    $('#cvToggle').innerHTML = IC.x;
    $('#cvRefresh').addEventListener('click', () => { const f = $('#prevFrame'); if (f && WS.preview.url) { try { f.contentWindow.location.reload(); } catch { const u = WS.preview.url; f.src = u; } toast('Canvas reloaded'); } else startPreview(true); });
    $('#cvOpen').addEventListener('click', () => { if (WS.preview.url) { if (hasBridge()) api().openExternal(WS.preview.url); else window.open(WS.preview.url, '_blank'); } else toast('Run the canvas first'); });
    $('#cvToggle').addEventListener('click', () => toggleCanvas(false));
    $('#cvViewCode2')?.addEventListener('click', () => toggleCanvas(false));
    $('#cvViewPreview2')?.addEventListener('click', () => { toggleCanvas(true); if (!WS.preview.running && !WS.preview.starting) startPreview(false); });
    const cv0 = $('#wsCanvas'); if (cv0) { cv0.classList.add('gone'); const rz = $('#wsResizeC'); if (rz) rz.style.display = 'none'; } P.canvasOpen = false; /* Gemini-style: canvas only appears for visual output */
    document.getElementById('codeRoot')?.classList.remove('cv-preview-mode');
    // observe agent-ready status dot to mirror into gnav
    new MutationObserver(() => updateNavStatus(WS.agent.busy)).observe($('#statusDot') || document.body, { attributes: true, attributeFilter: ['class'] });
    setMode(window.__jcodeLaunchNewChat ? 'chat' : (P.mode === 'code' ? 'code' : 'chat'));
    // poll settings avatar/name changes made by legacy settings modal
    setInterval(() => { fillChromeAvatar(); updateProjBtn(); }, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__wsV3 = { setMode, openPalette, openSettings: openSettingsV3, WS, P, toggleCanvas, startPreview, stopPreview, applyDevice };
})();
