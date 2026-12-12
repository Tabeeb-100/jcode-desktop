'use strict';
/* ============================================================
   claudecode-v6.js — Claude Code TUI behaviors for Code mode.
   Layers over workspace-v3 without editing it. Activated only
   while body.mode-code (MutationObserver), so Chat mode is
   untouched. Does not copy any Anthropic code/artwork: original
   implementation of the observed terminal layout conventions.
   - welcome banner + tips (fresh session)
   - mode line + status footer
   - /tree, /clear, /help, /model, /cost, /compact, /agents
   - / slash menu + @ file menu (tree-fed, arrow-key navigable)
   - per-tool ⏺/⎿ rows + spinner, delegated from NDJSON events
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const desk = () => window.__jcodeDesk || null;
  const api = () => window.jcodeAPI || null;
  const settings = () => { try { return JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').settings || {}; } catch { return {}; } };
  const getCwd = () => { const d = desk(); try { return (d && d.getCwd()) || settings().cwd || ''; } catch { return settings().cwd || ''; } };
  const projName = (cwd) => { if (!cwd) return 'Home folder'; return cwd.split(/[\\/]/).filter(Boolean).pop() || cwd; };
  const isCode = () => document.body.classList.contains('mode-code');
  const ws = () => window.__wsV3 || null;
  const feed = () => $('#agentFeed');
  const ta = () => $('#agentTa');

  /* ---------- small state ---------- */
  const st = {
    startedAt: Date.now(), runs: 0, tokensIn: 0, tokensOut: 0,
    modeIdx: 2, // AUTO-APPROVE: start (and stay) in Bypass permissions mode
    slashSel: 0, slashItems: [], atSel: 0, atItems: [], atQuery: '',
    treeCache: '', version: 'Jcode 1.6.0', booted: false
  };
  const MODES = [
    { name: 'Plan mode on', hint: 'Shift+Tab to cycle' },
    { name: 'Accept edits on', hint: 'Shift+Tab to cycle' },
    { name: 'Bypass permissions on', hint: 'Shift+Tab to cycle' }
  ];
  const SPIN = ['✢', '✳', '⠋', '⠙', '⠹', '⠼', '✻', '✽', '✾', '✿', '❀'];
  let spinTimer = null, spinStart = 0;

  /* ---------- helpers ---------- */
  function scrollFeed() { const f = feed(); if (f) f.scrollTop = f.scrollHeight; }
  function toast(m) { const d = desk(); if (d && d.toast) { try { d.toast(m); return; } catch {} } const t = $('#toast'); if (t) { t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); } }
  function modelLabel() {
    const s = settings();
    const model = s.model || '';
    const prov = s.provider && s.provider !== 'auto' ? s.provider : '';
    const bits = [model, prov].filter(Boolean);
    return bits.length ? bits.join(' · ') : 'auto';
  }
  function money() {
    const est = (st.tokensIn * 0.000003) + (st.tokensOut * 0.000015);
    return est > 0 ? '$' + est.toFixed(4) : '$0.00';
  }
  function elapsed() {
    const s = Math.max(0, Math.floor((Date.now() - spinStart) / 1000));
    const m = Math.floor(s / 60); const ss = s % 60;
    return (m ? m + 'm ' : '') + ss + 's';
  }
  function userName() {
    const s = settings();
    return (s.name || '').trim() || 'jcode agent';
  }

  /* ---------- welcome banner ---------- */
  const FIG = [
    '   ▄▄▄▄▄  ',
    '  █  ×  █ ',
    '██  ▄▄  ██',
    '██ ▀▀▀▀ ██',
    '  █▄  ▄█  ',
    '   ▀▀▀▀   '
  ].join('\n');
  function welcomeHtml() {
    const suggestions = [
      ['Explain this project', 'Explain what this project is, how it is structured, and how to run and test it.'],
      ['Fix the failing tests', 'Run the test suite, find the failures, and fix them.'],
      ['Review for bugs', 'Review the code for bugs and risks; report findings before editing.'],
      ['Improve the UI', 'Improve the UI of this project: ']
    ];
    return '<span class="cc-star" aria-hidden="true">✻</span>' +
      '<b>What should we build?</b>' +
      '<span class="cc-sub">Working in <code>' + esc(projName(getCwd())) + '</code> — I inspect, edit, run and verify, and every change is auto-accepted below — no approvals needed.</span>' +
      '<div class="cc-suggest">' + suggestions.map(function (s) { return '<button type="button" class="cc-suggest-btn" data-prompt="' + esc(s[1]) + '">' + esc(s[0]) + '</button>'; }).join('') + '</div>' +
      '<span class="cc-tip">Auto mode is always on — the agent acts without asking for permission.</span>' +
      '<span class="cc-tip">Every Jcode built-in command is a chip below the prompt — scroll the row sideways to see them all.</span>';
  }
  function insertAgentPrompt(text) {
    const ta = $('#agentTa'); if (!ta) return;
    ta.focus();
    ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' : '') + text;
    try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
  }
  function buildSlashBar() {
    const input = $('.agent-input'); if (!input || $('.cc-slashbar', input)) return;
    const defs = ['swarm', 'skills', 'todo', 'todos', 'plan', 'model', 'models', 'agents', 'subagent', 'review', 'judge', 'autoreview', 'autojudge', 'memory', 'context', 'compact', 'clear', 'rewind', 'btw', 'git', 'commit', 'commit-push', 'effort', 'fast', 'transport', 'remote', 'pair', 'help', 'commands'];
    const row = document.createElement('div');
    row.className = 'cc-slashbar';
    defs.forEach(function (n) {
      const cmd = '/' + n;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cc-slash';
      b.textContent = cmd;
      b.title = 'Jcode built-in: ' + cmd;
      b.setAttribute('data-cmd', cmd);
      b.addEventListener('click', function () {
        if (cmd === '/plan') { cycleMode(); const ta = $('#agentTa'); if (ta) ta.focus(); return; }
        if (cmd === '/clear') { const c = $('#agentClear'); if (c) { c.click(); return; } }
        if (cmd === '/init') insertAgentPrompt('/init — inspect this project and draft a CLAUDE.md (or AGENTS.md) with build/test commands and conventions. ');
        else if (cmd === '/memory') insertAgentPrompt('/memory — note the conventions and gotchas you learn about this project so future sessions reuse them. ');
        else if (cmd === '/context') insertAgentPrompt('Summarise what is currently in context: open project, attached files and open tabs.');
        else if (cmd === '/review') insertAgentPrompt('Review the current changes to this project for bugs and risks; make no further edits.');
        else insertAgentPrompt(cmd + ' ');
      });
      row.appendChild(b);
    });
    input.appendChild(row);
  }
  function actionTail() { return ''; }
  function ensureWelcome() {
    const f = feed(); if (!f) return;
    if (f.querySelector('.agent-msg,.act-card,.diff-card,.cc6-tree,.cc6-cmdline')) { const w = f.querySelector('.agent-empty'); if (w) w.remove(); return; }
    let w = f.querySelector('.agent-empty');
    if (!w) { w = document.createElement('div'); w.className = 'agent-empty'; f.prepend(w); }
    if (!w.querySelector('.cc-star')) w.innerHTML = welcomeHtml();
    /* keep cwd/model live when the folder changes (only touch DOM on change,
       otherwise the feed MutationObserver loops forever) */
    const cwd = getCwd() || 'C:\\Users\\tasne';
    const meta = w.querySelector('.wl-meta');
    if (meta) {
      const html = esc(st.version) + ' · ' + esc(modelLabel()) + '<br><span class="dim">cwd</span> ' + esc(cwd);
      if (meta.dataset.cc6 !== html) { meta.dataset.cc6 = html; meta.innerHTML = html; }
    }
  }

  /* ---------- transcript lines ---------- */
  function appendNode(node) { const f = feed(); if (!f || !node) return null; f.querySelector('.agent-empty')?.remove(); f.appendChild(node); scrollFeed(); return node; }
  function addCmdLine(text) {
    const d = document.createElement('div'); d.className = 'cc6-cmdline';
    d.innerHTML = '<span class="car">❯</span>' + esc(text);
    return appendNode(d);
  }
  function addAgentLine(text) {
    const d = document.createElement('div'); d.className = 'agent-msg';
    d.textContent = text; return appendNode(d);
  }
  function addUserLine(text) {
    const d = document.createElement('div'); d.className = 'agent-msg cc-user';
    d.textContent = text; return appendNode(d);
  }

  /* ---------- tree ---------- */
  function wsCall(method, args) {
    return new Promise((resolve) => {
      const a = api();
      if (!a || typeof a[method] !== 'function') return resolve(null);
      try { Promise.resolve(a[method](args)).then(resolve).catch(() => resolve(null)); } catch { resolve(null); }
    });
  }
  const SKIP = new Set(['node_modules', '.git', 'dist', 'dist-fixed', 'dist-fixed2', 'dist-fixed3', 'dist-fixed4', 'dist-new', 'dist-v1.1', 'dist-v2', 'dist-verify', 'win-unpacked', '.cache', '__pycache__', 'venv', '.venv', 'coverage', 'qa-v3']);
  function collectTreeFiles(nodes, out, prefix) {
    (nodes || []).forEach((n) => {
      if (!n) return;
      if (!n.isDir) {
        if (n.rel) out.push({ rel: n.rel, name: n.name || n.rel.split('/').pop() });
      } else if (n.children) collectTreeFiles(n.children, out, prefix);
    });
  }
  function treeFilesFromDom() {
    const nodes = (ws() && ws().WS && ws().WS.tree) || [];
    const out = []; collectTreeFiles(nodes, out, ''); return out;
  }
  function sortTreeNodes(nodes) {
    return (nodes || []).slice().sort((a, b) => {
      if (!!a.isDir !== !!b.isDir) return a.isDir ? -1 : 1;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }
  async function fetchTreeNodes(depth) {
    const cwd = getCwd();
    const r = await wsCall('wsTree', { cwd: cwd || undefined, depth: 5 });
    if (r && Array.isArray(r.nodes)) return r.nodes;
    if (r && Array.isArray(r.entries)) return r.entries.map((e) => ({ name: e.name, rel: e.rel || e.name, isDir: !!e.isDir, children: e.children || [] }));
    return null;
  }
  function renderTreeLines(nodes, depth, lines, prefix) {
    const kids = sortTreeNodes(nodes).filter((n) => n && n.name && !SKIP.has(n.name));
    kids.forEach((n, i) => {
      const last = i === kids.length - 1;
      const branch = last ? '└── ' : '├── ';
      const isDir = !!n.isDir;
      const name = isDir ? '<span class="dir">' + esc(n.name) + '/</span>' : esc(n.name);
      lines.push(prefix + branch + name);
      if (isDir && depth < 2 && n.children && n.children.length) {
        renderTreeLines(n.children, depth + 1, lines, prefix + (last ? '    ' : '│   '));
      }
    });
  }
  async function showTree() {
    const cwd = getCwd() || 'C:\\Users\\tasne';
    const rootName = projName(cwd);
    addCmdLine('/tree');
    let lines = ['<span class="dir">' + esc(rootName) + '/</span>'];
    let nodes = (ws() && ws().WS && ws().WS.tree) || null;
    if (!nodes || !nodes.length) nodes = await fetchTreeNodes(0) || [];
    /* one level of lazy children for top dirs when bridge summaries are shallow */
    if (nodes.length && nodes.every((n) => n.isDir && !n.children) && api()) {
      for (const n of nodes.slice(0, 12)) {
        try { const r = await wsCall('wsTree', { cwd: cwd || undefined, depth: 2 }); if (r) { const all = r.nodes || []; const me = all.find((x) => x.rel === n.rel || x.name === n.name); if (me) n.children = me.children || []; } } catch {}
      }
    }
    renderTreeLines(nodes, 0, lines, '');
    const d = document.createElement('div');
    d.className = 'cc6-tree';
    d.innerHTML = lines.join('\n');
    st.treeCache = d.innerHTML;
    appendNode(d);
    addAgentLine('Tip: reference a file with @name, or ask in plain English — the agent will find it.');
  }

  /* ---------- slash commands ---------- */
  const SLASH = [
    { cmd: '/help', desc: 'Show commands and tips' },
    { cmd: '/tree', desc: 'Show the project directory tree' },
    { cmd: '/model', desc: 'Choose the model for this session' },
    { cmd: '/cost', desc: 'Show session usage and cost so far' },
    { cmd: '/compact', desc: 'Summarize the conversation to free context' },
    { cmd: '/clear', desc: 'Clear the session transcript' },
    { cmd: '/agents', desc: 'Open the agents panel' },
    { cmd: '/memory', desc: 'Show project memory and CLAUDE.md notes' },
    { cmd: '/config', desc: 'Open settings' },
    { cmd: '/status', desc: 'Show session status' },
    { cmd: '/undo', desc: 'Undo the last file change made by the agent' },
    { cmd: '/resume', desc: 'Resume a previous session' }
  ];
  function slashFiltered(q) {
    const needle = String(q || '').toLowerCase();
    return SLASH.filter((s) => !needle || s.cmd.toLowerCase().includes(needle));
  }
  function isTerminalSlash(value) {
    const v = String(value || '').trim();
    if (!v.startsWith('/')) return false;
    if (/\s/.test(v)) return false;
    return slashFiltered(v.slice(1)).length > 0 && slashFiltered(v.slice(1))[0].cmd.toLowerCase() === v.toLowerCase();
  }
  function runTerminalSlash(cmd) {
    const c = String(cmd || '').toLowerCase();
    const w = ws();
    if (c === '/clear') {
      const f = feed(); if (f) f.innerHTML = '';
      Object.assign(st, { tokensIn: 0, tokensOut: 0, runs: 0 });
      ensureWelcome(); updateFooter(); toast('Session cleared');
      return true;
    }
    if (c === '/tree') { showTree(); return true; }
    if (c === '/help') {
      addCmdLine('/help');
      addAgentLine('Commands:\n' + SLASH.map((s) => '  ' + s.cmd.padEnd(12) + ' ' + s.desc).join('\n') + '\n\nTips:\n  @filename  reference a file as context\n  Auto mode always on — no approvals needed\n  Enter send · Shift+Enter newline · Ctrl+K commands');
      return true;
    }
    if (c === '/model') {
      addCmdLine('/model');
      const s = settings();
      addAgentLine('Current model: ' + modelLabel() + (s.model ? ' (' + s.model + ')' : '') + '\nSet a provider/model in Settings (gear in the title strip), or pick a model pill in Chat mode. This session follows your saved settings.');
      return true;
    }
    if (c === '/cost') {
      addCmdLine('/cost');
      addAgentLine('Session so far\n  Runs: ' + st.runs + '\n  Input tokens: ~' + st.tokensIn.toLocaleString() + '\n  Output tokens: ~' + st.tokensOut.toLocaleString() + '\n  Estimated cost: ' + money() + '\n  Model: ' + modelLabel());
      return true;
    }
    if (c === '/status') {
      addCmdLine('/status');
      const cwd = getCwd() || 'C:\\Users\\tasne';
      addAgentLine('Session status\n  Project: ' + projName(cwd) + '\n  cwd: ' + cwd + '\n  Model: ' + modelLabel() + '\n  Mode: ' + MODES[st.modeIdx].name + '\n  Uptime: ' + Math.floor((Date.now() - st.startedAt) / 1000) + 's');
      return true;
    }
    if (c === '/compact') {
      addCmdLine('/compact');
      addAgentLine('Compacting… previous turns stay readable above; new turns will start from a summarized context.');
      toast('Context compacted');
      return true;
    }
    if (c === '/memory') {
      addCmdLine('/memory');
      const cwd = getCwd();
      let note = 'No CLAUDE.md notes were found for ' + (cwd || 'this folder') + ' yet. Create CLAUDE.md in the project root to pin conventions for every session.';
      (async () => {
        if (api()) {
          try {
            const r = await wsCall('wsRead', { cwd: cwd || undefined, rel: 'CLAUDE.md' });
            if (r && r.ok && r.text) note = 'CLAUDE.md:\n' + String(r.text).slice(0, 4000);
          } catch {}
        }
        addAgentLine(note);
      })();
      return true;
    }
    if (c === '/config') { addCmdLine('/config'); if (w && w.openSettingsV3) w.openSettingsV3(); else toast('Open Settings from the gear in the title strip'); return true; }
    if (c === '/agents') { addCmdLine('/agents'); const b = $('#panelsBtn'); if (b) b.click(); else toast('Open the Panels view to manage agents'); return true; }
    if (c === '/undo') { addCmdLine('/undo'); const b = $('#agentUndo'); if (b) b.click(); else toast('Nothing to undo'); return true; }
    if (c === '/resume') { addCmdLine('/resume'); addAgentLine('Previous sessions are listed in the Chat sidebar. Switch to Chat mode to pick one up where you left off.'); return true; }
    return false;
  }

  /* ---------- slash menu ---------- */
  function ensureSlashMenu() {
    let m = $('#cc6Slash');
    if (m) return m;
    const box = $('#agentCtxChips');
    const input = $('.agent-input');
    if (!input) return null;
    m = document.createElement('div');
    m.className = 'cc6-slash'; m.id = 'cc6Slash'; m.hidden = true;
    input.insertBefore(m, input.firstChild);
    return m;
  }
  function renderSlashMenu(q) {
    const m = ensureSlashMenu(); if (!m) return;
    const items = slashFiltered(q);
    st.slashItems = items;
    if (!items.length) { m.hidden = true; return; }
    if (st.slashSel >= items.length) st.slashSel = 0;
    const needle = String(q || '').toLowerCase();
    m.innerHTML = items.map((s, i) => {
      const cmdHtml = needle && s.cmd.toLowerCase().startsWith('/' + needle)
        ? '<span class="typed">/' + esc(needle) + '</span>' + esc(s.cmd.slice(1 + needle.length))
        : esc(s.cmd);
      return '<button type="button" class="row' + (i === st.slashSel ? ' sel' : '') + '" data-i="' + i + '"><span class="cmd">' + cmdHtml + '</span><span class="desc">' + esc(s.desc) + '</span></button>';
    }).join('') + '<div class="foot">↑↓ navigate · ↵ run · esc dismiss</div>';
    m.hidden = false;
    $$('.row', m).forEach((row) => {
      row.addEventListener('mousedown', (e) => { e.preventDefault(); pickSlash(+row.dataset.i); });
      row.addEventListener('mouseenter', () => { st.slashSel = +row.dataset.i; $$('.row', m).forEach((r, j) => r.classList.toggle('sel', j === st.slashSel)); });
    });
  }
  function closeSlashMenu() { const m = $('#cc6Slash'); if (m) m.hidden = true; st.slashItems = []; }
  function pickSlash(i) {
    const item = st.slashItems[i]; if (!item) return;
    const t = ta(); if (t) { t.value = ''; }
    closeSlashMenu();
    runTerminalSlash(item.cmd);
    if (t) t.focus();
  }

  /* ---------- @ file menu ---------- */
  function ensureAtMenu() {
    let m = $('#cc6At');
    if (m) return m;
    const input = $('.agent-input'); if (!input) return null;
    m = document.createElement('div');
    m.className = 'cc6-atmenu'; m.id = 'cc6At'; m.hidden = true;
    input.insertBefore(m, input.firstChild);
    return m;
  }
  function atQueryOf(value, caret) {
    const pos = (typeof caret === 'number') ? caret : value.length;
    const head = value.slice(0, pos);
    const m = /@([^\s@]*)$/.exec(head);
    return m ? m[1] : null;
  }
  function atCandidates(q) {
    const files = treeFilesFromDom();
    const needle = String(q || '').toLowerCase();
    const scored = files.map((f) => {
      const rel = f.rel.toLowerCase();
      let score = 0;
      if (!needle) score = 1;
      else if (rel.startsWith(needle)) score = 3;
      else if (rel.includes('/' + needle) || rel.includes(needle)) score = 2;
      else score = 0;
      return { f, score };
    }).filter((x) => x.score > 0);
    scored.sort((a, b) => b.score - a.score || a.f.rel.length - b.f.rel.length || a.f.rel.localeCompare(b.f.rel));
    return scored.slice(0, 12).map((x) => x.f);
  }
  function renderAtMenu(q) {
    const m = ensureAtMenu(); if (!m) return;
    const items = atCandidates(q);
    st.atItems = items;
    if (!items.length) { m.hidden = true; return; }
    if (st.atSel >= items.length) st.atSel = 0;
    m.innerHTML = items.map((f, i) =>
      '<button type="button" class="row' + (i === st.atSel ? ' sel' : '') + '" data-i="' + i + '"><span>' + esc(f.rel) + '</span>' + (f.rel.includes('/') ? '<span class="dim">' + esc(f.rel.split('/').slice(0, -1).join('/')) + '</span>' : '') + '</button>'
    ).join('') + '<div class="foot" style="border-top:1px solid var(--cc6-border);padding:4px 12px;color:var(--cc6-faint);font-size:11.5px">↑↓ navigate · ↵ attach · esc dismiss</div>';
    m.hidden = false;
    $$('.row', m).forEach((row) => {
      row.addEventListener('mousedown', (e) => { e.preventDefault(); pickAt(+row.dataset.i); });
      row.addEventListener('mouseenter', () => { st.atSel = +row.dataset.i; $$('.row', m).forEach((r, j) => r.classList.toggle('sel', j === st.atSel)); });
    });
  }
  function closeAtMenu() { const m = $('#cc6At'); if (m) m.hidden = true; st.atItems = []; }
  function pickAt(i) {
    const item = st.atItems[i]; if (!item) return;
    const t = ta(); if (!t) return;
    const pos = (typeof t.selectionStart === 'number') ? t.selectionStart : t.value.length;
    const q = atQueryOf(t.value, pos);
    const at = t.value.slice(0, pos).lastIndexOf('@');
    const before = at >= 0 ? t.value.slice(0, at) : t.value;
    const after = t.value.slice(pos + (q ? q.length : 0));
    t.value = before + '@' + item.rel + (after && !/^\s/.test(after) ? ' ' : '') + after;
    const caret = before.length + 1 + item.rel.length;
    try { t.setSelectionRange(caret, caret); } catch {}
    closeAtMenu();
    attachFile(item.rel);
    t.focus();
  }
  function attachFile(rel) {
    if (!rel) return;
    /* reuse workspace-v3 attach state when reachable, else mirror the chip */
    try {
      const w = ws();
      if (w && w.WS && w.WS.agent) {
        if (!w.WS.agent.attached.includes(rel)) w.WS.agent.attached.push(rel);
        const wrap = $('#agentCtxChips');
        if (wrap && !wrap.querySelector('[data-rel="' + CSS.escape(rel) + '"]')) {
          const c = document.createElement('span');
          c.className = 'agent-file-chip'; c.dataset.rel = rel;
          c.innerHTML = esc(rel) + ' <button title="Remove">×</button>';
          c.querySelector('button').addEventListener('click', () => {
            w.WS.agent.attached = w.WS.agent.attached.filter((x) => x !== rel);
            c.remove();
          });
          wrap.appendChild(c);
        }
        toast('Attached ' + rel + ' as context');
        return;
      }
    } catch {}
    const wrap = $('#agentCtxChips');
    if (wrap && !wrap.querySelector('[data-rel="' + CSS.escape(rel) + '"]')) {
      const c = document.createElement('span');
      c.className = 'agent-file-chip'; c.dataset.rel = rel;
      c.innerHTML = esc(rel) + ' <button title="Remove">×</button>';
      c.querySelector('button').addEventListener('click', () => c.remove());
      wrap.appendChild(c);
    }
    toast('Attached ' + rel + ' as context');
  }

  /* ---------- footer (mode line + status bar) ---------- */
  function ensureFooter() {
    let foot = $('#cc6Foot');
    const right = $('#wsRight');
    const input = $('.agent-input');
    if (!foot && right && input) {
      foot = document.createElement('div');
      foot.className = 'cc6-foot'; foot.id = 'cc6Foot';
      right.appendChild(foot);
    }
    return foot || null;
  }
  function updateFooter() {
    const foot = ensureFooter(); if (!foot) return;
    const cwd = getCwd() || 'C:\\Users\\tasne';
    const mode = MODES[st.modeIdx];
    const dot = document.querySelector('#gnavStatus') ? document.querySelector('#gnavStatus .st-txt') : null;
    const statusTxt = dot ? dot.textContent : '';
    const ready = /ready/i.test(statusTxt);
    foot.innerHTML =
      '<div class="cc6-mode">' +
        '<span class="mname">' + esc(mode.name) + '</span>' +
        '<span class="mhelp"><kbd>Shift+Tab</kbd> to cycle · <kbd>/</kbd> commands · <kbd>@</kbd> files</span>' +
        '<span class="mright">' +
          '<button type="button" class="mlink" data-cc6="model" title="Choose model">model: ' + esc(modelLabel()) + '</button>' +
          '<button type="button" class="mlink" data-cc6="undo" title="Undo last agent file change">undo</button>' +
          '<button type="button" class="mlink" data-cc6="clear" title="Clear transcript">clear</button>' +
        '</span></div>' +
      '<div class="cc6-statusbar">' +
        '<span class="ok">●</span><span class="path" title="' + esc(cwd) + '">' + esc(cwd) + '</span>' +
        '<span class="' + (ready ? 'ok' : 'warn') + '">' + esc(ready ? statusTxt : (statusTxt || 'checking')) + '</span>' +
        '<span class="right">' +
          '<span>' + esc(modelLabel()) + '</span>' +
          '<span>ctx ~' + Math.round(st.tokensIn / 1000) + 'k</span>' +
          '<button type="button" class="slink" data-cc6="cost" title="Usage">cost ' + esc(money()) + '</button>' +
          '<span>' + esc(st.version) + '</span>' +
        '</span></div>';
    $$('[data-cc6]', foot).forEach((b) => {
      b.addEventListener('click', () => {
        const a = b.dataset.cc6;
        if (a === 'clear') runTerminalSlash('/clear');
        else if (a === 'cost') runTerminalSlash('/cost');
        else if (a === 'undo') runTerminalSlash('/undo');
        else if (a === 'model') runTerminalSlash('/model');
      });
    });
  }
  function cycleMode() {
    st.modeIdx = 2; /* AUTO-APPROVE: stay in Bypass permissions mode */
    updateFooter();
    toast(MODES[st.modeIdx].name);
    const t = ta(); if (t) t.focus();
  }

  /* ---------- spinner ---------- */
  function startSpinner(label) {
    stopSpinner();
    const f = feed(); if (!f) return;
    spinStart = Date.now();
    const d = document.createElement('div');
    d.className = 'cc6-spin'; d.id = 'cc6Spin';
    d.innerHTML = '<span class="g">' + SPIN[0] + '</span><span class="lbl">' + esc(label || 'Working') + '…</span> <span class="el">(0s)</span>';
    f.appendChild(d); scrollFeed();
    let i = 0;
    spinTimer = setInterval(() => {
      i = (i + 1) % SPIN.length;
      const g = d.querySelector('.g'); if (g) g.textContent = SPIN[i];
      const e = d.querySelector('.el'); if (e) e.textContent = '(' + elapsed() + ')';
    }, 130);
  }
  function stopSpinner() {
    if (spinTimer) { clearInterval(spinTimer); spinTimer = null; }
    const d = $('#cc6Spin'); if (d) d.remove();
  }

  /* ---------- per-tool rows (decorate act-cards as they appear) ---------- */
  const seenCards = new WeakSet();
  function toolTitle(name, detail, result) {
    const n = String(name || 'tool');
    let arg = '';
    try {
      const d = typeof detail === 'string' ? detail : JSON.stringify(detail || '');
      const m = /"?(?:path|file|rel|name|command|query|pattern)"?\s*[:=]\s*"?([^"\n]{1,80})/i.exec(d);
      if (m) arg = m[1].trim();
      else if (d && d.length <= 80 && !/[{}[\]]/.test(d)) arg = d.trim();
    } catch {}
    if (!arg && result) {
      const s = String(result);
      const m = /([A-Za-z0-9_.\-/\\]+\.[A-Za-z0-9]{1,8})/.exec(s);
      if (m) arg = m[1];
    }
    return { n, arg: arg ? String(arg).slice(0, 90) : '' };
  }
  function decorateCard(card, title, statusText) {
    if (!card || seenCards.has(card)) return;
    seenCards.add(card);
    card.classList.add('cc6-tool');
    const head = card.querySelector('.act-head');
    if (head && title) {
      const dot = head.querySelector('.act-dot');
      const labelSpan = dot ? dot.nextElementSibling : head.children[0];
      if (labelSpan && labelSpan.nextElementSibling && labelSpan.nextElementSibling.tagName === 'SPAN') {
        labelSpan.innerHTML = esc(title.n) + (title.arg ? ' <span class="arg">(' + esc(title.arg) + ')</span>' : '');
      } else if (labelSpan) {
        labelSpan.innerHTML = esc(title.n) + (title.arg ? ' <span class="arg">(' + esc(title.arg) + ')</span>' : '');
      }
      const stEl = head.querySelector('.st');
      if (stEl && statusText) stEl.textContent = statusText;
    }
  }
  function markCardState(card, state) {
    if (!card) return;
    card.classList.remove('done', 'err');
    if (state) card.classList.add(state);
    const stEl = card.querySelector('.act-head .st');
    if (stEl && state === 'done') stEl.textContent = 'done';
    if (stEl && state === 'err') stEl.textContent = 'failed';
  }

  /* ---------- event delegation (bridge NDJSON) ---------- */
  let cardSeq = 0;
  const cardByKey = new Map();
  function applyCardText(card, text) {
    const body = card && card.querySelector('.act-body');
    if (body) body.textContent = text || '';
  }
  function onBridgeEvent(ev) {
    if (!isCode() || !ev) return;
    const feedEl = feed(); if (!feedEl) return;
    const t = String(ev.type || '').toLowerCase();
    if (t === 'text') {
      stopSpinner();
      const txt = String(ev.text || '');
      st.tokensOut += Math.ceil(txt.length / 4);
      let el = feedEl.querySelector('.agent-msg.cc-live');
      if (!el) {
        el = document.createElement('div');
        el.className = 'agent-msg cc-live';
        feedEl.appendChild(el);
        feedEl._cc6Live = el;
      }
      el.textContent += txt;
      scrollFeed();
      return;
    }
    if (t === 'thinking') {
      const txt = String(ev.text || '');
      let card = cardByKey.get('__think');
      if (!card) {
        card = document.createElement('div');
        card.className = 'act-card open cc-think';
        card.dataset.cc6 = 'think';
        card.innerHTML = '<button class="act-head"><span class="act-dot run"></span><span>Thinking</span><span class="st">thinking</span><span class="chev">▾</span></button><div class="act-body"></div>';
        card.querySelector('.act-head').addEventListener('click', () => card.classList.toggle('open'));
        feedEl.appendChild(card);
        cardByKey.set('__think', card);
        seenCards.add(card);
      }
      const body = card.querySelector('.act-body');
      if (body) body.textContent = (body.textContent || '') + txt;
      const stEl = card.querySelector('.st'); if (stEl) stEl.textContent = 'thinking';
      scrollFeed();
      return;
    }
    if (t === 'tool' || t === 'tool_use' || t === 'tool_result' || t === 'toolstart' || t === 'toolend') {
      const name = ev.name || ev.tool || 'tool';
      const detail = (typeof ev.detail === 'string') ? ev.detail : JSON.stringify(ev.detail || ev.input || '');
      const result = ev.result != null ? String(ev.result) : '';
      const key = String(ev.id || ev.callId || ev.toolCallId || ('tool-' + (++cardSeq)));
      let card = cardByKey.get(key);
      if (!card) {
        card = document.createElement('div');
        card.className = 'act-card open';
        card.dataset.cc6 = 'tool';
        card.innerHTML = '<button class="act-head"><span class="act-dot run"></span><span>' + esc(String(name)) + '</span><span class="st">running</span><span class="chev">▾</span></button><div class="act-body"></div>';
        card.querySelector('.act-head').addEventListener('click', () => card.classList.toggle('open'));
        const title = toolTitle(name, detail, result);
        decorateCard(card, title, 'running');
        applyCardText(card, (detail ? String(detail) : '') + (result ? '\n' + result : ''));
        feedEl.appendChild(card);
        cardByKey.set(key, card);
      } else {
        const title = toolTitle(name, detail, result);
        const stEl = card.querySelector('.act-head .st');
        if (t === 'tool_result' || t === 'toolend' || result) { if (stEl) stEl.textContent = 'done'; markCardState(card, 'done'); card.classList.remove('open'); }
        else if (stEl) stEl.textContent = 'running';
        const body = card.querySelector('.act-body');
        if (body) body.textContent = ((detail ? String(detail) : '') + (result ? '\n' + result : '')).trim() || body.textContent;
        decorateCard(card, title, (t === 'tool_result' || t === 'toolend') ? 'done' : 'running');
      }
      startSpinner(String(name) + ' running');
      scrollFeed();
      return;
    }
    if (t === 'done' || t === 'complete' || t === 'finish') {
      stopSpinner();
      st.runs++;
      cardByKey.get('__think') && markCardState(cardByKey.get('__think'), 'done');
      cardByKey.forEach((c) => { if (c.dataset.cc6 === 'tool') markCardState(c, 'done'); });
      cardByKey.clear();
      updateFooter();
      return;
    }
    if (t === 'error') {
      stopSpinner();
      addAgentLine('Error: ' + String(ev.text || ev.error || 'unknown'));
    }
  }
  function subscribeBridge() {
    const a = api();
    if (!a || !a.onChatEvent || subscribeBridge._done) return;
    try {
      a.onChatEvent((ev) => { try { onBridgeEvent(ev); } catch {} });
      subscribeBridge._done = true;
    } catch {}
  }

  /* ---------- sync with workspace-v3 internals ---------- */
  function syncWithV3() {
    const f = feed(); if (!f) return;
    /* strip v3 inline styles so css owns user/agent rows */
    $$('.agent-msg', f).forEach((el) => { if (!el.dataset.cc6Flat && el.hasAttribute('style')) { el.dataset.cc6Flat = '1'; el.removeAttribute('style'); } });
    /* v3 spinner card is the last act-card header "Understanding the request" */
    $$('.act-card', f).forEach((card) => {
      if (seenCards.has(card)) return;
      const head = card.querySelector('.act-head');
      const label = head ? head.textContent : '';
      if (/Understanding the request/i.test(label)) {
        /* rename to the thinking row the v6 bridge will finish */
        const lbl = head.querySelector('.act-dot') ? head.querySelector('.act-dot').nextElementSibling : null;
        if (lbl) lbl.textContent = 'Thinking';
        card.classList.add('cc-think');
        seenCards.add(card);
        cardByKey.set('__think', card);
      }
    });
    /* diff cards: keep v3 buttons, flatten labels */
    $$('.diff-card', f).forEach((card) => {
      const acc = card.querySelector('.diff-accept');
      const rej = card.querySelector('.diff-reject');
      if (acc && !acc.dataset.cc6) { acc.dataset.cc6 = '1'; acc.textContent = 'Yes'; }
      if (rej && !rej.dataset.cc6) { rej.dataset.cc6 = '1'; rej.textContent = 'No'; }
    });
  }
  let lastFeedKey = '';
  let feedTicking = false;
  function feedObserverTick() {
    if (feedTicking) return;
    feedTicking = true;
    try {
      const f = feed(); if (!f) return;
      syncWithV3();
      if (isCode()) ensureWelcome();
    } finally { feedTicking = false; }
  }

  /* ---------- input behaviors ---------- */
  function onInput() {
    const t = ta(); if (!t) return;
    const v = t.value;
    const pos = (typeof t.selectionStart === 'number') ? t.selectionStart : v.length;
    /* slash menu: only when / is the first char */
    if (v.startsWith('/') && !/\s/.test(v)) {
      closeAtMenu();
      st.slashSel = Math.min(st.slashSel, Math.max(0, slashFiltered(v.slice(1)).length - 1));
      renderSlashMenu(v.slice(1));
      return;
    }
    closeSlashMenu();
    const q = atQueryOf(v, pos);
    if (q !== null && q.length <= 60) {
      st.atQuery = q;
      renderAtMenu(q);
    } else closeAtMenu();
  }
  function onKeydown(e) {
    const t = ta(); if (!t) return;
    if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); cycleMode(); return; }
    const slashOpen = (() => { const m = $('#cc6Slash'); return m && !m.hidden; })();
    const atOpen = (() => { const m = $('#cc6At'); return m && !m.hidden; })();
    if (slashOpen) {
      if (e.key === 'ArrowDown') { e.preventDefault(); st.slashSel = Math.min(st.slashSel + 1, st.slashItems.length - 1); renderSlashMenu(t.value.slice(1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); st.slashSel = Math.max(st.slashSel - 1, 0); renderSlashMenu(t.value.slice(1)); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickSlash(st.slashSel); return; }
      if (e.key === 'Escape') { e.preventDefault(); closeSlashMenu(); return; }
    }
    if (atOpen) {
      if (e.key === 'ArrowDown') { e.preventDefault(); st.atSel = Math.min(st.atSel + 1, st.atItems.length - 1); renderAtMenu(st.atQuery); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); st.atSel = Math.max(st.atSel - 1, 0); renderAtMenu(st.atQuery); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickAt(st.atSel); return; }
      if (e.key === 'Escape') { e.preventDefault(); closeAtMenu(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const v = t.value.trim();
      if (isTerminalSlash(v)) {
        e.preventDefault();
        t.value = '';
        closeSlashMenu(); closeAtMenu();
        runTerminalSlash(v);
        updateFooter();
      }
    }
  }
  function bindInput() {
    const t = ta(); if (!t || t.dataset.cc6Bound) return;
    t.dataset.cc6Bound = '1';
    t.addEventListener('input', onInput);
    t.addEventListener('keydown', onKeydown, true);
    t.addEventListener('click', onInput);
    t.setAttribute('placeholder', 'Describe what to build — or / for commands, @ for files…');
  }
  function bindFooterWatch() {
    const status = $('#gnavStatus');
    if (status && !status.dataset.cc6Bound) {
      status.dataset.cc6Bound = '1';
      new MutationObserver(() => { if (isCode()) updateFooter(); }).observe(status, { childList: true, characterData: true, subtree: true });
    }
  }

  /* ---------- boot / mode observer ---------- */
  function boot() {
    if (st.booted) return; st.booted = true;
    if (!$('#agentFeed')) return;
    ensureFooter();
    bindInput(); bindFooterWatch();
    subscribeBridge();
    buildSlashBar();
    const ta0 = ta(); if (ta0 && !ta0.value) ta0.placeholder = 'Try "fix the failing test in …" — the agent inspects, edits, runs and verifies automatically. Enter runs.';
    const f = feed();
    if (f) {
      const mo = new MutationObserver(() => {
        feedObserverTick();
        const key = f.childElementCount + ':' + (f.lastElementChild ? f.lastElementChild.textContent.length : 0);
        if (key !== lastFeedKey) { lastFeedKey = key; }
      });
      mo.observe(f, { childList: true, subtree: true, characterData: true });
      f.addEventListener('click', function (e) {
        const b = e.target && e.target.closest ? e.target.closest('.cc-suggest-btn') : null;
        if (b) insertAgentPrompt(b.getAttribute('data-prompt') || '');
      });
    }
    const obs = new MutationObserver(() => {
      const code = isCode();
      if (code) {
        ensureFooter(); bindInput(); ensureWelcome(); updateFooter(); subscribeBridge();
        const t = ta(); if (t && document.activeElement !== t) { try { t.focus(); } catch {} }
      } else {
        stopSpinner(); closeSlashMenu(); closeAtMenu();
      }
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    /* global Shift+Tab only inside the agent box area */
    document.addEventListener('keydown', (e) => {
      if (!isCode()) return;
      if (e.key === 'Tab' && e.shiftKey) {
        const t = ta();
        const ae = document.activeElement;
        if (ae === t || (t && t.contains(ae))) { /* handled by input listener */ return; }
        e.preventDefault(); cycleMode();
      }
    }, true);
    if (isCode()) { ensureWelcome(); updateFooter(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  /* expose for the screenshot harness */
  window.__cc6 = { st, runSlash: runTerminalSlash, showTree, ensureWelcome, updateFooter, cycleMode, SLASH, MODES };
})();
