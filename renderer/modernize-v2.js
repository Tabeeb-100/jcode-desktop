/* modernize-v2.js - root integration layer (Phase 2).
   Loads after app.js/stage.js. Delegates to existing app functions exposed
   by app.js as window.__jcodeDesk and never throws: every hook is guarded. */
(function () {
  'use strict';
  /* The existing capabilities-v2-ui layer already owns the launcher,
     composer, sidebar and panels wiring. This layer must not re-bind
     the same events (double send, duplicate slash popups). It only adds:
     live sidebar session sync, stage visibility persistence, the
     settings save bridge, and the delete-all confirm guard. */
  if (window.__modernizeV2Installed) return;
  window.__modernizeV2Installed = true;
  var desk = function () { return window.__jcodeDesk || {}; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s) { return document.querySelector(s); }
  function toast(msg) { try { var t = desk().toast; if (typeof t === 'function') return t(msg); } catch (e) {} var el = $('#toast'); if (el) { el.textContent = msg; el.classList.add('show'); setTimeout(function () { el.classList.remove('show'); }, 2600); } }
  function insertSlash(text) {
    var input = $('#composerInput'); if (!input) return;
    input.value = text; input.focus();
    try { var end = input.value.length; input.setSelectionRange(end, end); } catch (e) {}
    try { desk().autoGrow && desk().autoGrow(); desk().updateComposer && desk().updateComposer(); } catch (e) {}
  }
  function seedPrompt(text) {
    var input = $('#composerInput'); if (!input) return;
    input.value = text; input.focus();
    try { var end = input.value.length; input.setSelectionRange(end, end); } catch (e) {}
    try { desk().autoGrow && desk().autoGrow(); desk().updateComposer && desk().updateComposer(); } catch (e) {}
  }
  function clickId(id) { var el = document.getElementById(id); if (el) { el.click(); return true; } return false; }

  /* ---------- Capabilities launcher (Ctrl+K / Ctrl+Shift+P) ---------- */
  var launcherOpen = false;
  function runCapability(cap) {
    if (!cap || !cap.action) return;
    var a = cap.action, d = desk();
    try {
      if (a.type === 'slash') { insertSlash(a.text || cap.slash || ''); return; }
      if (a.type === 'prompt' || a.type === 'prompt-seed') { seedPrompt(a.text || cap.prompt || ''); return; }
      if (a.type === 'external' && a.url && window.jcodeAPI && window.jcodeAPI.openExternal) { window.jcodeAPI.openExternal(a.url); return; }
      if (a.type === 'bridge' && a.fn && window.jcodeAPI && typeof window.jcodeAPI[a.fn] === 'function') { window.jcodeAPI[a.fn](); return; }
      if (a.type === 'stage') {
        var stageBtn = $('#stageToggleBtn');
        if (a.fn === 'toggleStage') { if (stageBtn) stageBtn.click(); return; }
        if (a.fn === 'replayDemo' && window.JStage && window.JStage.replayDemo) { window.JStage.replayDemo(); return; }
      }
      if (a.type === 'ui') {
        var fn = a.fn || '';
        if (fn === 'openSettings') { openModernSettings(); return; }
        if (fn === 'newChatFlow') { if (typeof d.newChatFlow === 'function') d.newChatFlow(); else clickId('newChatBtn'); return; }
        if (fn === 'pickFolderFlow') { if (typeof d.pickFolderFlow === 'function') d.pickFolderFlow(); else clickId('attachBtn'); return; }
        if (fn === 'openTerminalFlow') { if (typeof d.openTerminalFlow === 'function') d.openTerminalFlow(); else clickId('navTerminal'); return; }
        if (fn === 'exportChatFlow') { if (typeof d.exportChatFlow === 'function') d.exportChatFlow(); return; }
        if (fn === 'modelBtnClick') { clickId('modelBtn'); return; }
        if (fn === 'themeBtnClick') { clickId('themeBtn'); return; }
        if (fn === 'micBtnClick') { clickId('micBtn'); return; }
        if (fn === 'liveBtnClick') { clickId('liveBtn'); return; }
        if (fn === 'titleBtnClick') { clickId('titleBtn'); return; }
        if (fn === 'navChatsClick') { clickId('navChats'); return; }
        if (fn === 'onSend') { if (typeof d.onSend === 'function') d.onSend(); else clickId('sendBtn'); return; }
        if (a.fn && typeof d[a.fn] === 'function') { d[a.fn](); return; }
      }
      if (a.type === 'none') { toast(a.text || cap.desc || cap.name); return; }
      insertSlash(cap.slash || a.text || '');
    } catch (e) { toast(cap.name + ': ' + (a.text || cap.desc || '')); }
  }
  function openLauncher() {
    /* Single source of truth: capabilities-v2-ui.js palette (Ctrl+K). */
    if (typeof window.openCapabilitiesPalette === 'function') { window.openCapabilitiesPalette(); return; }
    var caps = window.JCODE_CAPABILITIES || [];
    if (!caps.length) { toast('Capabilities data failed to load'); return; }
    var root = $('#modalRoot'); if (!root) return;
    launcherOpen = true;
    var sel = 0, filtered = caps.slice();
    function rowHtml(c, i) {
      return '<button class="menu-item cap-row' + (i === sel ? ' active' : '') + '" data-cap="' + i + '" role="option" aria-selected="' + (i === sel) + '">' +
        '<span class="cap-ico" aria-hidden="true">' + esc(c.icon || '•') + '</span>' +
        '<span style="min-width:0"><span class="skill-name">' + esc(c.name) + '</span><span class="skill-desc">' + esc(c.desc || '') + '</span></span>' +
        '<span class="sub">' + esc(c.category || '') + '</span></button>';
    }
    function renderList(q) {
      var needle = String(q || '').toLowerCase().trim();
      filtered = needle ? caps.filter(function (c) {
        var hay = ((c.name || '') + ' ' + (c.desc || '') + ' ' + (c.category || '') + ' ' + (c.keywords || []).join(' ') + ' ' + (c.slash || '')).toLowerCase();
        return hay.indexOf(needle) >= 0;
      }) : caps.slice();
      sel = Math.min(sel, Math.max(0, filtered.length - 1));
      var list = $('#capList'); if (!list) return;
      list.innerHTML = filtered.length ? filtered.map(rowHtml).join('') : '<div style="padding:12px;font-size:13px;color:var(--text-500)">No capabilities match "' + esc(q) + '"</div>';
      list.querySelectorAll('[data-cap]').forEach(function (b) {
        b.addEventListener('click', function () { pick(+b.dataset.cap); });
      });
      var act = list.querySelector('[data-cap="' + sel + '"]'); if (act) act.scrollIntoView({ block: 'nearest' });
    }
    function pick(i) {
      var cap = filtered[i]; closeLauncher(); if (cap) runCapability(cap);
    }
    function closeLauncher() { launcherOpen = false; root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeLauncher(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, filtered.length - 1); renderList($('#capSearch') ? $('#capSearch').value : ''); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); renderList($('#capSearch') ? $('#capSearch').value : ''); return; }
      if (e.key === 'Enter') { e.preventDefault(); pick(sel); return; }
    }
    root.innerHTML = '<div class="modal-backdrop"><div class="modal cap-launcher" role="dialog" aria-label="Capabilities launcher">' +
      '<h2>Capabilities</h2><p class="desc">Every Jcode capability in one place. Type to search, arrow keys + Enter to run. <kbd>Ctrl</kbd>+<kbd>K</kbd> anywhere.</p>' +
      '<div class="field"><input type="text" id="capSearch" placeholder="Search capabilities: swarm, gmail, calendar, mcp, memory, schedule, browser..." aria-label="Search capabilities"></div>' +
      '<div id="capList" role="listbox" aria-label="Capabilities" style="max-height:52vh;overflow-y:auto"></div>' +
      '<div class="modal-actions"><button class="btn" id="capClose">Close</button></div></div></div>';
    var backdrop = root.querySelector('.modal-backdrop');
    backdrop.addEventListener('click', function (e) { if (e.target.classList.contains('modal-backdrop')) closeLauncher(); });
    $('#capClose').addEventListener('click', closeLauncher);
    var search = $('#capSearch');
    search.addEventListener('input', function () { sel = 0; renderList(search.value); });
    document.addEventListener('keydown', onKey, true);
    renderList('');
    search.focus(); search.select();
  }
  if (typeof window.openCapabilitiesLauncher !== 'function') window.openCapabilitiesLauncher = openLauncher;

  /* ---------- Modern settings / panels ---------- */
  function onSettingsSave(patch) {
    var d = desk(); if (!d || typeof d.applySettingsPatch !== 'function' || !patch) return;
    try { d.applySettingsPatch(patch); } catch (e) {}
  }
  function openModernSettings() {
    if (window.__wsV3 && typeof window.__wsV3.openSettings === 'function') {
      try { window.__wsV3.openSettings(); return; } catch (e) {}
    }
    if (window.PanelsV2 && typeof window.PanelsV2.openSettings === 'function') {
      try { window.PanelsV2.openSettings({ onSave: onSettingsSave }); return; } catch (e) {}
    }
    var d = desk(); if (typeof d.openSettings === 'function') d.openSettings();
  }
  window.openModernSettings = openModernSettings;
  function openPanel(tab) {
    if (window.PanelsV2 && typeof window.PanelsV2.open === 'function') {
      try { window.PanelsV2.open(tab, { onSave: onSettingsSave }); return; } catch (e) {}
    }
    toast('Panels are still loading');
  }
  window.openPanelV2 = openPanel;

  /* ---------- Sidebar v2 wiring ---------- */
  var sidebarApi = null;
  function syncSidebar() {
    if (!sidebarApi) return;
    var d = desk();
    try {
      var chats = (typeof d.getChats === 'function' ? d.getChats() : []) || [];
      var active = typeof d.getActiveId === 'function' ? d.getActiveId() : null;
      sidebarApi.setSessions(chats, active);
      var skills = typeof d.getSkills === 'function' ? d.getSkills() : [];
      sidebarApi.setCounts({ todos: 0, skills: (skills || []).length, sessions: chats.length }, 0);
    } catch (e) {}
  }
  function navAction(id) {
    var d = desk();
    if (id === 'capabilities') { openLauncher(); return; }
    if (id === 'panels') { openPanel('skills'); return; }
    if (id === 'todos') { insertSlash('/todo '); return; }
    if (id === 'sessions' || id === 'search') { var el = $('.sb2-search-input') || $('#composerInput'); if (el) el.focus(); return; }
    if (id === 'skills') { clickId('skillsBarBtn'); return; }
    if (id === 'settings') { openModernSettings(); return; }
    if (typeof d.navAction === 'function') d.navAction(id);
  }
  function initSidebar() {
    /* Legacy sessions stay the source of truth (#convList). The v2 sidebar
       is a synced mirror driven by syncSidebar() polling below. */
    if (sidebarApi) return;
    var d = desk();
    try {
      sidebarApi = {
        setSessions: function (list, activeId) {
          var api = window.__sidebarV2;
          if (api && typeof api.setSessions === 'function') api.setSessions(list || [], activeId);
        },
        setCounts: function (counts, panelsOpen) {
          var api = window.__sidebarV2;
          if (api && typeof api.setCounts === 'function') api.setCounts(counts || {}, panelsOpen);
        }
      };
    } catch (e) { sidebarApi = null; }
    syncSidebar();
  }
  function syncShellClasses(collapsed) {
    var app = $('#app'); if (!app) return;
    if (typeof collapsed === 'boolean') {
      app.classList.toggle('v2-shell--sidebar-collapsed', collapsed);
      app.classList.toggle('sidebar-collapsed', collapsed);
    }
  }

  /* ---------- Stage defaults: hidden first run, persisted ---------- */
  function applyStageDefault() {
    var tog = $('#stageToggleBtn'); if (!tog) return;
    var pref = null;
    try { pref = localStorage.getItem('jcode-stage-visible'); } catch (e) {}
    if (pref === '0') {
      document.body.classList.add('stage-hidden');
      tog.classList.remove('on');
      var app = $('#app'); if (app) app.classList.add('v2-shell--right-hidden');
    }
    tog.addEventListener('click', function () {
      setTimeout(function () {
        var hidden = document.body.classList.contains('stage-hidden');
        try { localStorage.setItem('jcode-stage-visible', hidden ? '0' : '1'); } catch (e) {}
        var app = $('#app'); if (app) app.classList.toggle('v2-shell--right-hidden', hidden);
      }, 0);
    });
    var hideBtn = $('#stageHideBtn');
    if (hideBtn) hideBtn.addEventListener('click', function () {
      try { localStorage.setItem('jcode-stage-visible', '0'); } catch (e) {}
      var app = $('#app'); if (app) app.classList.add('v2-shell--right-hidden');
    });
  }

  /* ---------- Composer mode hookup (Ask / Plan / Build) ---------- */
  function initComposerMode() {
    /* capabilities-v2-ui.js owns composer init; do not double-bind. */
    return;
  }

  /* ---------- Keyboard shortcuts ---------- */
  document.addEventListener('keydown', function (e) {
    /* Ctrl+K (launcher) and Ctrl+/ are owned by capabilities-v2-ui.js.
       Only add the shortcuts it does not cover. */
    var mod = e.ctrlKey || e.metaKey;
    var tag = (e.target && e.target.tagName) || '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (mod && e.key === ',') { e.preventDefault(); openModernSettings(); return; }
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); var appEl = $('#app'); var collapsedNow = !!(appEl && appEl.classList.contains('sidebar-collapsed')); var tbtn = collapsedNow ? $('#expandBtn') : $('#collapseBtn'); if (tbtn) tbtn.click(); return; }
    if (mod && e.shiftKey && e.key.toLowerCase() === 't') { e.preventDefault(); clickId('themeBtn'); return; }
    if (e.key === '/' && typing) return;
    /* Ctrl+/ is owned by capabilities-v2-ui.js (capabilities hub) — do not double-fire here. */
  });

  /* ---------- External links stay in the OS browser ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="http"]') : null;
    if (!a) return;
    e.preventDefault();
    var url = a.getAttribute('href');
    if (window.jcodeAPI && window.jcodeAPI.openExternal) window.jcodeAPI.openExternal(url);
  });

  /* ---------- Panels trigger buttons (data-open-panel) ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-open-panel]') : null;
    if (!b) return;
    e.preventDefault();
    openPanel(b.getAttribute('data-open-panel'));
  });

  /* ---------- delete-all guard (C7) ---------- */
  var clearBtn = $('#clearAllBtn');
  if (clearBtn) clearBtn.addEventListener('click', function (e) {
    var d = desk();
    var n = typeof d.getChats === 'function' ? (d.getChats() || []).length : 0;
    if (n > 1 && !window.confirm('Delete all ' + n + ' chats? This cannot be undone.')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* ---------- Max-state window icon ---------- */
  if (window.jcodeAPI && typeof window.jcodeAPI.onMaxState === 'function') {
    try {
      window.jcodeAPI.onMaxState(function (isMax) {
        var b = $('#winMax'); if (!b) return;
        b.innerHTML = isMax
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="10" height="10" rx="1.5"/><path d="M5 16V5h11"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>';
        b.title = isMax ? 'Restore' : 'Maximize';
      });
    } catch (e) {}
  }

  function boot() {
    var app = $('#app');
    if (app) app.classList.add('v2-shell');
    initSidebar();
    initComposerMode();
    applyStageDefault();
    syncSidebar();
    var poll = setInterval(function () {
      if (!document.body.isConnected) { clearInterval(poll); return; }
      syncSidebar();
    }, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__jcodeModernize = { openLauncher: openLauncher, openPanel: openPanel, openSettings: openModernSettings, syncSidebar: syncSidebar, sidebarApi: function () { return sidebarApi; } };
})();
