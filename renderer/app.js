'use strict';
/* ---------- tiny utils ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clampTitle = (t) => { const x = String(t || 'New chat').replace(/\s+/g, ' ').trim(); return x.length > 42 ? x.slice(0, 42) + '…' : x || 'New chat'; };

/* ---------- icons (inline SVG, Claude-style stroke) ---------- */
const I = {
  panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  terminal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 17 6-5-6-5M12 19h8"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.63.48 1.47.6 2.22.27L21 9.24"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14"/></svg>',
  square: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v13M7 8l5-5 5 5M5 13v7h14v-7"/></svg>',
  chevD: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z"/></svg>',
  paperclip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5.2A3 3 0 0 1 15 18a3 3 0 0 1-3-2 3 3 0 0 1-3 2 3 3 0 0 1-2-5.8A3 3 0 0 1 9 7a3 3 0 0 1 3-3zM12 4v16"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  monitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>',
  wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>',
};

/* ---------- tiny markdown (headings, lists, code, tables, quotes, links) ---------- */
function inlineMd(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function mdToHtml(src) {
  const lines = String(src || '').split(/\r?\n/);
  let html = '', inCode = false, codeBuf = [], list = null, codeLang = '';
  const codeBlockHtml = () => '<div class="codeblock"><div class="codeblock-head"><span class="codeblock-lang">' + esc(codeLang || 'code') + '</span><button type="button" class="codecopy-btn" data-code-copy>Copy</button></div><pre><code>' + esc(codeBuf.join('\n')) + '</code></pre></div>';
  const closeList = () => { if (list) { html += '</' + list + '>'; list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      if (!inCode) { closeList(); inCode = true; codeBuf = []; const rawLang = String(line.slice(3).trim().split(/\s+/)[0] || ''); codeLang = /^[A-Za-z0-9_+-]{1,20}$/.test(rawLang) ? rawLang : ''; }
      else { html += codeBlockHtml(); inCode = false; codeLang = ''; }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      closeList();
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      html += '<table><thead><tr>' + cells(line).map((c) => '<th>' + inlineMd(c) + '</th>').join('') + '</tr></thead><tbody>';
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { html += '<tr>' + cells(lines[i]).map((c) => '<td>' + inlineMd(c) + '</td>').join('') + '</tr>'; i++; }
      html += '</tbody></table>'; i--; continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) { closeList(); const n = h[1].length; html += '<h' + n + '>' + inlineMd(h[2]) + '</h' + n + '>'; continue; }
    const ul = line.match(/^\s*[-*+]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      const want = ul ? 'ul' : 'ol';
      if (list !== want) { closeList(); html += '<' + want + '>'; list = want; }
      html += '<li>' + inlineMd((ul || ol)[1]) + '</li>'; continue;
    }
    closeList();
    if (!line.trim()) continue;
    if (/^>\s?/.test(line)) { html += '<blockquote>' + inlineMd(line.replace(/^>\s?/, '')) + '</blockquote>'; continue; }
    if (/^---+$/.test(line.trim())) { html += '<hr>'; continue; }
    html += '<p>' + inlineMd(line) + '</p>';
  }
  if (inCode) html += codeBlockHtml();
  closeList();
  return html;
}

/* ---------- state ---------- */
const LS_KEY = 'jcode-desktop-v1';
let S = {
  chats: [], activeId: null,
  settings: { cwd: '', provider: 'auto', model: '', name: 'jcode agent', theme: 'system', toolDisplay: 'summary', autonomy: 'auto', customInstructions: '', notifications: true, showArchivedChats: false, sidebarCollapsed: false },
  skills: [], skillsInfo: null, skillsCwd: null,
  streaming: {}, // runId -> {chatId, assistantMsg}
};
let pendingQueue = []; // messages queued while streaming: {text, attachments}
let chatFindIdx = 0, chatFindMarks = [];
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify({ chats: S.chats, activeId: S.activeId, settings: S.settings })); } catch {} }
function load() {
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d) { S.chats = d.chats || []; S.activeId = d.activeId; S.settings = { ...S.settings, ...(d.settings || {}) }; } } catch {}
  /* Launched via the desktop shortcut (--new-chat): land on a fresh chat
     instead of resuming the previous active chat. Old chats stay in the
     sidebar. A still-blank active chat is reused so repeated clicks do not
     stack empty "New chat" entries. workspace-v3 reads __jcodeLaunchNewChat
     to also force Chat mode (not the previously used Code mode). */
  let launchNewChat = false;
  try { launchNewChat = !!window.jcodeAPI?.launchNewChat?.(); } catch {}
  window.__jcodeLaunchNewChat = launchNewChat;
  try { delete S.settings.demo; } catch {}
  try { if (S.settings.sidebarCollapsed) document.getElementById('app')?.classList?.add('sidebar-collapsed'); } catch {}
  const cur = S.chats.find((c) => c.id === S.activeId);
  if (launchNewChat) { if (!cur || (cur.messages || []).length) newChat(); }
  else if (!S.chats.length) newChat(false);
}
const chat = () => S.chats.find((c) => c.id === S.activeId) || null;
function newChat(persist = true) {
  const c = { id: uid(), title: 'New chat', sessionId: null, cwd: S.settings.cwd || '', created: Date.now(), messages: [] };
  S.chats.unshift(c); S.activeId = c.id;
  if (persist) save();
  return c;
}
/* Desktop-icon click while Jcode is already running (main forwards
   'app:new-chat'): switch to Chat mode on a fresh blank chat. */
function startFreshChat() {
  const cur = chat();
  if (!cur || (cur.messages || []).length) newChat();
  try { window.__wsV3?.setMode('chat'); } catch {}
  refresh();
  try { input.focus(); } catch {}
}

/* ---------- icons into static buttons ---------- */
function setIcon(sel, html, label) { const el = $(sel); if (el) el.innerHTML = label ? html + '<span>' + esc(label) + '</span>' : html; }
setIcon('#collapseBtn', I.panel); setIcon('#expandBtn', I.panel);
setIcon('#newChatBtn', I.plus, 'New chat');
setIcon('#navChats', I.chat, 'Chats'); setIcon('#navProjects', I.folder, 'Projects'); setIcon('#navTerminal', I.terminal, 'Terminal');
setIcon('#clearAllBtn', I.plus);
setIcon('#navSettings', I.gear, 'Settings');
setIcon('#winMin', I.minus); setIcon('#winMax', I.square); setIcon('#winClose', I.x);
setIcon('#attachBtn', I.folder, 'Folder');
setIcon('#moreBtn', I.dots);
setIcon('#micBtn', I.mic); setIcon('#liveBtn', I.wave);
setIcon('#sendBtn', I.arrowUp);
$('#sendBtn').title = 'Send (Enter)';

/* ---------- toast / menu / modal helpers ---------- */
let toastTimer = null;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
function closeMenus() { $('#menuRoot').innerHTML = ''; }
document.addEventListener('click', (e) => { if (!e.target.closest('.menu') && !e.target.closest('[data-menu-anchor]')) closeMenus(); });
function openMenu(anchor, html, alignRight = false) {
  closeMenus();
  const r = anchor.getBoundingClientRect();
  const m = document.createElement('div'); m.className = 'menu'; m.innerHTML = html;
  $('#menuRoot').appendChild(m);
  m.style.top = (r.bottom + 6) + 'px';
  m.style.left = alignRight ? Math.max(8, r.right - m.offsetWidth) + 'px' : r.left + 'px';
  if (r.bottom + m.offsetHeight > innerHeight - 8) m.style.top = Math.max(8, r.top - m.offsetHeight - 6) + 'px';
  return m;
}
function openModal(html) {
  $('#modalRoot').innerHTML = '<div class="modal-backdrop"><div class="modal">' + html + '</div></div>';
  $('#modalRoot').querySelector('.modal-backdrop').addEventListener('click', (e) => { if (e.target.classList.contains('modal-backdrop')) closeModal(); });
}
function closeModal() { $('#modalRoot').innerHTML = ''; }

/* ---------- rendering ---------- */
const scrollEl = $('#scroll'), innerEl = $('#scrollInner');
function stickBottom() { requestAnimationFrame(() => { scrollEl.scrollTop = scrollEl.scrollHeight; }); }
function ensureShowArchivedBtn() {
  const list = $('#convList'); if (!list || !list.parentElement) return null;
  let btn = document.getElementById('showArchivedBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'showArchivedBtn'; btn.className = 'show-archived-btn'; btn.type = 'button'; btn.textContent = 'Archived';
    list.parentElement.insertBefore(btn, list);
    btn.addEventListener('click', () => {
      S.settings.showArchivedChats = !S.settings.showArchivedChats;
      save(); renderSidebar();
      btn.classList.toggle('active', !!S.settings.showArchivedChats);
    });
  }
  btn.classList.toggle('active', !!S.settings.showArchivedChats);
  return btn;
}
function visibleChats() { return S.settings.showArchivedChats ? S.chats.slice() : S.chats.filter((c) => !c.archived); }
function archiveChat(id) {
  const c = S.chats.find((x) => x.id === id); if (!c) return;
  c.archived = true;
  if (S.activeId === id) {
    const next = visibleChats().find((x) => !x.archived);
    if (next) S.activeId = next.id; else newChat(false);
  }
  save(); refresh();
}
function unarchiveChat(id) {
  const c = S.chats.find((x) => x.id === id); if (!c) return;
  c.archived = false;
  save(); refresh();
}
function renderSidebar() {
  ensureShowArchivedBtn();
  const list = $('#convList'); list.innerHTML = '';
  const visible = visibleChats();
  if (!visible.length) { list.innerHTML = '<div style="padding:8px 10px;font-size:13px;color:var(--text-400)">' + (S.chats.length ? 'No visible chats' : 'No chats yet') + '</div>'; return; }
  for (const c of visible) {
    const b = document.createElement('button');
    b.className = 'conv-item' + (c.id === S.activeId ? ' active' : '') + (c.archived ? ' archived' : '');
    b.dataset.chatId = c.id;
    b.title = c.title || 'New chat';
    b.innerHTML = '<span class="t">' + esc(c.title) + '</span><span class="conv-archive-btn" title="' + (c.archived ? 'Unarchive chat' : 'Archive chat') + '">' + (c.archived ? '📤' : '📥') + '</span><span class="del" title="Delete chat">' + I.x + '</span>';
    b.querySelector('.t').addEventListener('click', () => switchChat(c.id));
    b.querySelector('.conv-archive-btn').addEventListener('click', (e) => { e.stopPropagation(); if (c.archived) unarchiveChat(c.id); else archiveChat(c.id); });
    b.querySelector('.del').addEventListener('click', (e) => { e.stopPropagation(); deleteChat(c.id); });
    list.appendChild(b);
  }
}
function toolDisplayMode() { return ['summary', 'hidden', 'full'].includes(S.settings.toolDisplay) ? S.settings.toolDisplay : 'summary'; }
function toolCardHtml(t) {
  const body = [t.detail ? 'Input:\n' + (typeof t.detail === 'string' ? t.detail : JSON.stringify(t.detail, null, 2)) : '', t.result ? 'Result:\n' + (typeof t.result === 'string' ? t.result : JSON.stringify(t.result, null, 2)) : ''].filter(Boolean).join('\n\n');
  const st = t.status === 'error' ? '<span class="dot-ok dot-err"></span>failed' : t.status === 'done' ? '<span class="dot-ok"></span>done' : '<span class="spin"></span>running';
  return '<div class="tool-card" data-tool="' + esc(t.name) + '"><div class="tool-head"><span class="tic">' + I.wrench + '</span><span class="nm">' + esc(t.name) + '</span><span class="st">' + st + '</span><span class="chev">' + I.chevD + '</span></div>' + (body ? '<div class="tool-body">' + esc(body) + '</div>' : '') + '</div>';
}
function toolsHtml(m) {
  const tools = m.tools || [];
  if (!tools.length) return '';
  const mode = toolDisplayMode();
  if (mode === 'hidden') return '';
  if (mode === 'full') return tools.map(toolCardHtml).join('');
  const running = tools.filter((t) => t.status !== 'done' && t.status !== 'error').length;
  const failed = tools.filter((t) => t.status === 'error').length;
  const last = tools[tools.length - 1];
  const bits = [];
  if (running) bits.push(running + ' running');
  if (failed) bits.push(failed + ' failed');
  const label = bits.length ? bits.join(' · ') : 'done';
  const open = m.streaming ? ' open' : '';
  return '<details class="tool-summary' + open + '"><summary>' + I.wrench + '<span>Tool activity · ' + tools.length + ' step' + (tools.length === 1 ? '' : 's') + ' · ' + esc(label) + '</span><span class="last">last: ' + esc(last.name || 'tool') + '</span></summary><div class="tool-list">' + tools.map(toolCardHtml).join('') + '</div></details>';
}
function msgHtml(m) {
  if (m.role === 'user') {
    let att = '';
    if (Array.isArray(m.attachments) && m.attachments.length) {
      att = '<div class="msg-atts">' + m.attachments.map((a) => {
        if (a.kind === 'image' && a.preview) return '<img class="msg-att-img" src="' + a.preview + '" alt="' + esc(a.name) + '" title="' + esc(a.path || a.name) + '">';
        if (a.kind === 'video' && a.preview) return '<video class="msg-att-vid" src="' + a.preview + '" controls preload="metadata" title="' + esc(a.path || a.name) + '"></video>';
        return '<span class="msg-att-chip" title="' + esc(a.path || a.name) + '">' + esc(a.kind || 'file') + ': ' + esc(a.name) + '</span>';
      }).join('') + '</div>';
    }
    return '<div class="row user"><div class="bubble-user">' + att + esc(m.text) + '</div></div>';
  }
  if (m.role === 'error') return '<div class="row"><div class="err-box">' + esc(m.text) + '</div></div>';
  let h = '<div class="row assistant"><div class="row-title">Jcode' + (m.streaming ? ' <span style="color:var(--clay-emph)">· streaming</span>' : '') + '</div>';
  if (m.thinking) h += '<details class="thinking"><summary>' + I.brain + 'Thinking</summary><div class="body">' + esc(m.thinking) + '</div></details>';
  h += toolsHtml(m);
  h += '<div class="prose">' + (m.text ? mdToHtml(m.text) : '<span class="typing"><i></i><i></i><i></i></span>') + '</div>';
  h += '<div class="msg-actions"><button class="act-btn" data-act="copy">' + I.copy + 'Copy</button><button class="act-btn" data-act="retry">' + I.retry + 'Retry</button></div></div>';
  return h;
}
function renderMessages() {
  const c = chat();
  $('#titleText').textContent = c ? c.title : 'New chat';
  if (!c || !c.messages.length) {
    innerEl.innerHTML =
      '<div class="empty"><img class="spark-img" src="logo.png" alt="Jcode logo"><h1>How can I help?</h1>' +
      '<p>Your Jcode agent — tools, files, and code — in a familiar chat window. Pick the folder it should work in, then type below.</p>' +
      '<div class="suggestions">' +
      sugg('Explore this project', 'Map the codebase', 'Walk through this repository and summarize the architecture and key files.') +
      sugg('Fix a bug', 'Debug something', 'Tell me what is broken and I will track it down, fix it, and verify the change.') +
      sugg('Write code', 'Build a feature', 'Describe what you want built and I will implement it end to end.') +
      sugg('Explain &amp; plan', 'Think it through', 'Give me a tricky problem and I will reason through approaches before coding.') +
      '</div></div>';
    innerEl.querySelectorAll('.sugg').forEach((el) => el.addEventListener('click', () => { $('#composerInput').value = el.dataset.prompt; autoGrow(); $('#composerInput').focus(); updateComposer(); }));
    return;
  }
  innerEl.innerHTML = c.messages.map(msgHtml).join('');
  wireMessageActions();
}
function sugg(b, t, prompt) { return '<button class="sugg" data-prompt="' + esc(prompt) + '"><b>' + b + '</b><span>' + t + '</span></button>'; }
function wireMessageActions() {
  innerEl.querySelectorAll('.tool-head').forEach((h) => h.addEventListener('click', () => h.parentElement.classList.toggle('open')));
  innerEl.querySelectorAll('[data-act="copy"]').forEach((b) => b.addEventListener('click', () => {
    const row = b.closest('.row'); const txt = row.querySelector('.prose')?.innerText || '';
    navigator.clipboard?.writeText(txt).then(() => toast('Copied to clipboard'));
  }));
  innerEl.querySelectorAll('[data-act="retry"]').forEach((b) => b.addEventListener('click', () => {
    const c = chat(); if (!c) return;
    const lastUser = [...c.messages].reverse().find((m) => m.role === 'user');
    if (lastUser && !isStreaming()) sendMessage(lastUser.text, true);
  }));
}
function refresh() { renderSidebar(); renderMessages(); updateChrome(); save(); }

/* ---------- code-block copy (delegated) ---------- */
scrollEl?.addEventListener('click', async (e) => {
  const btn = e.target.closest?.('[data-code-copy]'); if (!btn) return;
  const code = btn.closest('.codeblock')?.querySelector('pre code')?.textContent || '';
  try { await navigator.clipboard.writeText(code); }
  catch {
    const ta = document.createElement('textarea'); ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove();
  }
  toast('Code copied');
});

/* ---------- in-conversation find (Ctrl+F) ---------- */
let chatFindBar = null, chatFindInputEl = null, chatFindCountEl = null;
function clearChatFindMarks() {
  if (!innerEl) { chatFindMarks = []; return; }
  innerEl.querySelectorAll('mark.chat-find-hl').forEach((mk) => { mk.replaceWith(document.createTextNode(mk.textContent || '')); });
  innerEl.normalize();
  chatFindMarks = []; chatFindIdx = 0;
}
function paintChatFind() {
  chatFindMarks.forEach((mk, i) => mk.classList.toggle('on', i === chatFindIdx));
  if (chatFindCountEl) chatFindCountEl.textContent = chatFindMarks.length ? (chatFindIdx + 1) + '/' + chatFindMarks.length : '0/0';
  chatFindMarks[chatFindIdx]?.scrollIntoView({ block: 'center' });
}
function applyFind() {
  clearChatFindMarks();
  const q = chatFindInputEl?.value || '';
  if (!q) { if (chatFindCountEl) chatFindCountEl.textContent = '0/0'; return; }
  const lower = q.toLowerCase();
  const walker = document.createTreeWalker(innerEl, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue && n.nodeValue.toLowerCase().includes(lower) && !(n.parentElement?.closest?.('mark.chat-find-hl'))) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  const nodes = []; let n;
  while ((n = walker.nextNode())) nodes.push(n);
  for (const node of nodes) {
    const text = node.nodeValue; const low = text.toLowerCase();
    const frag = document.createDocumentFragment(); let idx = 0, pos;
    while ((pos = low.indexOf(lower, idx)) !== -1) {
      if (pos > idx) frag.appendChild(document.createTextNode(text.slice(idx, pos)));
      const mk = document.createElement('mark'); mk.className = 'chat-find-hl'; mk.textContent = text.slice(pos, pos + q.length);
      frag.appendChild(mk); chatFindMarks.push(mk); idx = pos + q.length;
    }
    if (idx < text.length) frag.appendChild(document.createTextNode(text.slice(idx)));
    node.parentNode?.replaceChild(frag, node);
  }
  chatFindIdx = 0; paintChatFind();
}
function stepFind(dir) {
  if (!chatFindMarks.length) return;
  chatFindIdx = (chatFindIdx + dir + chatFindMarks.length) % chatFindMarks.length;
  paintChatFind();
}
function ensureChatFindBar() {
  if (chatFindBar) return chatFindBar;
  const bar = document.createElement('div'); bar.className = 'chat-findbar'; bar.hidden = true;
  const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'chat-find-input'; inp.placeholder = 'Find in conversation'; inp.setAttribute('aria-label', 'Find in conversation');
  const cnt = document.createElement('span'); cnt.className = 'chat-find-count'; cnt.textContent = '0/0';
  const prev = document.createElement('button'); prev.type = 'button'; prev.className = 'chat-find-btn prev'; prev.title = 'Previous match'; prev.textContent = '↑';
  const next = document.createElement('button'); next.type = 'button'; next.className = 'chat-find-btn next'; next.title = 'Next match'; next.textContent = '↓';
  const close = document.createElement('button'); close.type = 'button'; close.className = 'chat-find-btn close'; close.title = 'Close find (Esc)'; close.textContent = '×';
  prev.addEventListener('click', () => stepFind(-1));
  next.addEventListener('click', () => stepFind(1));
  close.addEventListener('click', () => closeChatFind());
  inp.addEventListener('input', () => applyFind());
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeChatFind(); }
  });
  bar.append(inp, cnt, prev, next, close);
  (scrollEl?.parentElement || document.body).appendChild(bar);
  chatFindBar = bar; chatFindInputEl = inp; chatFindCountEl = cnt;
  return bar;
}
function closeChatFind() {
  clearChatFindMarks();
  if (chatFindCountEl) chatFindCountEl.textContent = '0/0';
  if (chatFindBar) chatFindBar.hidden = true;
  try { document.getElementById('composerInput')?.focus(); } catch {}
}
function openChatFind() {
  const bar = ensureChatFindBar();
  bar.hidden = false;
  applyFind();
  chatFindInputEl.focus(); chatFindInputEl.select();
}
document.addEventListener('keydown', (e) => {
  const isFind = ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f');
  if (isFind) {
    if (e.target?.closest?.('textarea.ws-code')) return;
    e.preventDefault(); openChatFind(); return;
  }
  if (e.key === 'Escape' && chatFindBar && !chatFindBar.hidden) { closeChatFind(); }
});

/* ---------- theme: light / dark / system ---------- */
const THEMES = ['light', 'dark', 'system'];
function resolvedTheme() {
  const m = S.settings.theme || 'system';
  return m === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : m;
}
function applyTheme(mode, notify = true) {
  const m = THEMES.includes(mode) ? mode : 'system';
  S.settings.theme = m;
  const dark = resolvedTheme() === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.title = 'Jcode';
  if (notify && window.jcodeAPI?.setTheme) window.jcodeAPI.setTheme({ mode: m, resolved: dark ? 'dark' : 'light' }).catch(() => {});
  updateThemeBtn();
}
function updateThemeBtn() {
  const b = $('#themeBtn'); if (!b) return;
  const m = S.settings.theme || 'system';
  const icon = m === 'dark' ? I.moon : m === 'light' ? I.sun : I.monitor;
  const label = m === 'dark' ? 'Dark' : m === 'light' ? 'Light' : 'System';
  b.innerHTML = icon;
  b.title = 'Appearance: ' + label + ' — click to change';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if ((S.settings.theme || 'system') === 'system') applyTheme('system'); });
function updateChrome() {
  const c = chat();
  const cwdLabel = c?.cwd || S.settings.cwd || '';
  const folderName = cwdLabel ? cwdLabel.split(/[\\/]/).filter(Boolean).pop() : 'Folder';
  const mp = S.settings.model || S.settings.provider || 'auto';
  $('#modelBtn').innerHTML = I.sparkles + '<span>' + esc(mp) + '</span><span class="chev">' + I.chevD + '</span>';
  $('#skillsBarBtn').innerHTML = I.sparkles + '<span>Skills' + (S.skills.length ? ' (' + S.skills.length + ')' : '') + '</span><span class="chev">' + I.chevD + '</span>';
  updateThemeBtn();
  $('#attachBtn').innerHTML = I.folder + '<span>' + esc(folderName) + '</span>';
  $('#attachBtn').title = cwdLabel ? cwdLabel : 'Choose working folder';
  $('#composerFoot').innerHTML = 'Enter sends · Shift+Enter new line · / for commands · Ctrl+K capabilities. ' + '<span class="cwd">' + esc(cwdLabel || '(home folder)') + '</span>';
  updateSendBtn();
  updateTokenPill();
}
function updateTokenPill() {
  const foot = $('#composerFoot'); if (!foot) return;
  let pill = document.getElementById('tokenUsage');
  const u = chat()?.lastUsage;
  if (!u || (u.inn == null && u.out == null && u.total == null)) { pill?.remove(); return; }
  if (!pill) { pill = document.createElement('span'); pill.id = 'tokenUsage'; pill.className = 'token-pill'; }
  const parts = [];
  if (u.inn != null) parts.push('↑' + u.inn);
  if (u.out != null) parts.push('↓' + u.out);
  if (!parts.length && u.total != null) parts.push('Σ' + u.total);
  pill.textContent = parts.join(' ');
  pill.title = 'Token usage (last response)';
  if (pill.parentElement !== foot) foot.appendChild(pill);
}
function isStreaming() { return Object.keys(S.streaming).length > 0; }
function updateSendBtn() {
  const b = $('#sendBtn'); const has = $('#composerInput').value.trim().length > 0 || pendingAttachments.length > 0;
  if (isStreaming()) { b.disabled = false; b.classList.add('stop'); b.innerHTML = I.stop; b.title = 'Stop generating'; }
  else { b.classList.remove('stop'); b.innerHTML = I.arrowUp; b.title = 'Send (Enter)'; b.disabled = !has; }
}
function updateComposer() { updateSendBtn(); }
function updateQueueChip() {
  const foot = $('#composerFoot'); const host = foot?.parentElement || foot; if (!host) return;
  let chip = host.querySelector('.queue-chip');
  if (!pendingQueue.length) { chip?.remove(); return; }
  if (!chip) {
    chip = document.createElement('div'); chip.className = 'queue-chip';
    const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'queue-chip-clear'; clear.textContent = 'Clear';
    clear.addEventListener('click', () => { pendingQueue.length = 0; updateQueueChip(); });
    chip.appendChild(clear); host.appendChild(chip);
  }
  const lbl = chip.querySelector('.queue-chip-label') || (() => { const s = document.createElement('span'); s.className = 'queue-chip-label'; chip.insertBefore(s, chip.firstChild); return s; })();
  lbl.textContent = '⏳ ' + pendingQueue.length + ' queued';
}
function queueCurrentComposer() {
  const text = input.value.trim();
  if (!text && !pendingAttachments.length) return false;
  pendingQueue.push({ text, attachments: pendingAttachments.slice() });
  input.value = ''; pendingAttachments = []; renderAttStrip(); autoGrow(); updateComposer();
  updateQueueChip();
  toast('Queued — will send when the current reply finishes');
  return true;
}

/* ---------- chat ops ---------- */
function switchChat(id) { S.activeId = id; refresh(); renderMessages(); stickBottom(); }
function deleteChat(id) {
  S.chats = S.chats.filter((c) => c.id !== id);
  if (!S.chats.length) newChat(false);
  if (S.activeId === id) S.activeId = S.chats[0].id;
  refresh();
}
function ensureChat() { let c = chat(); if (!c) c = newChat(); return c; }

function sendMessage(text, isRetry = false, attachments) {
  const atts = Array.isArray(attachments) ? attachments : (isRetry ? [] : pendingAttachments.slice());
  text = (text || '').trim();
  if (!text && !atts.length) return;
  if (!text) text = atts.some((a) => a.kind === 'image') ? 'Describe this image.' : atts.some((a) => a.kind === 'video') ? 'Describe this video.' : 'Review the attached file(s).';
  const c = ensureChat();
  if (!c.cwd && S.settings.cwd) c.cwd = S.settings.cwd;
  if (c.title === 'New chat' || !c.messages.length) c.title = clampTitle(text);
  if (!isRetry) c.messages.push({ role: 'user', text, attachments: atts.map((a) => ({ name: a.name, path: a.path, kind: a.kind, preview: a.preview || '' })) });
  const asst = { role: 'assistant', text: '', tools: [], thinking: '', streaming: true };
  c.messages.push(asst);
  const runId = uid();
  S.streaming[runId] = { chatId: c.id, msg: asst };
  refresh(); stickBottom();
  try { window.JStage?.onSend(text); } catch {}
  const api = window.jcodeAPI;
  if (!api) { asst.streaming = false; asst.role = 'error'; asst.text = 'Desktop bridge unavailable. Launch via "npm start" (Electron), not a plain browser.'; delete S.streaming[runId]; refresh(); return; }
  const prompt = buildAttachmentPrompt(text, atts);
  api.sendChat({ id: runId, message: prompt, cwd: c.cwd || undefined, sessionId: c.sessionId || undefined, provider: S.settings.provider, model: S.settings.model || undefined, autonomy: S.settings.autonomy || 'auto', customInstructions: S.settings.customInstructions || '' });
  if (!isRetry && attachments === undefined) { pendingAttachments = []; renderAttStrip(); }
}
function buildAttachmentPrompt(text, atts) {
  if (!atts || !atts.length) return text;
  const lines = atts.map((a) => {
    let s = '- [' + (a.kind || 'file') + '] ' + a.path;
    if (a.kind === 'image') s += ' (view this image with your read tool)';
    else if (a.kind === 'video') s += ' (video file: inspect frames/metadata with your tools, e.g. ffmpeg via bash)';
    else if (a.kind === 'audio') s += ' (audio file on disk)';
    else if (a.kind === 'pdf') s += ' (PDF on disk; read/extract its text with your tools)';
    return s;
  });
  let p = text + '\n\nAttached:\n' + lines.join('\n');
  for (const a of atts) {
    if (a.text) p += '\n\n--- ' + a.name + ' (' + a.path + ') ---\n' + a.text;
  }
  return p;
}

function extractUsage(data) {
  const out = { inn: undefined, out: undefined, total: undefined };
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 4) return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (out.inn === undefined && /input.*token|prompt.*token/i.test(k)) out.inn = v;
        else if (out.out === undefined && /output.*token|completion.*token/i.test(k)) out.out = v;
        else if (out.total === undefined && /total.*token/i.test(k)) out.total = v;
      }
      if (v && typeof v === 'object') walk(v, depth + 1);
    }
  };
  walk(data, 0);
  return (out.inn !== undefined || out.out !== undefined || out.total !== undefined) ? out : null;
}
function handleEvent(ev) {
  try { window.JStage?.onChatEvent(ev); } catch {}
  if (ev.type === 'usage') {
    const u = extractUsage(ev.data !== undefined ? ev.data : ev) || extractUsage(ev);
    if (u) {
      const streamC = S.streaming[ev.id] ? S.chats.find((x) => x.id === S.streaming[ev.id].chatId) : null;
      const c = streamC || chat();
      if (c) { c.lastUsage = { inn: u.inn, out: u.out, total: u.total }; save(); updateTokenPill(); }
    }
    if (!S.streaming[ev.id]) return;
  }
  const stream = S.streaming[ev.id];
  if (!stream) return;
  const m = stream.msg;
  if (ev.type === 'text') m.text += ev.text || '';
  else if (ev.type === 'tool') (m.tools = m.tools || []).push({ name: ev.name || 'tool', detail: ev.detail || '', result: ev.result || '', status: ev.status || 'running' });
  else if (ev.type === 'thinking') m.thinking = (m.thinking || '') + (ev.text || '');
  else if (ev.type === 'error') { m.role = 'error'; m.streaming = false; m.text = ev.text || 'Unknown error'; }
  else if (ev.type === 'stderr') { /* keep quiet unless nothing else arrives */ if (!m.text && !(m.tools || []).length) m.thinking = (m.thinking || '') + (ev.text || '') + '\n'; }
  else if (ev.type === 'raw') { const d = ev.data || {}; const sid = d.session_id || d.sessionId || d.session; if (sid) { const c = S.chats.find((x) => x.id === stream.chatId); if (c) c.sessionId = sid; } }
  else if (ev.type === 'done') {
    m.streaming = false;
    for (const t of (m.tools || [])) if (t.status === 'running') t.status = 'done';
    if (ev.code && ev.code !== 0 && !m.text && m.role !== 'error') { m.role = 'error'; m.text = 'jcode exited with code ' + ev.code + (m.thinking ? '\n\n' + m.thinking : ''); }
    if (!m.text && m.role === 'assistant' && !(m.tools || []).length) m.text = '(no output — check that jcode is logged in: run `jcode` in a terminal once)';
    delete S.streaming[ev.id];
    save();
    const queueWasEmpty = !pendingQueue.length;
    if (pendingQueue.length) {
      const next = pendingQueue.shift();
      updateQueueChip();
      sendMessage(next.text, false, next.attachments);
    } else {
      updateQueueChip();
    }
    if (queueWasEmpty && S.settings.notifications !== false) {
      try { const p = window.jcodeAPI?.notifyDone?.({ title: (chat()?.title || 'Jcode'), body: 'Response complete', enabled: true }); p?.catch?.(() => {}); } catch {}
    }
  }
  if (chat()?.id === stream.chatId) { renderMessages(); stickBottom(); }
  updateSendBtn();
  const c = S.chats.find((x) => x.id === stream.chatId);
  if (c && c.id === S.activeId) $('#titleText').textContent = c.title;
}

/* ---------- skills: same registry the terminal agent loads ---------- */
function slashName(s) { return '/' + s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
async function loadSkills(force = false) {
  const api = window.jcodeAPI; if (!api?.listSkills) return [];
  const c = chat(); const cwd = c?.cwd || S.settings.cwd || null;
  if (!force && S.skillsCwd === cwd && S.skills.length) return S.skills;
  try {
    const r = await api.listSkills(cwd || undefined);
    S.skills = r.skills || []; S.skillsInfo = r; S.skillsCwd = cwd;
    if (r.copied) toast('Synced ' + r.copied + ' skill(s) from ~/.config/opencode/skills');
    updateChrome();
  } catch { /* keep cache */ }
  return S.skills;
}
/* ---------- jcode built-in slash commands (terminal parity) ----------
   These ship inside jcode itself (REGISTERED_COMMANDS in the TUI), not as
   SKILL.md files. `jcode run` does not interpret them locally, so the desktop
   inserts the command text for the agent, exactly as typing it in a chat does.
   `kind: 'file'` entries below are the file skills; everything else here is built-in. */
const BUILTIN_COMMANDS = [
  { name: 'swarm', desc: 'Multi-agent swarm: spawn coordinate workers on todo lanes. `/swarm on|off|status`', insert: '/swarm ' },
  { name: 'skills', desc: 'List loaded global/project skills and endorsed recommendations', insert: '/skills ' },
  { name: 'todo', desc: 'Show the session todo plan', insert: '/todo ' },
  { name: 'todos', desc: 'Show the session todo plan', insert: '/todos ' },
  { name: 'plan', desc: 'Enter plan mode: reason through the approach before coding', insert: '/plan ' },
  { name: 'model', desc: 'Pick provider/model, or `/model refresh` to reload the catalog', insert: '/model ' },
  { name: 'models', desc: 'List available models', insert: '/models ' },
  { name: 'agents', desc: 'Subagent policies: swarm / review / judge / memory / ambient', insert: '/agents ' },
  { name: 'subagent', desc: 'Launch an independent subagent worker', insert: '/subagent ' },
  { name: 'review', desc: 'Independent swarm-worker review of recent work', insert: '/review ' },
  { name: 'judge', desc: 'Independent judge pass over recent work', insert: '/judge ' },
  { name: 'autoreview', desc: 'Toggle automatic review after turns', insert: '/autoreview ' },
  { name: 'autojudge', desc: 'Toggle automatic judge after turns', insert: '/autojudge ' },
  { name: 'memory', desc: 'Memory: on/off/status, or schedule extraction', insert: '/memory ' },
  { name: 'context', desc: 'Show assembled system prompt, tools, and token usage', insert: '/context ' },
  { name: 'compact', desc: 'Compact conversation history to save context', insert: '/compact ' },
  { name: 'clear', desc: 'Clear server conversation and client rendering state', insert: '/clear ' },
  { name: 'rewind', desc: 'Rewind to an earlier point in this session', insert: '/rewind ' },
  { name: 'btw', desc: 'Ask a side question in a child session without derailing the main thread', insert: '/btw ' },
  { name: 'git', desc: 'Git status via the agent host (`/git status`)', insert: '/git ' },
  { name: 'commit', desc: 'Agent commits current changes', insert: '/commit ' },
  { name: 'commit-push', desc: 'Agent commits and pushes current changes', insert: '/commit-push ' },
  { name: 'effort', desc: 'Set reasoning effort for this session', insert: '/effort ' },
  { name: 'fast', desc: 'Fast service tier on/off (or `/fast default`)', insert: '/fast ' },
  { name: 'transport', desc: 'Transport: auto / https / websocket', insert: '/transport ' },
  { name: 'remote', desc: 'Jcode Cloud/remote_vm pairing and config', insert: '/remote ' },
  { name: 'pair', desc: 'Generate a pairing code for iOS/web client', insert: '/pair ' },
  { name: 'help', desc: 'Jcode help and command topics', insert: '/help ' },
  { name: 'commands', desc: 'List all slash commands', insert: '/commands ' },
];
function builtinItemHtml(c) {
  return '<span style="min-width:0"><span class="skill-name">/' + esc(c.name) + '</span>' +
    '<span class="skill-desc">' + esc(c.desc) + '</span></span>';
}
function pickBuiltin(c) {
  input.value = c.insert;
  autoGrow(); updateComposer(); hideSlash(); input.focus();
  const end = input.value.length;
  try { input.setSelectionRange(end, end); } catch {}
  toast('/' + c.name + ' — add details and press Enter (sent to your jcode agent)');
}
function pickSkill(skill) {
  const sn = slashName(skill);
  input.value = sn + ' ';
  autoGrow(); updateComposer(); hideSlash(); input.focus();
  const end = input.value.length;
  try { input.setSelectionRange(end, end); } catch {}
  toast('Skill ' + sn + ' selected — describe your task and press Enter');
}
function skillItemHtml(s) {
  return '<span style="min-width:0"><span class="skill-name">' + esc(slashName(s)) + '</span>' +
    (s.description ? '<span class="skill-desc">' + esc(s.description) + '</span>' : '') + '</span>';
}
async function openSkillsMenu(anchor, alignRight = false) {
  anchor.setAttribute('data-menu-anchor', '1');
  const skills = await loadSkills(true);
  const info = S.skillsInfo;
  let html = '<div class="menu-head"><span>Skills & commands</span><span class="menu-sub">type / to search</span></div>';
  if (!skills.length) {
    html += '<div style="padding:10px 12px;font-size:13px;color:var(--text-500);max-width:360px;line-height:1.5">No file skills found yet.<br>Drop a folder with a <code>SKILL.md</code> into <code>~/.jcode/skills/</code> (global) or <code>./.jcode/skills/</code> (this project) — opencode skills in <code>~/.config/opencode/skills/</code> sync automatically.</div>';
  } else {
    html += '<div class="menu-label">Your skills</div>' + skills.map((s, i) => '<button class="menu-item" data-skill="' + i + '" title="' + esc(s.path) + '">' + I.sparkles + skillItemHtml(s) + '</button>').join('');
  }
  html += '<div class="menu-label" style="margin-top:4px">Jcode built-in</div>';
  html += BUILTIN_COMMANDS.map((c, i) => '<button class="menu-item" data-builtin="' + i + '">' + I.terminal + builtinItemHtml(c) + '</button>').join('');
  html += '<div class="menu-sep"></div><button class="menu-item" id="miSkillsReload">' + I.retry + 'Reload skills</button>';
  const m = openMenu(anchor, html, alignRight);
  m.style.maxHeight = 'calc(100vh - 120px)'; m.style.overflowY = 'auto'; m.classList.add('menu-wide');
  m.querySelectorAll('[data-skill]').forEach((b) => b.addEventListener('click', () => { closeMenus(); pickSkill(skills[+b.dataset.skill]); }));
  m.querySelectorAll('[data-builtin]').forEach((b) => b.addEventListener('click', () => { closeMenus(); pickBuiltin(BUILTIN_COMMANDS[+b.dataset.builtin]); }));
  m.querySelector('#miSkillsReload')?.addEventListener('click', async () => { closeMenus(); await loadSkills(true); toast(S.skills.length ? S.skills.length + ' skill(s) available' : 'No skills found'); });
}
$('#skillsBarBtn').addEventListener('click', function () { openSkillsMenu(this, false); });

/* ---------- slash autocomplete ---------- */
let slashIdx = 0, slashItems = [];
function slashQuery() {
  const v = input.value, pos = input.selectionStart ?? v.length;
  const before = v.slice(0, pos);
  const m = before.match(/(?:^|\s)\/([^\s/]*)$/);
  return m ? { q: m[1].toLowerCase(), start: pos - m[1].length - 1 } : null;
}
function hideSlash() { $('#slashPop')?.remove(); slashItems = []; }
function renderSlash() {
  hideSlash();
  const sq = slashQuery(); if (!sq) return;
  const fileHits = S.skills.filter((s) => (s.name + ' ' + slashName(s) + ' ' + (s.description || '')).toLowerCase().includes(sq.q)).map((s) => ({ kind: 'file', s }));
  const builtinHits = BUILTIN_COMMANDS.filter((c) => ('/' + c.name + ' ' + c.desc).toLowerCase().includes(sq.q)).map((c) => ({ kind: 'builtin', c }));
  slashItems = [...fileHits, ...builtinHits];
  if (!slashItems.length) return;
  slashIdx = Math.min(slashIdx, slashItems.length - 1);
  const pop = document.createElement('div'); pop.className = 'slash-pop'; pop.id = 'slashPop';
  let ph = '';
  if (fileHits.length) ph += '<div class="menu-label">Skills</div>' + fileHits.map((h) => '<button class="menu-item' + (slashItems[slashIdx] === h ? ' active' : '') + '" data-slash="' + slashItems.indexOf(h) + '">' + I.sparkles + skillItemHtml(h.s) + '</button>').join('');
  if (builtinHits.length) ph += '<div class="menu-label">Jcode built-in commands</div>' + builtinHits.map((h) => '<button class="menu-item' + (slashItems[slashIdx] === h ? ' active' : '') + '" data-slash="' + slashItems.indexOf(h) + '">' + I.terminal + builtinItemHtml(h.c) + '</button>').join('');
  pop.innerHTML = ph;
  document.body.appendChild(pop);
  const r = input.getBoundingClientRect();
  pop.style.left = Math.min(r.left, innerWidth - pop.offsetWidth - 8) + 'px';
  pop.style.bottom = (innerHeight - r.top + 6) + 'px';
  pop.querySelectorAll('[data-slash]').forEach((b) => b.addEventListener('mousedown', (e) => { e.preventDefault(); const it = slashItems[+b.dataset.slash]; if (!it) return; if (it.kind === 'builtin') pickBuiltin(it.c); else pickSkill(it.s); }));
}
const input = $('#composerInput');
function autoGrow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 640) + 'px'; }
input.addEventListener('input', () => { autoGrow(); updateComposer(); const sq = slashQuery(); if (sq && !S.skills.length && !BUILTIN_COMMANDS.length) loadSkills().then(renderSlash); else if (sq) { slashIdx = 0; renderSlash(); } else hideSlash(); });
input.addEventListener('click', () => { if (slashQuery()) renderSlash(); });
input.addEventListener('blur', () => setTimeout(hideSlash, 150));
input.addEventListener('keydown', (e) => {
  if ($('#slashPop') && slashItems.length) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      slashIdx = (slashIdx + (e.key === 'ArrowDown' ? 1 : -1) + slashItems.length) % slashItems.length;
      renderSlash(); return;
    }
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); const it = slashItems[slashIdx]; if (it) { if (it.kind === 'builtin') pickBuiltin(it.c); else pickSkill(it.s); } return; }
    if (e.key === 'Escape') { hideSlash(); return; }
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (isStreaming() && (input.value.trim() || pendingAttachments.length)) { queueCurrentComposer(); return; }
    onSend();
  }
});
function onSend() {
  if (isStreaming()) {
    pendingQueue.length = 0; updateQueueChip();
    for (const id of Object.keys(S.streaming)) window.jcodeAPI?.stopChat(id);
    for (const id of Object.keys(S.streaming)) { S.streaming[id].msg.streaming = false; }
    S.streaming = {}; renderMessages(); updateSendBtn(); return;
  }
  const t = input.value; if (!t.trim() && !pendingAttachments.length) return;
  input.value = ''; autoGrow(); updateComposer();
  sendMessage(t);
}
$('#sendBtn').addEventListener('click', onSend);

/* ---------- attachments: paste / drop / pick images, video, files ---------- */
let pendingAttachments = [];
const ATT_LIMIT = 25 * 1024 * 1024;
function attKindOf(fileOrName, mime) {
  const name = typeof fileOrName === 'string' ? fileOrName : ((fileOrName && fileOrName.name) || '');
  const type = mime || (fileOrName && fileOrName.type) || '';
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'].includes(ext)) return 'image';
  if (type.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'video';
  if (type.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (ext === 'pdf' || type === 'application/pdf') return 'pdf';
  return 'text';
}
function fmtSize(n) { if (!n && n !== 0) return ''; return n < 1024 ? n + ' B' : n < 1024 * 1024 ? Math.round(n / 102.4) / 10 + ' KB' : Math.round(n / 104857.6) / 10 + ' MB'; }
function renderAttStrip() {
  const strip = $('#attStrip'); if (!strip) return;
  strip.hidden = !pendingAttachments.length;
  strip.innerHTML = pendingAttachments.map((a, i) => {
    const thumb = a.kind === 'image' && a.preview ? '<img class="att-thumb" src="' + a.preview + '" alt="">' : a.kind === 'video' && a.preview ? '<video class="att-thumb" src="' + a.preview + '" muted preload="metadata"></video>' : '<span class="att-kind">' + esc(a.kind || 'file') + '</span>';
    return '<span class="att-chip" title="' + esc(a.path || a.name) + '">' + thumb + '<span class="att-name">' + esc(a.name) + '</span><span class="att-size">' + esc(fmtSize(a.size || 0)) + '</span><button type="button" class="att-x" data-att-x="' + i + '" aria-label="Remove">×</button></span>';
  }).join('');
  strip.querySelectorAll('[data-att-x]').forEach((b) => b.addEventListener('click', () => { pendingAttachments.splice(+b.dataset.attX, 1); renderAttStrip(); updateSendBtn(); }));
}
async function addFiles(fileList) {
  const files = [...(fileList || [])].filter(Boolean);
  if (!files.length) return;
  const api = window.jcodeAPI;
  const c = chat(); const cwd = (c && c.cwd) || S.settings.cwd || undefined;
  for (const f of files.slice(0, 10)) {
    if (f.size > ATT_LIMIT) { toast('Too large (max 25MB): ' + f.name); continue; }
    const kind = attKindOf(f);
    const preview = (kind === 'image' || kind === 'video') ? URL.createObjectURL(f) : '';
    if (api && api.saveAttachment) {
      try {
        const buf = new Uint8Array(await f.arrayBuffer());
        let bin = ''; const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        const r = await api.saveAttachment({ name: f.name || 'paste', mime: f.type || '', dataBase64: btoa(bin), cwd });
        if (r && r.ok) { pendingAttachments.push({ name: r.name, path: r.path, kind: r.kind, size: r.size, text: r.text || '', preview }); continue; }
        toast('Attach failed: ' + ((r && r.error) || 'unknown')); continue;
      } catch (e) { toast('Attach failed: ' + f.name); continue; }
    }
    pendingAttachments.push({ name: f.name, path: f.name, kind, size: f.size, text: '', preview });
  }
  renderAttStrip(); updateSendBtn();
  toast(pendingAttachments.length ? pendingAttachments.length + ' attachment(s) ready — press Enter to send' : 'No attachments added');
}
async function pickAndAttach() {
  const api = window.jcodeAPI;
  if (api && api.pickFiles) {
    const c = chat(); const cwd = (c && c.cwd) || S.settings.cwd || undefined;
    const picked = await api.pickFiles({ cwd, multiple: true }).catch(() => null);
    if (!picked || !picked.length) return;
    for (const p of picked) {
      if (!p.ok) { toast('Skipped ' + (p.name || 'file') + ': ' + (p.error || 'too large')); continue; }
      pendingAttachments.push({ name: p.name, path: p.path, kind: p.kind, size: p.size, text: p.text || '', preview: '' });
    }
    renderAttStrip(); updateSendBtn(); return;
  }
  $('#filePickInput')?.click();
}
$('#attachFileBtn')?.addEventListener('click', pickAndAttach);
$('#filePickInput')?.addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
input.addEventListener('paste', (e) => {
  const items = e.clipboardData ? [...e.clipboardData.items].filter((i) => i.kind === 'file') : [];
  if (!items.length) return;
  const files = items.map((i) => i.getAsFile()).filter(Boolean);
  if (files.length) { e.preventDefault(); addFiles(files); }
});
const composerBox = $('#composerBox');
window.__attachPickedFile = function (item) { if (!item) return; pendingAttachments.push({ name: item.name, path: item.path, kind: item.kind || attKindOf(item.name), size: item.size || 0, text: item.text || '', preview: '' }); renderAttStrip(); updateSendBtn(); };
if (composerBox) {
  composerBox.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); composerBox.classList.add('drag-over'); } });
  composerBox.addEventListener('dragleave', () => composerBox.classList.remove('drag-over'));
  composerBox.addEventListener('drop', (e) => { e.preventDefault(); composerBox.classList.remove('drag-over'); addFiles(e.dataTransfer ? e.dataTransfer.files : []); });
}

/* ---------- voice: dictate into composer + live (Jarvis) conversation ---------- */
let recog = null, micOn = false, liveOn = false;
function setMicUI(on) {
  micOn = on;
  const b = $('#micBtn');
  b.classList.toggle('recording', on);
  b.title = on ? 'Listening… click to stop' : 'Dictate — speak, text goes in the box';
}
function stopDictation() {
  try { recog?.stop(); } catch {}
  recog = null; setMicUI(false);
}
function startDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast('Starting jcode dictation — speak, then return here');
    const c = chat();
    window.jcodeAPI?.dictate(c?.cwd || S.settings.cwd || undefined).then(() => toast('Dictation launched — speak now, text types into the focused app')).catch(() => toast('Dictation unavailable — check your microphone'));
    return;
  }
  recog = new SR();
  recog.lang = navigator.language || 'en-US';
  recog.interimResults = true; recog.continuous = true;
  let base = input.value;
  recog.onstart = () => { setMicUI(true); toast('Listening… speak now'); };
  recog.onresult = (e) => {
    let interim = '', final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) final += r[0].transcript; else interim += r[0].transcript;
    }
    if (final) base = (base + (base && !base.endsWith(' ') ? ' ' : '') + final.trim());
    input.value = base + (interim ? ' ' + interim : '');
    autoGrow(); updateComposer();
  };
  recog.onerror = (e) => {
    setMicUI(false);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Microphone blocked — allow mic access for Jcode in Windows/microphone settings');
    else if (e.error === 'audio-capture') toast('No microphone found — plug one in and try again');
    else if (e.error !== 'aborted') toast('Dictation paused (' + e.error + ')');
  };
  recog.onend = () => { if (micOn) { try { recog.start(); } catch { setMicUI(false); } } };
  try { recog.start(); } catch { toast('Could not start the microphone'); }
}
$('#micBtn').addEventListener('click', () => { if (micOn) { stopDictation(); toast('Dictation stopped'); } else { input.focus(); startDictation(); } });
function setLiveUI(on) {
  liveOn = on;
  const b = $('#liveBtn');
  b.classList.toggle('recording', on);
  b.title = on ? 'Live voice on — click to stop' : 'Live voice conversation (Jarvis)';
}
$('#liveBtn').addEventListener('click', async () => {
  const api = window.jcodeAPI;
  if (!api?.liveVoice) { toast('Live voice needs the Electron app'); return; }
  if (liveOn) {
    try { await api.stopVoice('jarvis'); } catch {}
    setLiveUI(false); toast('Live voice stopped'); return;
  }
  const c = chat();
  try {
    await api.liveVoice(c?.cwd || S.settings.cwd || undefined);
    setLiveUI(true);
    toast('Live voice started — talk to Jcode, replies are spoken (close its window or click again to stop)');
  } catch { toast('Could not start live voice — run `jcode --jarvis` in a terminal to diagnose'); }
});

/* ---------- menus: model / folder / share / settings ---------- */
const PROVIDERS = ['auto', 'jcode', 'claude', 'openai', 'openai-api', 'openrouter', 'deepseek', 'groq', 'ollama', 'lmstudio', 'copilot', 'gemini', 'cursor', 'xai', 'mistral', 'togetherai', 'perplexity', 'zai'];
/* Model picker (not provider): picking a model sets Provider=Auto and lets
   the jcode CLI resolve the model to its provider (built-in or custom
   catalog entry such as the local Qwen4). */
const MODEL_PRESETS = [
  { label: 'Qwen4 35B Abliterated (Local)', model: 'qwen4-abliterated-iq2xs' },
  { label: 'Muse Ember 1.1 Free', model: 'meta/muse-ember-1.1:free' },
  { label: 'Kado', model: 'kado' },
];
$('#modelBtn').addEventListener('click', function () {
  this.setAttribute('data-menu-anchor', '1');
  const items = MODEL_PRESETS.map((mm) => '<button class="menu-item" data-m="' + esc(mm.model) + '">' + (S.settings.model === mm.model ? I.check : I.sparkles) + esc(mm.label) + '<span class="sub">' + esc(mm.model) + '</span></button>').join('');
  const m = openMenu(this, '<div class="menu-label">Model</div>' + items + '<div class="menu-sep"></div><button class="menu-item" id="miCustomModel">' + I.gear + 'Custom model…<span class="sub">' + esc(S.settings.model || 'default') + '</span></button>');
  m.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { S.settings.model = b.dataset.m; S.settings.provider = 'auto'; save(); updateChrome(); closeMenus(); toast('Model: ' + b.dataset.m); }));
  m.querySelector('#miCustomModel').addEventListener('click', () => { closeMenus(); openSettings(); });
});
async function pickFolderFlow() {
  const api = window.jcodeAPI; if (!api) { toast('Folder picker needs the Electron app'); return; }
  const p = await api.pickFolder();
  if (p) { const c = ensureChat(); c.cwd = p; S.settings.cwd = p; save(); updateChrome(); toast('Working in ' + p); }
}
$('#attachBtn').addEventListener('click', pickFolderFlow);
function openTerminalFlow() { const c = chat(); window.jcodeAPI?.openTerminal(c?.cwd || S.settings.cwd || undefined); toast('Opened jcode terminal'); }
function buildExportMarkdown() {
  const c = chat(); if (!c) return '';
  return '# ' + c.title + '\n\n' + c.messages.map((m) => (m.role === 'user' ? '## You\n\n' + m.text : m.role === 'error' ? '## Error\n\n' + m.text : '## Jcode\n\n' + m.text)).join('\n\n');
}
function exportChatFlow() {
  const c = chat(); if (!c || !c.messages.length) { toast('Nothing to export yet'); return; }
  const md = buildExportMarkdown();
  navigator.clipboard?.writeText(md).then(() => toast('Chat copied as Markdown'));
}
async function exportChatToFileFlow() {
  const c = chat(); if (!c || !c.messages.length) { toast('Nothing to export yet'); return; }
  const md = buildExportMarkdown();
  const base = String(c.title || 'chat').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) || 'chat';
  let r;
  try { r = await window.jcodeAPI?.exportSaveFile?.({ filename: base + '.md', content: md }); }
  catch (e) { toast('Export failed: ' + (e?.message || e)); return; }
  if (!r) { toast('Export unavailable in this host'); return; }
  if (r.canceled) return;
  if (r.ok) toast('Exported to ' + String(r.path || base + '.md').split(/[\\/]/).pop());
  else toast('Export failed: ' + (r.error || 'unknown error'));
}
$('#navTerminal').addEventListener('click', openTerminalFlow);
$('#moreBtn').addEventListener('click', function () {
  this.setAttribute('data-menu-anchor', '1');
  const c = chat(); const cwdLabel = c?.cwd || S.settings.cwd || '';
  const m = openMenu(this,
    '<button class="menu-item" id="miFolder">' + I.folder + 'Choose folder<span class="sub">' + esc(cwdLabel ? cwdLabel.split(/[\\/]/).filter(Boolean).pop() : 'home') + '</span></button>' +
    '<button class="menu-item" id="miExport">' + I.share + 'Export chat as Markdown</button>' +
    '<button class="menu-item" id="miExportFile">' + I.share + 'Export as .md file…</button>' +
    '<div class="menu-sep"></div>' +
    '<button class="menu-item" id="miSettings">' + I.gear + 'Settings</button>', true);
  m.querySelector('#miFolder').addEventListener('click', () => { closeMenus(); pickFolderFlow(); });
  m.querySelector('#miExport').addEventListener('click', () => { closeMenus(); exportChatFlow(); });
  m.querySelector('#miExportFile')?.addEventListener('click', () => { closeMenus(); exportChatToFileFlow(); });
  m.querySelector('#miSettings').addEventListener('click', () => { closeMenus(); openSettings(); });
});
$('#newChatBtn').addEventListener('click', () => { newChat(); refresh(); input.focus(); });
$('#navChats').addEventListener('click', () => { $('#convList').scrollTop = 0; input.focus(); });
$('#navProjects').addEventListener('click', pickFolderFlow);
$('#clearAllBtn').addEventListener('click', () => { S.chats = []; newChat(false); refresh(); toast('All chats deleted'); });
$('#collapseBtn').addEventListener('click', () => { $('#app').classList.add('sidebar-collapsed'); S.settings.sidebarCollapsed = true; save(); });
$('#expandBtn').addEventListener('click', () => { S.settings.sidebarCollapsed = $('#app').classList.toggle('sidebar-collapsed'); save(); });
$('#titleBtn').addEventListener('click', function () {
  const c = chat(); if (!c) return;
  this.setAttribute('data-menu-anchor', '1');
  const m = openMenu(this, '<div class="menu-label">Chat</div><button class="menu-item" id="miRename">' + I.chat + 'Rename chat</button><button class="menu-item" id="miArchive">' + I.chat + (c.archived ? 'Unarchive chat' : 'Archive chat') + '</button><button class="menu-item" id="miCopyId">' + I.copy + 'Copy session ID<span class="sub">' + (c.sessionId ? 'known' : '—') + '</span></button><div class="menu-sep"></div><button class="menu-item" id="miDelete">' + I.trash + 'Delete chat</button>');
  m.querySelector('#miRename').addEventListener('click', () => { closeMenus(); const t = prompt('Chat title', c.title); if (t) { c.title = clampTitle(t); refresh(); } });
  m.querySelector('#miArchive')?.addEventListener('click', () => { closeMenus(); if (c.archived) unarchiveChat(c.id); else archiveChat(c.id); });
  m.querySelector('#miCopyId').addEventListener('click', () => { closeMenus(); if (c.sessionId) navigator.clipboard?.writeText(c.sessionId).then(() => toast('Session ID copied')); else toast('No session ID captured yet — send one message first'); });
  m.querySelector('#miDelete').addEventListener('click', () => { closeMenus(); deleteChat(c.id); });
});
$('#userRow').addEventListener('click', () => openSettings());
$('#navSettings').addEventListener('click', () => openSettings());

/* ---------- settings modal ---------- */
function openSettings() {
  if (window.__wsV3 && window.__wsV3.openSettings) { window.__wsV3.openSettings(); return; } // unified settings UI (workspace-v3)
  const s = S.settings;
  openModal(
    '<h2>Settings</h2><p class="desc">Jcode Desktop talks to your local <code>jcode</code> agent (<code>jcode run --ndjson</code>).<br>Shortcuts: <kbd>Enter</kbd> send · <kbd>Shift</kbd>+<kbd>Enter</kbd> new line · <kbd>Ctrl</kbd>+<kbd>N</kbd> new chat</p>' +
    '<div class="field"><label>Display name</label><input type="text" id="setName" value="' + esc(s.name) + '"></div>' +
    '<div class="field"><label>Default working folder</label><input type="text" id="setCwd" value="' + esc(s.cwd) + '" placeholder="C:\\Users\\you\\project"><div class="hint">Used for new chats and tool calls. Leave empty for your home folder.</div></div>' +
    '<div class="field"><label>Provider</label><select id="setProvider">' + PROVIDERS.map((p) => '<option ' + (s.provider === p ? 'selected' : '') + ' value="' + p + '">' + p + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>Model override</label><input type="text" id="setModel" value="' + esc(s.model) + '" placeholder="e.g. claude-opus-4-6 (blank = provider default)"></div>' +
    '<div class="field"><label>Appearance</label><select id="setTheme">' + THEMES.map((t) => '<option ' + (s.theme === t ? 'selected' : '') + ' value="' + t + '">' + (t === 'dark' ? 'Dark' : t === 'light' ? 'Light' : 'System (follow Windows)') + '</option>').join('') + '</select><div class="hint">Dark uses the #1f1f1f surface. You can also use the theme button in the top bar.</div></div>' +
    '<div class="field"><label>Tool activity</label><select id="setToolDisplay">' +
    '<option value="summary"' + (toolDisplayMode() === 'summary' ? ' selected' : '') + '>Summary (one collapsed line per reply)</option>' +
    '<option value="hidden"' + (toolDisplayMode() === 'hidden' ? ' selected' : '') + '>Hidden (replies only)</option>' +
    '<option value="full"' + (toolDisplayMode() === 'full' ? ' selected' : '') + '>Full (every tool card, as before)</option></select>' +
    '<div class="hint">Summary keeps chats short: expand “Tool activity” on any reply to see every bash/read/write step.</div></div>' +
    '<div class="modal-actions"><button class="btn" id="setCancel">Cancel</button><button class="btn primary" id="setSave">Save</button></div>'
  );
  $('#setCancel').addEventListener('click', closeModal);
  $('#setSave').addEventListener('click', () => {
    S.settings.name = $('#setName').value.trim() || 'jcode agent';
    S.settings.cwd = $('#setCwd').value.trim();
    S.settings.provider = $('#setProvider').value;
    S.settings.model = $('#setModel').value.trim();
    S.settings.toolDisplay = $('#setToolDisplay').value;
    applyTheme($('#setTheme').value);
    $('#userName').textContent = S.settings.name;
    const c = chat(); if (c && !c.cwd) c.cwd = S.settings.cwd;
    save(); updateChrome(); renderMessages(); closeModal(); toast('Settings saved');
  });
}
$('#themeBtn').addEventListener('click', function () {
  this.setAttribute('data-menu-anchor', '1');
  const cur = S.settings.theme || 'system';
  const items = THEMES.map((t) => '<button class="menu-item" data-th="' + t + '">' + (t === 'dark' ? I.moon : t === 'light' ? I.sun : I.monitor) + (t === 'dark' ? 'Dark' : t === 'light' ? 'Light' : 'System') + (t === cur ? '<span class="sub">active</span>' : '') + '</button>').join('');
  const mb = openMenu(this, '<div class="menu-label">Appearance</div>' + items, true);
  mb.querySelectorAll('[data-th]').forEach((b) => b.addEventListener('click', () => { applyTheme(b.dataset.th); save(); closeMenus(); toast('Theme: ' + b.dataset.th); }));
});

/* ---------- window controls / shortcuts ---------- */
$('#winMin').addEventListener('click', () => window.jcodeAPI?.minimize());
$('#winMax').addEventListener('click', () => window.jcodeAPI?.maximize());
$('#winClose').addEventListener('click', () => window.jcodeAPI?.close());
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); newChat(); refresh(); input.focus(); }
  if (e.key === 'Escape') { closeMenus(); closeModal(); }
});
window.addEventListener('resize', closeMenus);

/* ---------- boot ---------- */
load();
applyTheme(S.settings.theme || 'system', true);
loadSkills(true);
$('#userName').textContent = S.settings.name || 'jcode agent';
if (window.jcodeAPI) {
  window.jcodeAPI.onChatEvent(handleEvent);
  window.jcodeAPI.onNewChatRequest?.(() => startFreshChat());
  window.jcodeAPI.checkJcode().then((r) => {
    $('#verSub').textContent = r.ok ? ('v' + (r.version.replace(/^jcode\s*/i, '').replace(/^vv?/i, '').split(/\s+/)[0] || '')) : 'not found';
    $('#userSub').textContent = r.ok ? 'agent ready' : 'jcode not found — see Settings';
    $('#statusDot').classList.toggle('off', !r.ok);
    $('#statusDot').title = r.ok ? ('jcode: ' + r.version) : ('Could not run: ' + r.bin);
  }).catch(() => { $('#userSub').textContent = 'bridge error'; });
  if (window.jcodeAPI.appVersion) window.jcodeAPI.appVersion().then((v) => { const el = $('#verSub'); if (el) el.textContent = 'desktop v' + String(v).split('|')[0]; }).catch(() => {});
} else {
  $('#userSub').textContent = 'browser preview (no bridge)';
  $('#statusDot').classList.add('off');
}
refresh();
autoGrow(); input.focus();
/* ---------- v2 integration bridge (modernize-v2.js) ---------- */
window.__jcodeDesk = {
  getChats: () => S.chats,
  getActiveId: () => S.activeId,
  getSkills: () => S.skills,
  getCommands: () => BUILTIN_COMMANDS,
  isStreaming: () => isStreaming(),
  toast: (m) => toast(m),
  autoGrow: () => autoGrow(),
  updateComposer: () => updateComposer(),
  onSend: () => onSend(),
  switchChat: (id) => { switchChat(id); },
  deleteChat: (id) => { deleteChat(id); },
  getCwd: () => { const c = chat(); return (c && c.cwd) || S.settings.cwd || undefined; },
  newChatFlow: () => { newChat(); refresh(); input.focus(); },
  pickFolderFlow: () => pickFolderFlow(),
  openTerminalFlow: () => openTerminalFlow(),
  exportChatFlow: () => exportChatFlow(),
  openSettings: () => openSettings(),
  applySettingsPatch: (patch) => {
    if (!patch || typeof patch !== 'object') return;
    if ('name' in patch) S.settings.name = patch.name;
    if ('cwd' in patch) S.settings.cwd = patch.cwd;
    if ('provider' in patch) S.settings.provider = patch.provider;
    if ('model' in patch) S.settings.model = patch.model;
    
    if ('toolDisplay' in patch) S.settings.toolDisplay = patch.toolDisplay;
    if ('autonomy' in patch) S.settings.autonomy = ['auto', 'plan', 'ask'].includes(patch.autonomy) ? patch.autonomy : 'auto';
    if ('customInstructions' in patch) S.settings.customInstructions = String(patch.customInstructions ?? '').slice(0, 4000);
    if ('notifications' in patch) S.settings.notifications = !!patch.notifications;
    if ('showArchivedChats' in patch) S.settings.showArchivedChats = !!patch.showArchivedChats;
    if ('sidebarCollapsed' in patch) { S.settings.sidebarCollapsed = !!patch.sidebarCollapsed; try { document.getElementById('app')?.classList?.toggle('sidebar-collapsed', S.settings.sidebarCollapsed); } catch {} }
    if ('theme' in patch) applyTheme(patch.theme);
    $('#userName').textContent = S.settings.name || 'jcode agent';
    const c = chat(); if (c && !c.cwd) c.cwd = S.settings.cwd;
    save(); renderSidebar(); updateChrome(); renderMessages();
  },
};
