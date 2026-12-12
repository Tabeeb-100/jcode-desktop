/* sidebar-v2.js — guarded, isolated sidebar component.
   Usage: window.initSidebarV2({ mount, sessions, activeId, counts, panelsOpen, callbacks })
   - mount: selector | element. Omit/".sidebar" => enhances legacy aside in place
     (keeps existing children, injects v2 nav region below .side-head / above .conv-list).
   - Legacy wiring is delegated to, never duplicated: clicks on items whose
     legacy ids exist (#newChatBtn, #navSettings ...) trigger those buttons.
   - Never throws on missing DOM. No globals besides window.initSidebarV2.
   - Escape-safe: all titles/queries go through textContent or esc(). */
(function () {
  'use strict';
  if (window.initSidebarV2) return; // idempotent guard: double-load is a no-op

  var SVG = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-.06-.06 2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87-.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.63.48 1.47.6 2.22.27L21 9.24"/></svg>',
    panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>',
    sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    checkSquare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/></svg>',
    layoutGrid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 6-6 6 6 6"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>'
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var relTime = function (ts) {
    if (!ts) return '';
    var d = Date.now() - ts; if (d < 0) d = 0;
    var m = Math.floor(d / 60000); if (m < 1) return 'now'; if (m < 60) return m + 'm';
    var h = Math.floor(m / 60); if (h < 24) return h + 'h';
    var days = Math.floor(h / 24); return days < 30 ? days + 'd' : Math.floor(days / 30) + 'mo';
  };

  // Fixed nav model. legacyId: existing button to delegate to when present.
  var NAV = [
    { id: 'new-chat', label: 'New chat', icon: 'plus', legacyId: 'newChatBtn', kbd: 'Ctrl+N', primary: true },
    { id: 'search', label: 'Search sessions', icon: 'search', kbd: 'Ctrl+K' },
    { id: 'sessions', label: 'Sessions', icon: 'chat', section: 'Workspace', badgeKey: 'sessions' },
    { id: 'capabilities', label: 'Capabilities', icon: 'wrench', section: 'Workspace' },
    { id: 'panels', label: 'Panels', icon: 'layoutGrid', section: 'Workspace', badgeKey: 'panels', badgeOn: true },
    { id: 'todos', label: 'Todos', icon: 'checkSquare', section: 'Workspace', badgeKey: 'todos' },
    { id: 'skills', label: 'Skills', icon: 'sparkles', section: 'Resources', badgeKey: 'skills', legacyId: 'skillsBarBtn' },
    { id: 'settings', label: 'Settings', icon: 'gear', legacyId: 'navSettings', pinnedBottom: true }
  ];

  function clickLegacy(id) {
    var el = id && document.getElementById(id);
    if (el && typeof el.click === 'function') { el.click(); return true; }
    return false;
  }

  function initSidebarV2(opts) {
    opts = opts || {};
    var cb = opts.callbacks || opts.on || {};
    var call = function (name) { var args = Array.prototype.slice.call(arguments, 1); try { var f = cb[name] || opts[name]; if (typeof f === 'function') f.apply(null, args); } catch (e) { /* never break host */ } };
    var stub = { root: null, el: null, setSessions: function(){return stub;}, setActiveSession: function(){return stub;}, setActiveNav: function(){return stub;}, setCounts: function(){return stub;}, setQuery: function(){}, setCollapsed: function(){return stub;}, toggleCollapsed: function(){return stub;}, isCollapsed: function(){return false;}, refresh: function(){}, destroy: function(){return stub;} };
    var done = function () { return api || stub; };

    /* ---- resolve mount ---- */
    var root = null;
    try {
      if (opts.mount) root = typeof opts.mount === 'string' ? document.querySelector(opts.mount) : opts.mount;
      else root = document.querySelector('aside.sidebar') || document.querySelector('[data-sidebar-v2-mount]') || document.getElementById('sidebarV2Mount');
    } catch (e) { root = null; }
    if (!root || !root.appendChild) return done(); // graceful no-op in previews
    var enhance = root.classList && root.classList.contains('sidebar');
    root.classList.add('sidebar-v2-root');
    if (root.querySelector && root.querySelector('.sb2-root-inner')) return done(); // already init'd

    var state = {
      collapsed: !!opts.collapsed,
      query: '',
      activeNav: opts.activeNav || 'sessions',
      activeId: opts.activeId || null,
      sessions: Array.isArray(opts.sessions) ? opts.sessions.slice() : [],
      counts: opts.counts || {},
      panelsOpen: typeof opts.panelsOpen === 'number' ? opts.panelsOpen : null
    };

    /* ---- skeleton ---- */
    var wrap = document.createElement('div'); wrap.className = 'sb2-root-inner';
    wrap.style.cssText = 'display:flex;flex-direction:column;min-height:0;flex:1';
    wrap.innerHTML =
      '<div class="sb2-head"><div class="sb2-brand">' +
        (enhance ? '' : '<img class="sb2-logo" src="logo.png" alt="">') +
        '<div style="min-width:0"><div class="sb2-brand-name">Jcode</div><div class="sb2-brand-sub" data-sb2-sub>desktop</div></div></div>' +
      '<span class="sb2-spacer"></span>' +
      '<button type="button" class="sb2-collapse-btn" data-sb2-collapse aria-expanded="true" title="Collapse sidebar">' + SVG.panel + '</button></div>' +
      '<button type="button" class="sb2-new-chat" data-nav="new-chat" title="New chat (Ctrl+N)">' + SVG.plus + '<span class="sb2-label">New chat</span><span class="sb2-spacer"></span><span class="sb2-kbd">Ctrl+N</span></button>' +
      '<label class="sb2-search" data-sb2-searchbox>' + SVG.search +
        '<input class="sb2-search-input" type="search" placeholder="Search sessions…" aria-label="Search sessions" autocomplete="off">' +
        '<button type="button" class="sb2-search-clear" data-sb2-clear aria-label="Clear search" tabindex="-1">' + SVG.x + '</button>' +
        '<span class="sb2-kbd">Ctrl+K</span></label>' +
      '<div class="sb2-scroll" data-sb2-scroll role="navigation" aria-label="Sidebar"></div>';
    // In enhance mode the legacy head already has brand+collapseBtn: keep only our collapse toggle.
    if (enhance) { var bd = wrap.querySelector('.sb2-brand'); if (bd) bd.remove(); var hd = wrap.querySelector('.sb2-head'); if (hd) hd.style.padding = '0 4px 6px'; }

    var scrollEl = wrap.querySelector('[data-sb2-scroll]');
    var searchInput = wrap.querySelector('.sb2-search-input');
    var searchBox = wrap.querySelector('[data-sb2-searchbox]');

    /* ---- rendering ---- */
    function badgeFor(item) {
      if (item.id === 'panels' && state.panelsOpen != null) return state.panelsOpen > 0 ? { n: state.panelsOpen, on: true } : null;
      var n = item.badgeKey ? state.counts[item.badgeKey] : null;
      if (item.id === 'sessions' && n == null) n = state.sessions.length;
      if (typeof n !== 'number' || n <= 0) return null;
      return { n: n > 99 ? '99+' : n, on: !!item.badgeOn };
    }
    function navItem(item) {
      var b = badgeFor(item);
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'sb2-item' + (state.activeNav === item.id && !item.primary ? ' is-active' : '');
      btn.dataset.nav = item.id; btn.title = item.label + (item.kbd ? ' (' + item.kbd + ')' : '');
      btn.setAttribute('aria-current', state.activeNav === item.id ? 'page' : 'false');
      btn.innerHTML = SVG[item.icon] + '<span class="sb2-label">' + esc(item.label) + '</span>' +
        (b ? '<span class="sb2-badge' + (b.on ? ' is-on' : '') + '">' + esc(b.n) + '</span>' : '') +
        (item.kbd ? '<span class="sb2-kbd">' + esc(item.kbd) + '</span>' : '');
      return btn;
    }
    function filteredSessions() {
      var q = state.query.trim().toLowerCase();
      if (!q) return state.sessions;
      return state.sessions.filter(function (s) {
        var hay = ((s.title || '') + ' ' + (s.preview || '') + ' ' + (s.cwd || '') + ' ' + (s.sessionId || '') + ' ' + (Array.isArray(s.messages) ? s.messages.map(function (m) { return (m && (m.text || m.content || '')) || ''; }).join(' ') : '')).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }
    function emptyHtml(kind) {
      if (kind === 'no-sessions') return '<div class="sb2-empty"><b>No sessions yet</b>Start a chat and it will appear here.<button type="button" data-sb2-newchat>New chat</button></div>';
      if (kind === 'no-results') return '<div class="sb2-empty"><b>No matches</b>Nothing matches &ldquo;' + esc(state.query) + '&rdquo;.<button type="button" data-sb2-clear2>Clear search</button></div>';
      if (kind === 'todos') return '<div class="sb2-empty"><b>No todos</b>When a task plan starts, its steps will list here.</div>';
      if (kind === 'skills') return '<div class="sb2-empty"><b>No skills loaded</b>Drop a folder with a SKILL.md into ~/.jcode/skills/.</div>';
      return '<div class="sb2-empty"><b>Nothing here yet</b></div>';
    }
    function render() {
      // Standalone: full grouped nav. Enhance: host keeps its legacy lists visible below,
      // so we render grouped nav + our filtered sessions mirror (host renderSidebar still owns #convList).
      var frag = document.createDocumentFragment();
      var sections = {}; var order = [];
      NAV.forEach(function (it) {
        if (it.id === 'new-chat' || it.id === 'search') return; // rendered above scroll
        var key = it.pinnedBottom ? '__bottom' : (it.section || 'General');
        if (!sections[key]) { sections[key] = []; order.push(key); }
        sections[key].push(it);
      });
      order.forEach(function (key) {
        var sec = document.createElement('div'); sec.className = 'sb2-section';
        if (key !== '__bottom') { var t = document.createElement('div'); t.className = 'sb2-section-title'; t.textContent = key; sec.appendChild(t); }
        else { var sep = document.createElement('div'); sep.className = 'sb2-sep'; sec.appendChild(sep); }
        var nav = document.createElement('div'); nav.className = 'sb2-nav';
        sections[key].forEach(function (it) { nav.appendChild(navItem(it)); });
        sec.appendChild(nav);
        if (key === 'Workspace' && state.counts.todos === 0) sec.insertAdjacentHTML('beforeend', emptyHtml('todos'));
        if (key === 'Resources' && state.counts.skills === 0) sec.insertAdjacentHTML('beforeend', emptyHtml('skills'));
        if (key === 'Workspace') {
          var list = document.createElement('div'); list.className = 'sb2-session-list'; list.setAttribute('data-sb2-sessions', '');
          var rows = filteredSessions();
          if (!state.sessions.length) list.innerHTML = emptyHtml('no-sessions');
          else if (!rows.length) list.innerHTML = emptyHtml('no-results');
          else rows.forEach(function (s) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'sb2-session-item' + (String(s.id) === String(state.activeId) ? ' is-active' : '');
            b.dataset.sessionId = s.id; b.title = s.title || 'Untitled session';
            b.innerHTML = '<span class="sb2-session-title"></span>' + (s.updatedAt || s.created ? '<span class="sb2-session-meta">' + esc(relTime(s.updatedAt || s.created)) + '</span>' : '') +
              '<span class="sb2-session-del" data-sb2-del="' + esc(s.id) + '" role="button" aria-label="Delete session" title="Delete session">' + SVG.x + '</span>';
            b.querySelector('.sb2-session-title').textContent = s.title || 'New chat';
            list.appendChild(b);
          });
          sec.appendChild(list);
        }
        frag.appendChild(sec);
      });
      scrollEl.innerHTML = ''; scrollEl.appendChild(frag);
      syncCollapseBtn();
    }
    function syncCollapseBtn() {
      var btn = wrap.querySelector('[data-sb2-collapse]');
      if (!btn) return;
      btn.setAttribute('aria-expanded', state.collapsed ? 'false' : 'true');
      btn.title = state.collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      btn.innerHTML = state.collapsed ? SVG.chevR : SVG.chevL;
    }
    function applyCollapsed(v) {
      state.collapsed = !!v;
      root.classList.toggle('sb2-collapsed', state.collapsed);
      syncCollapseBtn(); call('onCollapse', state.collapsed);
    }

    /* ---- interactions (delegated, single listener set) ---- */
    function doNav(id, el) {
      var item = NAV.filter(function (n) { return n.id === id; })[0];
      if (id === 'search') { if (!state.collapsed) searchInput.focus(); return; }
      if (id === 'new-chat') { if (!(item && item.legacyId && clickLegacy(item.legacyId))) call('onNewChat'); return; }
      if (item && item.legacyId && clickLegacy(item.legacyId)) { state.activeNav = id; render(); return; }
      var handled = false;
      ['onNav', 'onSelectNav', 'onOpen' + id.charAt(0).toUpperCase() + id.slice(1)].forEach(function (n) { if (cb[n]) { handled = true; call(n, id); } });
      if (!handled) call('onNav', id);
      state.activeNav = id; render();
      if (el) el.setAttribute('aria-current', 'page');
      // Sensible fallbacks when host wires nothing:
      if (id === 'todos' && !handled) scrollEl.querySelector('[data-sb2-sessions]')?.scrollIntoView({ block: 'nearest' });
      if (id === 'sessions') searchInput.scrollIntoView({ block: 'nearest' });
    }
    wrap.addEventListener('click', function (e) {
      var del = e.target.closest('[data-sb2-del]');
      if (del) { e.stopPropagation(); call('onDeleteSession', del.getAttribute('data-sb2-del')); return; }
      if (e.target.closest('[data-sb2-newchat]')) { doNav('new-chat'); return; }
      if (e.target.closest('[data-sb2-clear2]') || e.target.closest('[data-sb2-clear]')) { setQuery(''); searchInput.focus(); return; }
      if (e.target.closest('[data-sb2-collapse]')) { applyCollapsed(!state.collapsed); return; }
      var sess = e.target.closest('[data-session-id]');
      if (sess) { state.activeId = sess.getAttribute('data-session-id'); state.activeNav = 'sessions'; call('onSelectSession', state.activeId); render(); return; }
      var navBtn = e.target.closest('[data-nav]');
      if (navBtn && navBtn.getAttribute('data-nav') !== 'new-chat') doNav(navBtn.getAttribute('data-nav'), navBtn);
      else if (navBtn) doNav('new-chat');
    });
    searchInput.addEventListener('input', function () { setQuery(searchInput.value); });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && searchInput.value) { e.stopPropagation(); setQuery(''); }
      if (e.key === 'Enter') { var first = scrollEl.querySelector('[data-session-id]'); if (first) first.click(); }
    });
    function setQuery(q) {
      state.query = String(q || ''); searchInput.value = state.query;
      searchBox.classList.toggle('has-query', !!state.query);
      call('onSearch', state.query); render();
    }
    var onKey = function (e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (state.collapsed) applyCollapsed(false); searchInput.focus(); searchInput.select(); }
    };
    document.addEventListener('keydown', onKey);

    /* ---- mount into DOM ---- */
    if (enhance) {
      var anchor = root.querySelector('.side-head') || root.querySelector('.new-chat-btn');
      if (anchor && anchor.nextSibling) root.insertBefore(wrap, anchor.nextSibling);
      else if (anchor) root.appendChild(wrap);
      else root.insertBefore(wrap, root.firstChild);
      // Legacy sidebar width var would clip v2 (232px): override locally, restore never needed (additive).
      root.style.setProperty('--sidebar-w', '232px');
    } else root.appendChild(wrap);
    applyCollapsed(state.collapsed); render();

    /* ---- public API ---- */
    var api = {
      root: root, el: wrap,
      setSessions: function (list, activeId) { state.sessions = Array.isArray(list) ? list.slice() : []; if (activeId != null) state.activeId = activeId; render(); return api; },
      setActiveSession: function (id) { state.activeId = id; render(); return api; },
      setActiveNav: function (id) { state.activeNav = id; render(); return api; },
      setCounts: function (counts, panelsOpen) { state.counts = counts || {}; if (typeof panelsOpen === 'number') state.panelsOpen = panelsOpen; render(); return api; },
      setQuery: setQuery,
      setCollapsed: function (v) { applyCollapsed(v); return api; },
      toggleCollapsed: function () { applyCollapsed(!state.collapsed); return api; },
      isCollapsed: function () { return state.collapsed; },
      refresh: render,
      destroy: function () {
        document.removeEventListener('keydown', onKey);
        root.classList.remove('sidebar-v2-root', 'sb2-collapsed');
        if (wrap.parentNode) wrap.remove();
        return api;
      }
    };
    api.setSessions = api.setSessions; // keep linters quiet about reassign above
    return api;
  }

  window.initSidebarV2 = initSidebarV2;
})();
