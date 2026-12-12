/* composer-v2.js — modern composer UX layer. Standalone, no deps.
   API: window.initComposerV2(rootEl?, hooks?) -> { destroy, focus, setMode, getMode, openSlash, setStreaming } | null
   Never throws: missing root/hooks/DOM APIs degrade to no-ops. Does not
   replace app.js send/stop/dictation handlers; it delegates via hooks when
   present, otherwise keeps the native button behaviour (click falls through).
   Integration: <link composer-v2.css> after styles.css, <script composer-v2.js>
   after app.js, then initComposerV2(document.querySelector('.composer'), hooks). */
(function () {
  'use strict';
  var BUILTINS = [
    { name: 'plan', desc: 'Enter plan mode: reason through the approach before coding', insert: '/plan ' },
    { name: 'swarm', desc: 'Multi-agent swarm on todo lanes (/swarm on|off|status)', insert: '/swarm ' },
    { name: 'skills', desc: 'List loaded skills and endorsed recommendations', insert: '/skills ' },
    { name: 'commands', desc: 'List all slash commands', insert: '/commands ' },
    { name: 'help', desc: 'Jcode help and command topics', insert: '/help ' }
  ];
  var MODES = ['Ask', 'Plan', 'Build'];
  var ICONS = {
    attach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>',
    wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>',
    term: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 17l6-5-6-5M12 19h8"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
  function esc(s) { return safe(function () { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }) || ''; }
  function call(hooks, name, arg) { var f = hooks && hooks[name]; return typeof f === 'function' ? safe(function () { return f(arg); }) : undefined; }

  function initComposerV2(rootEl, hooks) {
    try {
      var root = rootEl && rootEl.nodeType === 1 ? rootEl : safe(function () { return document.querySelector('.composer'); });
      if (!root || !root.classList) return null;
      if (root.dataset && root.dataset.cv2Init) return root._cv2 || null;
      hooks = hooks && typeof hooks === 'object' ? hooks : {};
      var built = false;
      var input = root.querySelector('textarea, [data-cv2-input]');
      if (!input) { // build a minimal composer inside the supplied root
        root.innerHTML = '<div class="cv2"><textarea class="cv2-input" rows="1" placeholder="Message Jcode\u2026" aria-label="Message Jcode"></textarea></div>';
        input = root.querySelector('textarea'); built = true;
      }
      root.classList.add('cv2');
      var bar = root.querySelector('.composer-bar, .cv2-bar');
      if (!bar) { bar = document.createElement('div'); bar.className = 'cv2-bar composer-bar'; root.appendChild(bar); }
      bar.classList.add('cv2-bar');

      function mkBtn(cls, icon, title, label, key) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cv2-btn ' + cls; b.title = title; b.setAttribute('aria-label', title);
        b.innerHTML = icon + (label ? '<span class="lbl">' + esc(label) + '</span>' : '');
        if (key) b.dataset.cv2 = key;
        return b;
      }
      // Mode selector (prepended; hook: onMode(mode))
      var modeWrap = document.createElement('div');
      modeWrap.className = 'cv2-mode'; modeWrap.setAttribute('role', 'tablist'); modeWrap.setAttribute('aria-label', 'Composer mode');
      var mode = safe(function () { return hooks.initialMode; }) || 'Ask';
      if (MODES.indexOf(mode) < 0) mode = 'Ask';
      MODES.forEach(function (m) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cv2-mode-btn'; b.textContent = m; b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', m === mode ? 'true' : 'false');
        if (m === mode) b.classList.add('active');
        b.addEventListener('click', function () { setMode(m); });
        modeWrap.appendChild(b);
      });
      function setMode(m) {
        if (MODES.indexOf(m) < 0) return;
        mode = m;
        modeWrap.querySelectorAll('.cv2-mode-btn').forEach(function (b) {
          var on = b.textContent === m; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        call(hooks, 'onMode', m);
        safe(function () { input.focus(); });
      }
      bar.insertBefore(modeWrap, bar.firstChild);

      // Attach / skills / model: reuse existing buttons when present, else create hook-backed ones.
      var attachBtn = bar.querySelector('[data-cv2="attach"], #attachBtn') || mkBtn('', ICONS.attach, 'Attach (working folder)', '', 'attach');
      if (!attachBtn.dataset.cv2) { attachBtn.dataset.cv2 = 'attach'; attachBtn.classList.add('cv2-btn'); if (!bar.contains(attachBtn)) bar.appendChild(attachBtn); }
      if (attachBtn.id !== 'attachBtn') attachBtn.addEventListener('click', function () { call(hooks, 'onAttach'); });
      var skillsBtn = bar.querySelector('[data-cv2="skills"], #skillsBarBtn');
      if (!skillsBtn) { skillsBtn = mkBtn('', ICONS.spark, 'Skills and commands ( / )', 'Skills', 'skills'); skillsBtn.addEventListener('click', function () { openSlash(true); }); bar.appendChild(skillsBtn); }
      else skillsBtn.classList.add('cv2-btn');

      // Mic + live voice: reuse existing #micBtn/#liveBtn (app.js owns recording); mirror state if hooks report it.
      ['micBtn', 'liveBtn'].forEach(function (id) {
        var b = bar.querySelector('#' + id) || root.querySelector('#' + id);
        if (b) { b.classList.add('cv2-btn'); }
      });
      var micBtn = bar.querySelector('[data-cv2="mic"]');
      if (!micBtn && !bar.querySelector('#micBtn')) {
        micBtn = mkBtn('', ICONS.mic, 'Dictate (click, speak, text goes in the box)', '', 'mic');
        micBtn.addEventListener('click', function () { call(hooks, 'onMic', micBtn); });
        bar.appendChild(micBtn);
      }

      // Send/stop: existing #sendBtn keeps app.js behaviour; v2 only syncs disabled state.
      var sendBtn = bar.querySelector('#sendBtn, [data-cv2="send"]') || mkBtn('cv2-send', ICONS.up, 'Send (Enter)', '', 'send');
      sendBtn.classList.add('cv2-send');
      if (sendBtn.dataset.cv2 === 'send' && !sendBtn.id) sendBtn.addEventListener('click', function () { submit(); });
      if (!sendBtn.innerHTML) sendBtn.innerHTML = ICONS.up;

      function syncSend() {
        var streaming = !!safe(function () { return hooks.isStreaming && hooks.isStreaming(); });
        sendBtn.classList.toggle('stop', streaming);
        sendBtn.title = streaming ? 'Stop generating' : 'Send (Enter)';
        sendBtn.disabled = !streaming && !(input.value || '').trim();
      }
      function autoGrow() { safe(function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 640) + 'px'; }); }
      function submit() {
        if (typeof hooks.onSend !== 'function') return false; // app.js (or host) owns send when no hook wired
        var text = (input.value || ''); if (!text.trim()) return false;
        var r = call(hooks, 'onSend', text);
        if (r !== false) { input.value = ''; autoGrow(); syncSend(); } // hooks.onSend may return false to keep text
        return true;
      }

      // Attachment chips (only when hooks.onAttach returns [{name,id}] or hooks.attachments())
      var chipsEl = document.createElement('div'); chipsEl.className = 'cv2-chips'; chipsEl.hidden = true;
      root.insertBefore(chipsEl, input.nextSibling);
      function renderChips(items) {
        items = Array.isArray(items) ? items : [];
        chipsEl.hidden = !items.length; chipsEl.innerHTML = '';
        items.forEach(function (it) {
          var c = document.createElement('span'); c.className = 'cv2-chip';
          c.innerHTML = '<span class="nm">' + esc(it && it.name) + '</span>';
          var x = document.createElement('button'); x.type = 'button'; x.innerHTML = ICONS.x; x.title = 'Remove attachment';
          x.setAttribute('aria-label', 'Remove ' + (it && it.name || 'attachment'));
          x.addEventListener('click', function () { call(hooks, 'onRemoveAttachment', it); });
          c.appendChild(x); chipsEl.appendChild(c);
        });
      }

      // Slash / skills popup skeleton: filters hooks.getSkills()/getCommands() + builtins.
      var pop = null, items = [], idx = 0;
      function slashQuery() {
        var v = input.value || '', pos = (typeof input.selectionStart === 'number') ? input.selectionStart : v.length;
        var m = v.slice(0, pos).match(/(?:^|\s)\/([^\s/]*)$/);
        return m ? m[1].toLowerCase() : null;
      }
      function closeSlash() { if (pop) safe(function () { pop.remove(); }); pop = null; items = []; }
      function pick(it) {
        if (!it) return;
        var ins = it.insert || ('/' + it.name + ' ');
        var q = slashQuery();
        if (q !== null) { var pos = (typeof input.selectionStart === 'number') ? input.selectionStart : input.value.length; input.value = input.value.slice(0, pos - q.length - 1) + ins + input.value.slice(pos); }
        else input.value = ins;
        closeSlash(); autoGrow(); syncSend(); safe(function () { input.focus(); var e = input.value.length; input.setSelectionRange(e, e); });
        call(hooks, 'onSlashPick', it);
      }
      function openSlash(force) {
        var q = slashQuery(); if (q === null && !force) return closeSlash();
        var skills = safe(function () { var s = hooks.getSkills && hooks.getSkills(); return Array.isArray(s) ? s : []; }) || [];
        var cmds = safe(function () { var s = hooks.getCommands && hooks.getCommands(); return Array.isArray(s) ? s : []; }) || [];
        var all = skills.map(function (s) { return { kind: 'skill', name: (/^\//.test(s.name || '') ? s.name : '/' + String(s.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')), desc: s.description || s.desc || '', insert: null, raw: s }; })
          .concat(cmds.concat(BUILTINS).map(function (c) { return { kind: 'command', name: '/' + c.name, desc: c.desc || '', insert: c.insert || ('/' + c.name + ' '), raw: c }; }));
        items = all.filter(function (i) { return !q || (i.name + ' ' + i.desc).toLowerCase().indexOf(q) >= 0; });
        if (!items.length) return closeSlash();
        idx = Math.min(idx, items.length - 1);
        closeSlash();
        pop = document.createElement('div'); pop.className = 'cv2-pop'; pop.setAttribute('role', 'listbox');
        var groups = [['skill', 'Skills'], ['command', 'Commands']];
        groups.forEach(function (g) {
          var gi = items.filter(function (i) { return i.kind === g[0]; });
          if (!gi.length) return;
          var h = document.createElement('div'); h.className = 'cv2-pop-head'; h.textContent = g[1]; pop.appendChild(h);
          gi.forEach(function (it) {
            var b = document.createElement('button'); b.type = 'button'; b.className = 'cv2-item' + (items[idx] === it ? ' active' : ''); b.setAttribute('role', 'option');
            b.innerHTML = (it.kind === 'skill' ? ICONS.spark : ICONS.term) + '<span><span class="nm">' + esc(it.name) + '</span>' + (it.desc ? '<span class="ds">' + esc(it.desc) + '</span>' : '') + '</span>';
            b.addEventListener('mousedown', function (e) { e.preventDefault(); pick(it); });
            pop.appendChild(b);
          });
        });
        var f = document.createElement('div'); f.className = 'cv2-foot'; f.innerHTML = '<kbd>\u2191\u2193</kbd> navigate \u00b7 <kbd>Enter</kbd>/<kbd>Tab</kbd> select \u00b7 <kbd>Esc</kbd> close';
        pop.appendChild(f);
        document.body.appendChild(pop);
        var r = input.getBoundingClientRect();
        pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
        pop.style.bottom = (innerHeight - r.top + 6) + 'px';
      }

      // Keyboard hints foot (sibling of .composer in existing markup, else inside root)
      var hints = document.createElement('div'); hints.className = 'cv2-hints composer-foot';
      hints.innerHTML = '<span><kbd>Enter</kbd> send</span><span><kbd>Shift</kbd>+<kbd>Enter</kbd> new line</span><span><kbd>/</kbd> skills &amp; commands</span><span><kbd>Esc</kbd> close menus</span>';
      var footHost = root.parentElement && root.parentElement.querySelector('.composer-foot');
      (footHost || root).appendChild(hints);

      function onInput() { autoGrow(); syncSend(); var q = slashQuery(); if (q !== null) { idx = 0; openSlash(false); call(hooks, 'onSlashQuery', q); } else closeSlash(); }
      function onKey(e) {
        if (pop && items.length) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; openSlash(true); return; }
          if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); pick(items[idx]); return; }
          if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return; }
        }
        if (e.key === 'Enter' && !e.shiftKey) { if (submit()) e.preventDefault(); }
        if (e.key === 'Escape') closeSlash();
      }
      input.addEventListener('input', onInput);
      input.addEventListener('keydown', onKey);
      input.addEventListener('blur', function () { setTimeout(closeSlash, 150); });

      var api = {
        destroy: function () { safe(function () { input.removeEventListener('input', onInput); input.removeEventListener('keydown', onKey); closeSlash(); modeWrap.remove(); hints.remove(); chipsEl.remove(); root.classList.remove('cv2'); delete root.dataset.cv2Init; delete root._cv2; }); },
        focus: function () { safe(function () { input.focus(); }); },
        setMode: setMode, getMode: function () { return mode; },
        openSlash: function () { safe(function () { input.focus(); if (slashQuery() === null) { input.value = (input.value ? input.value.replace(/\s*$/, ' ') : '') + '/'; } openSlash(true); }); },
        setStreaming: function () { syncSend(); },
        setAttachments: renderChips,
        refresh: function () { autoGrow(); syncSend(); }
      };
      root._cv2 = api; if (root.dataset) root.dataset.cv2Init = '1';
      safe(function () { autoGrow(); syncSend(); var a = hooks.attachments && hooks.attachments(); if (Array.isArray(a)) renderChips(a); });
      return api;
    } catch (e) { return null; }
  }
  window.initComposerV2 = initComposerV2;
})();
