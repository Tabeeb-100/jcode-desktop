/* capabilities-v2-ui.js — Capabilities launcher (Ctrl+K) + v2 enhancement init.
   Root integration layer. Loads after sidebar/composer/panels v2 modules.
   Guarded: every enhancement is wrapped so a failure cannot break core chat. */
(function () {
  'use strict';
  if (window.__capLauncherInstalled) return;
  window.__capLauncherInstalled = true;

  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '&gt;': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
  function toast(msg) { safe(function () { if (typeof window.toast === 'function') window.toast(msg); }); var t = $('#toast'); if (t && typeof window.toast !== 'function') { t.textContent = msg; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 2600); } }
  function closeMenusSafe() { safe(function () { if (typeof window.closeMenus === 'function') window.closeMenus(); }); var mr = $('#menuRoot'); if (mr) mr.innerHTML = ''; }
  function focusComposer(caretEnd) {
    var inp = $('#composerInput'); if (!inp) return null;
    inp.focus();
    if (caretEnd) { var end = inp.value.length; try { inp.setSelectionRange(end, end); } catch (e) {} }
    return inp;
  }
  function insertIntoComposer(text) {
    var inp = focusComposer(false); if (!inp || text == null) return;
    inp.value = text; safe(function () { if (typeof window.autoGrow === 'function') window.autoGrow(); });
    focusComposer(true);
    safe(function () { if (typeof window.updateComposer === 'function') window.updateComposer(); });
  }
  function callGlobal(name, args) {
    var f = window[name];
    if (typeof f === 'function') return safe(function () { return f.apply(null, args || []); });
    return undefined;
  }
  function clickId(id) { var el = document.getElementById(id); if (el) return safe(function () { el.click(); return true; }); return false; }

  function dispatchCapability(cap) {
    if (!cap || !cap.action) return;
    var a = cap.action;
    closePalette();
    if (a.type === 'slash' || a.type === 'prompt-seed') { insertIntoComposer(a.text || cap.prompt || ''); toast(cap.name + ' — review in the composer, then press Enter'); return; }
    if (a.type === 'prompt') { insertIntoComposer(a.text || cap.prompt || ''); safe(function () { var inp = $('#composerInput'); if (inp) inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); return; }
    if (a.type === 'none') { toast(a.text || cap.desc || ''); return; }
    if (a.type === 'stage') {
      if (a.fn === 'toggleStage') { clickId('stageToggleBtn'); return; }
      safe(function () { if (window.JStage && typeof window.JStage[a.fn] === 'function') window.JStage[a.fn](); });
      return;
    }
    if (a.type === 'bridge') {
      if (a.fn === 'openTerminal') { callGlobal('openTerminalFlow'); return; }
      if (a.fn === 'openExternal') { safe(function () { if (window.jcodeAPI && window.jcodeAPI.openExternal) window.jcodeAPI.openExternal(a.url || 'https://github.com/1jehuang/jcode'); }); return; }
      safe(function () {
        if (!(window.jcodeAPI && typeof window.jcodeAPI[a.fn] === 'function')) { toast(cap.name + ': unavailable in this build'); return; }
        var cwd = (typeof window.__jcodeCwd === 'string') ? window.__jcodeCwd : (window.__jcodeDesk && typeof window.__jcodeDesk.getCwd === 'function' ? window.__jcodeDesk.getCwd() : undefined);
        var arg = a.fn === 'listMemory' ? { cwd: cwd, query: '' } : cwd;
        Promise.resolve(window.jcodeAPI[a.fn].apply(null, a.args && a.args.length ? a.args : [arg])).then(function (r) {
          var txt = r && (r.text || r.stdout || '');
          if (a.fn === 'listMcp') openPanels('mcp');
          else if (a.fn === 'listMemory') openPanels('memory');
          else if (a.fn === 'listModels') insertIntoComposer('/model ');
          else if (txt) toast(cap.name + ': ' + String(txt).slice(0, 220));
          else toast(cap.name + ': done');
        }).catch(function (err) { toast(cap.name + ': ' + String(err && err.message || err)); });
      });
      return;
    }
    if (a.type === 'ui') {
      switch (a.fn) {
        case 'newChatFlow': clickId('newChatBtn'); return;
        case 'onSend': clickId('sendBtn'); return;
        case 'micBtnClick': clickId('micBtn'); return;
        case 'liveBtnClick': clickId('liveBtn'); return;
        case 'pickFolderFlow': clickId('attachBtn'); return;
        case 'modelBtnClick': clickId('modelBtn'); return;
        case 'openSkillsMenu': clickId('skillsBarBtn'); return;
        case 'exportChatFlow': callGlobal('exportChatFlow'); return;
        case 'openTerminalFlow': callGlobal('openTerminalFlow'); return;
        case 'openSettings': callGlobal('openSettings'); return;
        case 'openPanelV2': safe(function () { if (window.openPanelV2) window.openPanelV2('settings'); else openPanels('settings'); }); return;
        case 'openFilesPanel': safe(function () { if (window.openPanelV2) window.openPanelV2('files'); else openPanels('files'); }); return;
        case 'themeBtnClick': clickId('themeBtn'); return;
        case 'titleBtnClick': clickId('titleBtn'); return;
        case 'navChatsClick': clickId('navChats'); return;
        default: callGlobal(a.fn); return;
      }
    }
    insertIntoComposer(a.text || cap.prompt || '');
  }
  window.dispatchCapability = dispatchCapability;

  /* ---------- command palette ---------- */
  var paletteEl = null, activeIdx = 0, currentList = [];

  function ensurePalette() {
    if (paletteEl) return paletteEl;
    paletteEl = document.createElement('div');
    paletteEl.id = 'capPalette';
    paletteEl.className = 'cap-palette-backdrop';
    paletteEl.hidden = true;
    paletteEl.setAttribute('role', 'dialog');
    paletteEl.setAttribute('aria-modal', 'true');
    paletteEl.setAttribute('aria-label', 'Jcode capabilities');
    paletteEl.innerHTML =
      '<div class="cap-palette" role="document">' +
      '<div class="cap-palette-head"><span class="cap-palette-title">Capabilities</span><span class="cap-palette-sub">Full Jcode, one search away</span><kbd>Esc</kbd></div>' +
      '<input id="capPaletteInput" class="cap-palette-input" type="search" placeholder="Search chats, swarm, gmail, mcp, memory, models, skills…" aria-label="Search capabilities" autocomplete="off">' +
      '<div id="capPaletteList" class="cap-palette-list" role="listbox" aria-label="Capabilities"></div>' +
      '<div class="cap-palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></div>' +
      '</div>';
    document.body.appendChild(paletteEl);
    var inp = $('#capPaletteInput', paletteEl);
    inp.addEventListener('input', function () { renderPalette(inp.value); });
    inp.addEventListener('keydown', onPaletteKey);
    $('#capPaletteList', paletteEl).addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('[data-cap-id]') : null;
      if (!item) return;
      var cap = (window.JCODE_CAPABILITIES || []).filter(function (c) { return c.id === item.getAttribute('data-cap-id'); })[0];
      if (cap) dispatchCapability(cap);
    });
    paletteEl.addEventListener('click', function (e) { if (e.target === paletteEl) closePalette(); });
    return paletteEl;
  }

  function filteredCaps(q) {
    var all = window.JCODE_CAPABILITIES || [];
    q = String(q || '').trim().toLowerCase();
    if (!q) return all.slice();
    var terms = q.split(/\s+/);
    return all.filter(function (c) {
      var hay = ((c.name || '') + ' ' + (c.desc || '') + ' ' + (c.category || '') + ' ' + ((c.keywords || []).join(' ')) + ' ' + (c.id || '')).toLowerCase();
      return terms.every(function (t) { return hay.indexOf(t) >= 0; });
    });
  }

  function renderPalette(q) {
    var list = $('#capPaletteList', paletteEl);
    currentList = filteredCaps(q);
    activeIdx = Math.min(activeIdx, Math.max(0, currentList.length - 1));
    if (!currentList.length) { list.innerHTML = '<div class="cap-palette-empty">No capabilities match. Try <b>swarm</b>, <b>gmail</b>, <b>model</b> or <b>memory</b>.</div>'; return; }
    var html = '', lastCat = null;
    currentList.forEach(function (c, i) {
      if (c.category !== lastCat) { html += '<div class="cap-palette-cat">' + esc(c.category || '') + '</div>'; lastCat = c.category; }
      html += '<button type="button" role="option" aria-selected="' + (i === activeIdx ? 'true' : 'false') + '" data-cap-id="' + esc(c.id) + '" class="cap-item' + (i === activeIdx ? ' active' : '') + '">' +
        '<span class="cap-item-icon">' + esc(c.icon || '•') + '</span>' +
        '<span class="cap-item-main"><span class="cap-item-name">' + esc(c.name) + '</span><span class="cap-item-desc">' + esc(c.desc || '') + '</span></span>' +
        '<span class="cap-item-kind">' + esc(c.exposed || c.action.type || '') + '</span></button>';
    });
    list.innerHTML = html;
    var act = list.querySelector('.cap-item.active');
    if (act && act.scrollIntoView) safe(function () { act.scrollIntoView({ block: 'nearest' }); });
  }

  function onPaletteKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); closePalette(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!currentList.length) return;
      activeIdx = (activeIdx + (e.key === 'ArrowDown' ? 1 : -1) + currentList.length) % currentList.length;
      renderPalette($('#capPaletteInput', paletteEl).value);
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); if (currentList[activeIdx]) dispatchCapability(currentList[activeIdx]); }
  }

  function openPalette() {
    ensurePalette();
    paletteEl.hidden = false;
    activeIdx = 0;
    var inp = $('#capPaletteInput', paletteEl);
    inp.value = '';
    renderPalette('');
    safe(function () { inp.focus(); inp.select(); });
  }
  function closePalette() { if (paletteEl) paletteEl.hidden = true; }
  window.openCapabilitiesPalette = openPalette;
  window.closeCapabilitiesPalette = closePalette;

  function openPanels(tab) {
    safe(function () { if (window.PanelsV2 && typeof window.PanelsV2.open === 'function') window.PanelsV2.open(tab || 'settings', { cwd: safe(function () { var d = window.__jcodeDesk; return (typeof window.__jcodeCwd === 'string') ? window.__jcodeCwd : (d && typeof d.getCwd === 'function' ? d.getCwd() : undefined); }) }); });
  }
  window.openPanelsV2Tab = openPanels;
  if (typeof window.openPanelV2 !== 'function') window.openPanelV2 = function (tab) { openPanels(tab || 'settings'); };
  window.openCapabilitiesLauncher = openPalette;

  function openTodosCard() {
    insertIntoComposer('/todo ');
    toast('Todos — the agent will show the live plan. Press Enter to run.');
  }
  window.openTodosCard = openTodosCard;

  /* ---------- v2 enhancements (all guarded) ---------- */
  function initEnhancements() {
    var appEl = $('#app');
    if (appEl) appEl.classList.add('v2-shell');

    safe(function () {
      if (window.initSidebarV2) {
        window.__sidebarV2 = window.initSidebarV2({
          callbacks: {
            onNav: function (id) {
              if (id === 'capabilities') openPalette();
              else if (id === 'panels') openPanels('settings');
              else if (id === 'todos') openTodosCard();
              else if (id === 'sessions') { var cl = $('#convList'); if (cl) cl.scrollTop = 0; focusComposer(false); }
              else if (id === 'search') openPalette();
            },
            onSelectSession: function (id) {
              safe(function () { var d = window.__jcodeDesk; if (d && typeof d.switchChat === 'function') d.switchChat(id); });
              safe(function () { if (window.__sidebarV2) window.__sidebarV2.setActiveSession(id); });
            },
            onDeleteSession: function (id) {
              safe(function () { var d = window.__jcodeDesk; if (d && typeof d.deleteChat === 'function') d.deleteChat(id); });
            }
          }
        });
      }
    });

    safe(function () {
      if (window.initComposerV2) {
        var root = $('.composer');
        if (root) {
          window.__composerV2 = window.initComposerV2(root, {
            initialMode: (function () { try { var p = JSON.parse(localStorage.getItem('jcode-ws-v3') || '{}'); return ['Ask', 'Plan', 'Build'].indexOf(p.composerMode) >= 0 ? p.composerMode : 'Ask'; } catch (e) { return 'Ask'; } })(),
            isStreaming: function () { return false; },
            onSend: function (text) {
              insertIntoComposer(text);
              clickId('sendBtn');
              return false;
            },
            onMode: function (mode) {
              try { var p = JSON.parse(localStorage.getItem('jcode-ws-v3') || '{}'); p.composerMode = mode; localStorage.setItem('jcode-ws-v3', JSON.stringify(p)); } catch (e) {}
              if (mode === 'Plan') { insertIntoComposer('/plan ' + $('#composerInput').value.replace(/^\/plan\s*/, '')); toast('Plan mode — describe the task, then Enter'); }
              else if (mode === 'Build' || mode === 'Ask') { var inp = $('#composerInput'); if (inp && /^\/plan\s/.test(inp.value)) inp.value = inp.value.replace(/^\/plan\s*/, ''); focusComposer(true); }
            },
            onAttach: function () { clickId('attachBtn'); },
            getSkills: function () { return []; },
            getCommands: function () { return []; }
          });
        }
      }
    });

    safe(function () { if (window.initPanelsV2) window.initPanelsV2({}); });

    var capBtn = $('#capabilitiesBtn');
    if (capBtn) capBtn.addEventListener('click', function () { closeMenusSafe(); openPalette(); });
    var capBtnTop = $('#capabilitiesBtnTop');
    if (capBtnTop) capBtnTop.addEventListener('click', function () { closeMenusSafe(); openPalette(); });
    var panelsBtn = $('#panelsBtn');
    if (panelsBtn) panelsBtn.addEventListener('click', function () { closeMenusSafe(); openPanels('settings'); });
    var todosBtn = $('#todosBtn');
    if (todosBtn) todosBtn.addEventListener('click', function () { closeMenusSafe(); openTodosCard(); });

    document.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey;
      /* Ctrl+K is owned solely by the workspace-v3 command palette (avoids stacked modals).
         This hub still opens via its buttons (sidebar/top bar) and Ctrl+/. */
      if (mod && e.key === '/') { e.preventDefault(); openPalette(); }
      if (e.key === 'Escape' && paletteEl && !paletteEl.hidden) closePalette();
    });

    safe(function () { if (window.jcodeAPI && typeof window.jcodeAPI.onMaxState === 'function') window.jcodeAPI.onMaxState(function (isMax) { var b = $('#winMax'); if (b) b.title = isMax ? 'Restore' : 'Maximize'; }); });
    var topbar = $('.topbar');
    if (topbar) topbar.addEventListener('dblclick', function (e) { if (e.target.closest && !e.target.closest('button')) safe(function () { if (window.jcodeAPI && window.jcodeAPI.maximize) window.jcodeAPI.maximize(); }); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initEnhancements);
  else initEnhancements();
})();
