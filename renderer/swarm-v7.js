/* ============================================================
   swarm-v7.js — Swarm Mode v2: topology-first command centre.
   Real parallel jcode agent runs (existing chat bridge), rendered
   as a zoomable/pannable node graph around a Lead Orchestrator,
   with an agent inspector drawer, live telemetry sparklines and
   a handoff replay scrubber. Loaded after workspace-v3.js.
   ============================================================ */
(function () {
  'use strict';
  var root0 = document.getElementById('codeRoot');
  if (!root0) return;

  var COLORS = ['#22d3ee', '#a78bfa', '#4ade80', '#f2a65a', '#f472b6', '#38bdf8'];
  var VW = 1000, VH = 620, HUB = { x: 500, y: 300 };
  var S = {
    agents: [], subscribed: false, timer: null, synthesized: false,
    logEntries: [], history: [], samples: [], replay: -1,
    tools: { 'GitHub': false, 'Python Sandbox': true, 'Web Search': true, 'Vector DB': false },
    view: { scale: 1, x: 0, y: 0 }, selectedId: null, dirty: false, lastTokTotal: 0, lastSampleT: 0
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api() { return window.jcodeAPI || null; }
  function getCwd() {
    try {
      var w = window.__wsV3;
      if (w && w.WS && w.WS.cwd) return w.WS.cwd;
      var d = window.__jcodeDesk;
      if (d && typeof d.getCwd === 'function') { var c = d.getCwd(); if (c) return c; }
      var st = (JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').settings) || {};
      return st.cwd || undefined;
    } catch (e) { return undefined; }
  }
  function providerModel() {
    try {
      var st = (JSON.parse(localStorage.getItem('jcode-desktop-v1') || '{}').settings) || {};
      var p = st.provider && st.provider !== 'auto' ? st.provider : undefined;
      var m = st.model || undefined;
      if (window.__normModelForProvider && p && m) { try { m = window.__normModelForProvider(p, m); } catch (e) {} }
      return { provider: p, model: m };
    } catch (e) { return {}; }
  }
  function modelLabelFor(a) {
    var pm = providerModel();
    var m = (a && a.model) || pm.model;
    var p = (a && a.provider) || pm.provider;
    if (m) return m + (p ? ' · ' + p : '');
    return p ? ('provider: ' + p + ' (default model)') : 'jcode default model';
  }
  function nowT() { try { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch (e) { return ''; } }
  function fmtElapsed(ms) { var s = Math.max(0, ms / 1000); return s < 60 ? s.toFixed(1) + 's' : Math.floor(s / 60) + 'm ' + Math.floor(s % 60) + 's'; }
  function fmtTok(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n)); }
  function badgeFor(a) {
    if (a.status === 'working') return a.phase === 'thinking' ? ['Thinking', 'thinking'] : ['Executing', 'executing'];
    if (a.status === 'handoff') return ['Handoff', 'handoff'];
    if (a.status === 'done') return ['Done', 'done'];
    if (a.status === 'error') return ['Error', 'error'];
    if (a.status === 'paused') return ['Paused', ''];
    if (a.status === 'stopped') return ['Stopped', ''];
    return ['Idle', ''];
  }

  /* ---------- DOM ---------- */
  var NAV = [
    ['dashboard', 'Dashboard', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>'],
    ['topology', 'Swarm Topology', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2.6"/><circle cx="4" cy="5" r="1.8"/><circle cx="20" cy="5" r="1.8"/><circle cx="4" cy="19" r="1.8"/><circle cx="20" cy="19" r="1.8"/><path d="M10.2 10.2 5.8 6.5M13.8 10.2l4.4-3.7M10.2 13.8l-4.4 3.7M13.8 13.8l4.4 3.7"/></svg>'],
    ['registry', 'Agent Registry', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.8-2.8 3-4.2 5.5-4.2s4.7 1.4 5.5 4.2M16 5.5a3.2 3.2 0 0 1 0 5.9M17.5 14.9c1.6.5 2.7 1.8 3.2 4.1"/></svg>'],
    ['pipelines', 'Task Pipelines', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16M4 12h10M4 19h13"/></svg>'],
    ['memory', 'Memory & Knowledge', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2.4"/><circle cx="5" cy="6" r="1.7"/><circle cx="19" cy="7" r="1.7"/><circle cx="7" cy="19" r="1.7"/><circle cx="18" cy="18" r="1.7"/><path d="M10.4 10.6 6.3 7.4M13.8 10.8l3.8-2.6M10.6 13.8l-2.3 3.8M14 13.6l2.7 3"/></svg>'],
    ['tools', 'Tool Integrations', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.5 6.5a3.5 3.5 0 0 0-4.9 4.4L3 17.5V21h3.5l6.6-6.6a3.5 3.5 0 0 0 4.4-4.9l-2.8 2.8-2.4-.6-.6-2.4 2.8-2.8z"/></svg>'],
    ['logs', 'Logs & Telemetry', '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16M4 10h16M4 15h10M4 20h13"/></svg>']
  ];
  var root = document.createElement('div');
  root.id = 'swarmRoot';
  root.innerHTML =
    '<aside class="swarm-nav">' +
      '<div class="swarm-brand"><div class="mark"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.8"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M10.2 10.2 6.4 6.4M13.8 10.2l3.8-3.8M10.2 13.8l-3.8 3.8M13.8 13.8l3.8 3.8"/></svg></div>' +
      '<div class="btxt"><b>Swarm</b><small>command centre</small></div></div>' +
      '<nav class="swarm-navlist">' + NAV.map(function (n) {
        return '<button type="button" class="swarm-navbtn' + (n[0] === 'topology' ? ' on' : '') + '" data-view="' + n[0] + '">' + n[2] + '<span>' + n[1] + '</span></button>';
      }).join('') + '</nav>' +
      '<div class="swarm-navspacer"></div>' +
      '<div class="swarm-gauges">' +
        '<div class="swarm-gauge"><svg width="58" height="58" viewBox="0 0 58 58"><circle cx="29" cy="29" r="24" fill="none" style="stroke:var(--v2-border)" stroke-width="5"/><circle id="swarmHealthRing" cx="29" cy="29" r="24" fill="none" style="stroke:var(--v2-accent)" stroke-width="5" stroke-linecap="round" stroke-dasharray="150.8" stroke-dashoffset="150.8"/></svg>' +
        '<div class="gtext"><div class="glabel">Swarm health</div><div class="gval" id="swarmHealthVal">idle</div></div></div>' +
        '<div class="swarm-gauge"><div class="gtext"><div class="glabel">Compute (est.)</div><div class="gval" id="swarmCostVal">0 tok · $0.00</div></div></div>' +
      '</div>' +
    '</aside>' +
    '<div class="swarm-main">' +
      '<div class="swarm-topbar">' +
        '<span class="swarm-viewname" id="swarmViewName">Swarm Topology</span>' +
        '<button class="swarm-btn" id="swarmSynth" type="button" disabled>✦ Synthesize (Lead)</button>' +
        '<button class="swarm-btn danger" id="swarmStop" type="button">Stop all</button>' +
        '<button class="swarm-btn" id="swarmClose" type="button" title="Close swarm mode">✕</button>' +
      '</div>' +
      '<div class="swarm-content">' +
        '<section class="swarm-view" id="swarmView-dashboard"><div class="swarm-pad" style="flex:1">' +
          '<div class="swarm-kpis" id="swarmKpis"></div>' +
          '<div class="swarm-panel"><h3>Recent handoffs</h3><div id="swarmDashLog"></div></div>' +
        '</div></section>' +
        '<section class="swarm-view on" id="swarmView-topology">' +
          '<div class="swarm-stage" id="swarmStage">' +
            '<div class="swarm-canvas-inner" id="swarmCanvasInner">' +
              '<svg class="swarm-spokes" id="swarmSpokes" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="none" aria-hidden="true"></svg>' +
              '<div class="swarm-hub" id="swarmHub" style="left:' + HUB.x + 'px;top:' + HUB.y + 'px"><b>LEAD<br>ORCHESTRATOR</b><small id="swarmHubSub">idle</small></div>' +
              '<div id="swarmNodes"></div>' +
            '</div>' +
            '<div class="swarm-ticker" id="swarmTicker"></div>' +
            '<div class="swarm-zoomctl"><button type="button" id="swarmZoomIn" title="Zoom in">+</button><button type="button" id="swarmZoomOut" title="Zoom out">−</button><button type="button" id="swarmZoomFit" title="Fit view" style="width:auto;padding:0 10px;font-size:12px">Fit</button></div>' +
          '</div>' +
        '</section>' +
        '<section class="swarm-view" id="swarmView-registry"><div class="swarm-pad" style="flex:1"><div class="swarm-panel" style="margin:0"><h3>Agent Registry</h3><div id="swarmRegistry"></div></div></div></section>' +
        '<section class="swarm-view" id="swarmView-pipelines"><div class="swarm-pad" style="flex:1"><div class="swarm-kanban" id="swarmKanban"></div></div></section>' +
        '<section class="swarm-view" id="swarmView-memory"><div class="swarm-pad" style="flex:1">' +
          '<div class="swarm-panel"><h3>Shared memory graph</h3><svg class="memory-graph" id="swarmMemGraph" viewBox="0 0 1000 340" preserveAspectRatio="xMidYMid meet"></svg></div>' +
          '<div class="swarm-panel"><h3>Memory buffers</h3><div id="swarmMemBuffers"></div></div>' +
        '</div></section>' +
        '<section class="swarm-view" id="swarmView-tools"><div class="swarm-pad" style="flex:1"><div class="swarm-tools-grid" id="swarmTools"></div>' +
          '<p style="margin-top:12px;font-size:12px;color:#94a3b8">Toggles are UI state only — tool access itself is granted by the jcode agent run, not by these switches.</p></div></section>' +
        '<section class="swarm-view" id="swarmView-logs"><div class="swarm-pad" style="flex:1"><div class="swarm-panel" style="margin:0"><h3>Logs &amp; Telemetry</h3><div id="swarmLogListAll"></div></div></div></section>' +
        '<aside class="swarm-inspector" id="swarmInspector">' +
          '<div class="swarm-insp-head"><div class="swarm-orb" id="inspOrb" style="--sc:var(--v2-accent)">?</div>' +
            '<div><div class="swarm-nodename" id="inspName">Agent</div><div class="swarm-noderole" id="inspRole">—</div><div class="swarm-nodemodel" id="inspModel"></div></div>' +
            '<span class="swarm-badge executing" id="inspBadge">Idle</span>' +
            '<button class="swarm-btn x" id="inspClose" type="button" title="Close inspector" style="margin-left:8px;height:30px;padding:0 11px">✕</button></div>' +
          '<div class="swarm-insp-body">' +
            '<div class="swarm-insp-sec"><h5>Live thought / activity stream</h5><div class="swarm-stream" id="inspStream"></div></div>' +
            '<div class="swarm-insp-sec"><h5>Shared memory buffer</h5><div class="swarm-membar"><i id="inspMemBar" style="width:0%"></i></div><div id="inspMemTxt" style="font-size:12px;color:#94a3b8;margin-top:5px;font-family:ui-monospace,Consolas,monospace">0 KB</div></div>' +
            '<div class="swarm-insp-sec"><h5>Connected tools</h5><div class="swarm-toolchips" id="inspTools"></div></div>' +
            '<div class="swarm-insp-sec"><h5>Assignment</h5><div id="inspFile" style="font-family:ui-monospace,Consolas,monospace;font-size:12.5px;color:#7dd3fc"></div>' +
            '<div id="inspMetrics" style="font-size:12px;color:#94a3b8;margin-top:5px;font-family:ui-monospace,Consolas,monospace"></div></div>' +
            '<div class="swarm-insp-sec"><h5>Manual override</h5><div class="swarm-insp-controls">' +
              '<button class="swarm-btn" id="inspPause" type="button">Pause</button>' +
              '<button class="swarm-btn" id="inspReroute" type="button">Re-route slice</button></div>' +
              '<div class="swarm-injectrow" style="margin-top:9px"><input type="text" id="inspInject" placeholder="Inject a prompt into this agent…"><button class="swarm-btn primary" id="inspInjectBtn" type="button">Inject</button></div>' +
            '</div>' +
          '</div>' +
        '</aside>' +
      '</div>' +
      '<div class="swarm-composer">' +
        '<select id="swarmCount" aria-label="Number of agents" title="Number of parallel agents"><option>2</option><option selected>3</option><option>4</option><option>5</option><option>6</option></select>' +
        '<input type="text" id="swarmTask" placeholder="Describe the task for the swarm… (Enter to launch)" value="a bouncing-ball game page with a score counter" aria-label="Shared task for the swarm">' +
        '<button class="swarm-btn primary" id="swarmLaunch" type="button">▶ Launch swarm</button>' +
      '</div>' +
      '<div class="swarm-telemetry">' +
        '<div class="swarm-spark"><span class="lab">Token velocity</span><canvas id="swarmSparkTok" width="460" height="76"></canvas></div>' +
        '<div class="swarm-spark"><span class="lab">Active agent load</span><canvas id="swarmSparkLoad" width="460" height="76"></canvas></div>' +
        '<div class="swarm-scrub"><span class="lab"><span>Replay timeline — handoffs</span><button class="swarm-btn" id="swarmLiveBtn" type="button" style="height:22px;padding:0 10px;font-size:11px">● Live</button></span>' +
        '<input type="range" id="swarmScrub" min="0" max="0" value="0"><span class="detail" id="swarmScrubDetail">Live — drag to replay handoffs</span></div>' +
      '</div>' +
    '</div>';
  root0.appendChild(root);

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var stageEl = $('#swarmStage', root), innerEl = $('#swarmCanvasInner', root), nodesEl = $('#swarmNodes', root);
  var spokesSvg = $('#swarmSpokes', root), hubEl = $('#swarmHub', root), hubSub = $('#swarmHubSub', root);
  var taskInput = $('#swarmTask', root), countSel = $('#swarmCount', root);
  var synthBtn = $('#swarmSynth', root), tickerEl = $('#swarmTicker', root);
  var inspEl = $('#swarmInspector', root);

  /* ---------- agents ---------- */
  function makeAgent(o) {
    o = o || {};
    return {
      id: o.id || ('a' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)),
      runId: o.runId || null, sessionId: null,
      name: o.name || 'Agent', role: o.role || '', file: o.file || '—', prompt: o.prompt || '',
      color: o.color || COLORS[0], status: o.status || 'idle', phase: '',
      output: '', activity: o.activity || 'Idle', events: [], tokens: 0,
      startedAt: 0, endedAt: 0, firstAt: 0, el: null, lineEl: null, packets: [], _x: 0, _y: 0
    };
  }
  function templateAgents() {
    var n = parseInt(countSel.value, 10) || 3, out = [];
    for (var i = 0; i < n; i++) {
      out.push(makeAgent({ name: 'Agent ' + (i + 1), role: 'Writer · part ' + (i + 1) + '/' + n, file: 'swarm-out/part-' + (i + 1) + '.md', color: COLORS[i % COLORS.length] }));
    }
    return out;
  }
  S.agents = templateAgents();

  function layoutAgents() {
    var n = S.agents.length;
    S.agents.forEach(function (a, i) {
      var ang = (-90 + i * (360 / Math.max(1, n))) * Math.PI / 180;
      a._x = HUB.x + 365 * Math.cos(ang);
      a._y = HUB.y + 208 * Math.sin(ang);
    });
  }
  function bezier(x, y) {
    var dx = x - HUB.x;
    return 'M' + HUB.x + ' ' + HUB.y + ' C ' + (HUB.x + dx * 0.45).toFixed(1) + ' ' + HUB.y + ', ' + (x - dx * 0.45).toFixed(1) + ' ' + y + ', ' + x.toFixed(1) + ' ' + y.toFixed(1);
  }

  /* ---------- topology rendering ---------- */
  function nodeMetrics(a) {
    var lat = a.firstAt ? Math.round(a.firstAt - a.startedAt) + 'ms first-token' : (a.startedAt ? fmtElapsed(Date.now() - a.startedAt) : '—');
    return fmtTok(a.tokens) + ' tok · ' + lat;
  }
  function buildNodes() {
    layoutAgents();
    nodesEl.innerHTML = ''; spokesSvg.innerHTML = '';
    var svgNS = 'http://www.w3.org/2000/svg';
    S.agents.forEach(function (a, i) {
      var path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', bezier(a._x, a._y));
      path.setAttribute('class', 'swarm-spoke');
      var pid = 'swarm-path-' + a.id;
      path.id = pid;
      spokesSvg.appendChild(path);
      a.lineEl = path;
      a.packets = [];
      for (var k = 0; k < 2; k++) {
        var c = document.createElementNS(svgNS, 'circle');
        c.setAttribute('r', '4.5');
        c.setAttribute('class', 'swarm-packet');
        c.style.setProperty('--sc', a.color);
        c.style.display = 'none';
        var anim = document.createElementNS(svgNS, 'animateMotion');
        anim.setAttribute('dur', (2.1 + (i % 3) * 0.7 + k * 0.9) + 's');
        anim.setAttribute('begin', (-(i * 0.6 + k * 1.1)).toFixed(1) + 's');
        anim.setAttribute('repeatCount', 'indefinite');
        var mp = document.createElementNS(svgNS, 'mpath');
        mp.setAttribute('href', '#' + pid);
        anim.appendChild(mp); c.appendChild(anim);
        spokesSvg.appendChild(c);
        a.packets.push(c);
      }
      var node = document.createElement('div');
      node.className = 'swarm-node';
      node.style.left = a._x + 'px'; node.style.top = a._y + 'px';
      node.style.setProperty('--sc', a.color);
      node.dataset.agentId = a.id;
      node.innerHTML =
        '<div class="swarm-node-top"><div class="swarm-orb">' + esc(a.name.split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase()) + '</div>' +
        '<div><div class="swarm-nodename">' + esc(a.name) + '</div><div class="swarm-noderole">' + esc(a.role) + '</div></div>' +
        '<span class="swarm-badge"></span></div>' +
        '<div class="swarm-nodefile">📄 ' + esc(a.file) + '</div>' +
        '<div class="swarm-nodemodel"></div>' +
        '<div class="swarm-nodeact"></div>' +
        '<div class="swarm-nodemetrics"><span class="nm-tok"></span><span class="nm-act"></span></div>';
      node.addEventListener('click', function () { openInspector(a.id); });
      node.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      nodesEl.appendChild(node);
      a.el = {
        node: node,
        badge: $('.swarm-badge', node),
        act: $('.swarm-nodeact', node),
        file: $('.swarm-nodefile', node),
        model: $('.swarm-nodemodel', node),
        tok: $('.nm-tok', node),
        act2: $('.nm-act', node)
      };
      updateNode(a);
    });
    updateHub();
  }
  function updateNode(a) {
    if (!a.el) return;
    var visual = a.status;
    if (S.replay >= 0 && S.history[S.replay]) {
      var snap = S.history[S.replay].statuses[a.id];
      if (snap) visual = snap;
    }
    var probe = Object.assign({}, a, { status: visual });
    var b = badgeFor(probe);
    a.el.badge.className = 'swarm-badge ' + (visual === 'working' ? b[1] : visual === 'handoff' ? 'handoff' : visual === 'done' ? 'done' : visual === 'error' ? 'error' : '');
    a.el.badge.textContent = visual === 'working' ? b[0] : (visual === 'handoff' ? 'Handoff' : visual === 'done' ? 'Done' : visual === 'error' ? 'Error' : visual === 'paused' ? 'Paused' : visual === 'stopped' ? 'Stopped' : 'Idle');
    a.el.node.className = 'swarm-node' + (visual === 'working' ? ' working' : visual === 'handoff' ? ' handoff' : visual === 'done' ? ' done' : visual === 'error' ? ' error' : '') + (S.selectedId === a.id ? ' selected' : '');
    if (a.el.model) a.el.model.textContent = '🧠 ' + modelLabelFor(a);
    a.el.act.textContent = a.activity || '';
    a.el.file.textContent = '📄 ' + a.file;
    a.el.tok.textContent = fmtTok(a.tokens) + ' tok';
    a.el.act2.textContent = a.startedAt ? (a.status === 'working' ? fmtElapsed(Date.now() - a.startedAt) : a.endedAt ? fmtElapsed(a.endedAt - a.startedAt) : '') : '';
    if (a.lineEl) a.lineEl.setAttribute('class', 'swarm-spoke' + (visual === 'working' ? ' working' : visual === 'handoff' ? ' handoff' : visual === 'done' ? ' done' : visual === 'error' ? ' error' : ''));
    var showPackets = (visual === 'working' || visual === 'handoff');
    a.packets.forEach(function (p) { p.style.display = showPackets ? '' : 'none'; });
    var _allTerminal = S.agents.length > 0 && S.agents.every(function (x) { return x.status === 'done' || x.status === 'error' || x.status === 'stopped'; });
    var _anyDone = S.agents.some(function (x) { return x.status === 'done'; });
    synthBtn.disabled = !(_allTerminal && _anyDone && !S.synthesized);
    updateHub();
  }
  function updateHub() {
    var working = S.agents.filter(function (a) { return a.status === 'working'; }).length;
    var done = S.agents.filter(function (a) { return a.status === 'done'; }).length;
    hubSub.textContent = working ? working + ' active' : (S.agents.length ? done + '/' + S.agents.length + ' done' : 'idle');
    root.classList.toggle('any-running', working > 0);
  }
  function updateAllNodes() { S.agents.forEach(updateNode); }

  /* zoom / pan */
  function applyView() { innerEl.style.transform = 'translate(' + S.view.x + 'px,' + S.view.y + 'px) scale(' + S.view.scale + ')'; }
  function fitView() {
    var r = stageEl.getBoundingClientRect();
    if (!r.width) return;
    var k = Math.min((r.width - 40) / VW, (r.height - 40) / VH);
    S.view.scale = Math.max(0.3, Math.min(1.6, k));
    S.view.x = (r.width - VW * S.view.scale) / 2;
    S.view.y = (r.height - VH * S.view.scale) / 2;
    applyView();
  }
  stageEl.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = stageEl.getBoundingClientRect();
    var mx = e.clientX - r.left, my = e.clientY - r.top;
    var f = Math.exp(-e.deltaY * 0.0012);
    var ns = Math.max(0.35, Math.min(2.6, S.view.scale * f));
    var ratio = ns / S.view.scale;
    S.view.x = mx - (mx - S.view.x) * ratio;
    S.view.y = my - (my - S.view.y) * ratio;
    S.view.scale = ns;
    applyView();
  }, { passive: false });
  var pan = null;
  stageEl.addEventListener('mousedown', function (e) {
    if (e.target.closest('.swarm-node') || e.target.closest('.swarm-zoomctl')) return;
    pan = { x: e.clientX, y: e.clientY, vx: S.view.x, vy: S.view.y };
  });
  window.addEventListener('mousemove', function (e) {
    if (!pan) return;
    S.view.x = pan.vx + (e.clientX - pan.x);
    S.view.y = pan.vy + (e.clientY - pan.y);
    applyView();
  });
  window.addEventListener('mouseup', function () { pan = null; });
  $('#swarmZoomIn', root).addEventListener('click', function () { S.view.scale = Math.min(2.6, S.view.scale * 1.2); applyView(); });
  $('#swarmZoomOut', root).addEventListener('click', function () { S.view.scale = Math.max(0.35, S.view.scale / 1.2); applyView(); });
  $('#swarmZoomFit', root).addEventListener('click', fitView);

  /* ---------- logging / history / ticker ---------- */
  function statusesSnapshot() {
    var o = {};
    S.agents.forEach(function (a) { o[a.id] = a.status; });
    return o;
  }
  function logEntry(from, to, color, text) {
    var entry = { time: nowT(), from: from, to: to, color: color, text: text };
    S.logEntries.push(entry);
    S.history.push({ label: from + ' → ' + to, statuses: statusesSnapshot(), text: text });
    var scrub = $('#swarmScrub', root);
    scrub.max = String(Math.max(0, S.history.length - 1));
    var d = document.createElement('div');
    d.className = 'swarm-log-entry';
    d.innerHTML = '<span class="when">' + esc(entry.time) + '</span>' +
      '<span class="swarm-chip" style="background:' + esc(color) + '">' + esc(from) + '</span>→' +
      '<span class="swarm-chip to" style="color:' + esc(color) + ';border-color:' + esc(color) + '">' + esc(to) + '</span>' +
      '<div style="margin-top:3px">' + esc(text) + '</div>';
    var all = $('#swarmLogListAll', root);
    if (all) { all.appendChild(d.cloneNode(true)); all.parentElement.scrollTop = all.parentElement.scrollHeight; }
    tickerEl.innerHTML = '';
    S.logEntries.slice(-3).forEach(function (e2) {
      var t = document.createElement('div');
      t.className = 'tick';
      t.textContent = e2.from + ' → ' + e2.to + ': ' + e2.text;
      tickerEl.appendChild(t);
    });
    S.dirty = true;
  }

  /* ---------- inspector ---------- */
  var TOOLS_BY_ROLE = {
    'Researcher': ['Web Search', 'Vector DB'], 'Coder': ['GitHub', 'Python Sandbox'],
    'Reviewer': ['GitHub', 'Web Search'], 'Fact-Checker': ['Web Search', 'Vector DB'],
    'Deployer': ['GitHub', 'Python Sandbox'], 'Architect': ['GitHub'], 'Stylist': ['Web Search'],
    'Engineer': ['GitHub', 'Python Sandbox'], 'Lead': ['GitHub', 'Python Sandbox', 'Web Search', 'Vector DB']
  };
  function findAgentById(id) { for (var i = 0; i < S.agents.length; i++) if (S.agents[i].id === id) return S.agents[i]; return null; }
  function openInspector(id) {
    var a = findAgentById(id); if (!a) return;
    S.selectedId = id;
    $('#inspOrb', root).textContent = a.name.split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase();
    $('#inspOrb', root).style.setProperty('--sc', a.color);
    $('#inspOrb', root).style.background = a.color;
    $('#inspName', root).textContent = a.name;
    $('#inspRole', root).textContent = a.role;
    var inspModelEl = $('#inspModel', root); if (inspModelEl) inspModelEl.textContent = '🧠 ' + modelLabelFor(a);
    $('#inspFile', root).textContent = '📄 ' + a.file;
    var tools = TOOLS_BY_ROLE[a.role] || TOOLS_BY_ROLE[a.name] || ['Python Sandbox', 'Web Search'];
    $('#inspTools', root).innerHTML = tools.map(function (t) {
      var on = S.tools[t];
      return '<span class="swarm-toolchip" style="' + (on ? 'border-color:var(--v2-accent);color:var(--v2-accent-pressed)' : 'opacity:.55') + '">' + esc(t) + (on ? ' · connected' : ' · off') + '</span>';
    }).join('');
    $('#inspPause', root).textContent = a.status === 'paused' ? 'Resume' : 'Pause';
    inspEl.classList.add('open');
    updateAllNodes();
    refreshInspector();
  }
  function refreshInspector() {
    var a = findAgentById(S.selectedId);
    if (!a || !inspEl.classList.contains('open')) return;
    var b = badgeFor(a);
    var badge = $('#inspBadge', root);
    badge.className = 'swarm-badge ' + b[1];
    badge.textContent = b[0];
    var inspModelEl = $('#inspModel', root); if (inspModelEl) inspModelEl.textContent = '🧠 ' + modelLabelFor(a);
    var stream = $('#inspStream', root);
    var evs = a.events.slice(-14);
    stream.innerHTML = evs.length
      ? evs.map(function (e) { return '<div class="sev">[' + esc(e.time) + '] ' + esc(e.text) + '</div>'; }).join('')
      : '<div class="sev">No activity yet for this agent.</div>';
    var kb = (a.output.length / 1024).toFixed(1);
    var pct = Math.min(100, a.output.length / 80);
    $('#inspMemBar', root).style.width = pct + '%';
    $('#inspMemTxt', root).textContent = kb + ' KB of shared buffer · ' + fmtTok(a.tokens) + ' tokens · ' + a.events.length + ' events';
    $('#inspMetrics', root).textContent = fmtTok(a.tokens) + ' tok · ' + (a.firstAt ? Math.round(a.firstAt - a.startedAt) + 'ms first-token' : '— latency') + ' · ' + (a.startedAt ? fmtElapsed((a.endedAt || Date.now()) - a.startedAt) : '—');
    $('#inspPause', root).textContent = a.status === 'paused' ? 'Resume' : 'Pause';
  }
  $('#inspClose', root).addEventListener('click', function () {
    inspEl.classList.remove('open'); S.selectedId = null; updateAllNodes();
  });

  /* ---------- spawning: generic parallel writers for any task ---------- */
  function presetDefs(task) {
    var angles = [
      'the first distinct aspect of the task',
      'a second, complementary aspect of the task',
      'another distinct aspect of the task',
      'a further distinct aspect of the task',
      'one more distinct aspect of the task',
      'a final distinct aspect of the task'
    ];
    var n = parseInt(countSel.value, 10) || 3, out = [];
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var file = 'swarm-out/part-' + (idx + 1) + '.md';
        out.push({ name: 'Agent ' + (idx + 1), role: 'Writer · part ' + (idx + 1) + '/' + n, file: file,
          prompt: 'You are one of ' + n + ' parallel agents working as a swarm. Shared task: ' + task + '\nYour slice ONLY: part ' + (idx + 1) + ' of ' + n + ' — cover ' + (angles[idx] || 'a distinct aspect of the task') + '; assume the others cover the rest, and do not duplicate their work. Write your part to ' + file + ' (create the swarm-out folder if needed). Do not edit any other file. Verify by reading it back, then reply with a 1-line summary.' });
      })(i);
    }
    return out;
  }
  function subscribe() {
    if (S.subscribed || !api() || typeof api().onChatEvent !== 'function') return;
    api().onChatEvent(onEvent);
    S.subscribed = true;
  }
  function findByRun(id) { for (var i = 0; i < S.agents.length; i++) if (S.agents[i].runId === id) return S.agents[i]; return null; }
  function tail(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? '…' + s.slice(s.length - n) : s; }
  function pushEvent(a, text) { a.events.push({ time: nowT(), text: text }); if (a.events.length > 60) a.events.shift(); }
  function onEvent(ev) {
    var a = findByRun(ev && ev.id);
    if (!a) return;
    if (ev.type === 'raw' && ev.data && (ev.data.session_id || ev.data.sessionId)) { a.sessionId = ev.data.session_id || ev.data.sessionId; return; }
    if (a.status === 'paused') return;
    if (ev.type === 'text' || ev.type === 'stderr') {
      if (!a.firstAt && a.startedAt) a.firstAt = Date.now();
      a.phase = 'executing';
      a.output += ev.text || '';
      a.tokens += (ev.text || '').length / 4;
      a.activity = tail(a.output, 180);
      pushEvent(a, tail(ev.text, 160));
    } else if (ev.type === 'thinking') {
      if (!a.firstAt && a.startedAt) a.firstAt = Date.now();
      a.phase = 'thinking';
      a.tokens += (ev.text || '').length / 4;
      a.activity = 'thinking: ' + tail(ev.text, 150);
      pushEvent(a, 'thinking: ' + tail(ev.text, 140));
    } else if (ev.type === 'tool') {
      if (!a.firstAt && a.startedAt) a.firstAt = Date.now();
      a.phase = 'executing';
      var det = ev.detail ? ' ' + tail(typeof ev.detail === 'string' ? ev.detail : JSON.stringify(ev.detail), 90) : '';
      a.activity = '🔧 ' + (ev.name || 'tool') + det;
      a.tokens += det.length / 4;
      pushEvent(a, '🔧 ' + (ev.name || 'tool') + det);
    } else if (ev.type === 'error') {
      a.status = 'error'; a.endedAt = Date.now();
      a.activity = tail(ev.text || 'error', 180);
      pushEvent(a, 'error: ' + tail(ev.text, 140));
      logEntry(a.name, 'You', '#f87171', 'hit an error: ' + tail(ev.text || 'unknown error', 200));
    } else if (ev.type === 'done') {
      if (a.status === 'working') {
        a.status = 'handoff'; a.endedAt = Date.now();
        a.activity = 'Handoff — reporting back…';
        pushEvent(a, 'finished in ' + fmtElapsed(a.endedAt - (a.startedAt || a.endedAt)));
        logEntry(a.name, 'You', a.color, 'finished in ' + fmtElapsed(a.endedAt - (a.startedAt || a.endedAt)) + ': ' + tail(a.output, 220));
        setTimeout(function () {
          if (a.status === 'handoff') { a.status = 'done'; a.activity = 'Done in ' + fmtElapsed(a.endedAt - (a.startedAt || a.endedAt)) + ' — ' + tail(String(a.output || '').trim().split('\n')[0], 130); updateNode(a); refreshInspector(); S.dirty = true; }
        }, 2600);
      }
    } else {
      return;
    }
    updateNode(a);
    refreshInspector();
    S.dirty = true;
  }
  function spawn(a, message, isFollowUp) {
    if (!api()) { a.status = 'error'; a.activity = 'Electron bridge unavailable'; updateNode(a); return; }
    a.runId = 'swarm-' + a.id + '-' + Date.now();
    a.status = 'working'; a.phase = '';
    if (!a.startedAt) a.startedAt = Date.now();
    a.activity = isFollowUp ? 'Resuming…' : 'Launching agent…';
    updateNode(a); refreshInspector();
    var pm = providerModel();
    a.provider = pm.provider || ''; a.model = pm.model || '';
    updateNode(a); refreshInspector();
    try {
      api().sendChat({ id: a.runId, message: message, cwd: getCwd() || undefined, sessionId: a.sessionId || undefined, provider: pm.provider, model: pm.model });
    } catch (e) {
      a.status = 'error'; a.activity = tail(e && e.message, 160); updateNode(a);
    }
  }
  function stopAgent(a, silent) {
    if (a.status !== 'working' && a.status !== 'queued') return;
    try { if (api()) api().stopChat(a.runId); } catch (e) {}
    a.status = 'stopped'; a.endedAt = Date.now();
    a.activity = 'Stopped';
    updateNode(a); refreshInspector();
    if (!silent) logEntry(a.name, 'You', '#9c9688', 'was stopped');
  }
  function stopAll(silent) { S.agents.forEach(function (a) { stopAgent(a, silent); }); }

  /* ---------- launch / synthesize ---------- */
  function launch() {
    var task = taskInput.value.trim();
    if (!task) { taskInput.focus(); return; }
    if (!api()) { logEntry('Swarm', 'You', '#f87171', 'Electron bridge unavailable — swarm mode needs the desktop app.'); return; }
    stopAll(true);
    S.agents = []; S.synthesized = false; S.logEntries = []; S.history = []; S.samples = []; S.replay = -1;
    $('#swarmScrub', root).value = '0';
    $('#swarmLogListAll', root).innerHTML = '';
    tickerEl.innerHTML = '';
    var defs = presetDefs(task);
    var stamp = Date.now();
    defs.forEach(function (d, i) {
      var a = makeAgent({ name: d.name, role: d.role, file: d.file, prompt: d.prompt, color: COLORS[i % COLORS.length], status: 'queued', activity: 'Queued…' });
      a.runId = 'swarm-' + stamp + '-' + i;
      S.agents.push(a);
    });
    buildNodes();
    logEntry('You', 'Swarm', '#e07a52', task);
    logEntry('Orchestrator', 'All agents', '#e07a52', defs.length + ' agents launched in parallel on disjoint slices (no file conflicts). Model: ' + modelLabelFor(null) + '.');
    subscribe(); startTimer(); fitView();
    defs.forEach(function (d, i) {
      var a = S.agents[i];
      setTimeout(function () {
        logEntry('Orchestrator', a.name, a.color, 'assigned slice: ' + a.file);
        spawn(a, a.prompt, false);
      }, 350 + i * 350);
    });
  }
  function synthesize() {
    var done = S.agents.filter(function (a) { return a.status === 'done' || a.status === 'error' || a.status === 'stopped'; });
    if (!done.length || S.synthesized) return;
    S.synthesized = true;
    var summary = done.map(function (a) {
      return '### ' + a.name + ' (' + a.role + ', ' + a.status + ')\nFile: ' + a.file + '\nReport:\n' + String(a.output || '(no output)').slice(0, 1500);
    }).join('\n\n');
    var lead = makeAgent({
      name: 'Lead', role: 'Synthesis & integration', file: 'all slices', color: '#f2a65a', status: 'queued', activity: 'Queued…',
      prompt: 'You are the Lead agent closing out a parallel swarm. Shared goal: ' + taskInput.value.trim() + '\n\nTeam reports:\n' + summary + '\n\nRead the slice files in the current folder, fix any integration mismatches between them (you may edit files now), verify the combined result (e.g. node --check any JS, confirm HTML links its CSS/JS), and give the user a concise final summary of what was built.'
    });
    S.agents.push(lead);
    buildNodes(); layoutAgents(); buildNodes();
    logEntry('You', 'Lead', lead.color, 'asked to review all slices and integrate them');
    subscribe(); startTimer();
    setTimeout(function () {
      logEntry('Orchestrator', 'Lead', lead.color, 'assigned slice: all slices');
      spawn(lead, lead.prompt, false);
      fitView();
    }, 400);
  }

  /* ---------- inspector controls ---------- */
  $('#inspPause', root).addEventListener('click', function () {
    var a = findAgentById(S.selectedId); if (!a) return;
    if (a.status === 'paused') {
      a.status = 'queued';
      logEntry('You', a.name, a.color, 'resumed it');
      spawn(a, 'Continue your assigned slice (' + a.file + ') from where you left off and finish it, then verify and reply with a 1-line summary.', true);
    } else {
      stopAgent(a, true);
      a.status = 'paused'; a.activity = 'Paused by you';
      logEntry('You', a.name, a.color, 'paused it');
      updateNode(a); refreshInspector();
    }
  });
  $('#inspReroute', root).addEventListener('click', function () {
    var a = findAgentById(S.selectedId); if (!a) return;
    stopAgent(a, true);
    var slug = a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    var nf = 'swarm-out/reroute-' + slug + '.md';
    a.file = nf;
    logEntry('You', a.name, a.color, 're-routed its slice to ' + nf);
    spawn(a, 'RE-ROUTED SLICE: your original assignment is replaced. Shared task: ' + taskInput.value.trim() + '\nWrite your slice to ' + nf + ' instead (create swarm-out/ if needed), verify by reading it back, and reply with a 1-line summary. Do not edit other files.', true);
    if (a.el) a.el.file.textContent = '📄 ' + nf;
  });
  function inject() {
    var a = findAgentById(S.selectedId);
    var inp = $('#inspInject', root);
    var msg = inp.value.trim();
    if (!a || !msg) return;
    if (a.status === 'working') { logEntry('You', a.name, a.color, 'inject ignored while it is still working — stop it or wait for it to finish, then inject.'); return; }
    inp.value = '';
    logEntry('You', a.name, a.color, 'injected prompt: ' + tail(msg, 160));
    spawn(a, 'Additional instruction from the user: ' + msg, true);
  }
  $('#inspInjectBtn', root).addEventListener('click', inject);
  $('#inspInject', root).addEventListener('keydown', function (e) { if (e.key === 'Enter') inject(); });

  /* ---------- dynamic views ---------- */
  function totalTokens() { return S.agents.reduce(function (s, a) { return s + a.tokens; }, 0); }
  function renderDashboard() {
    var active = S.agents.filter(function (a) { return a.status === 'working' || a.status === 'handoff'; }).length;
    var done = S.agents.filter(function (a) { return a.status === 'done'; }).length;
    var lats = S.agents.filter(function (a) { return a.firstAt && a.startedAt; }).map(function (a) { return a.firstAt - a.startedAt; });
    var avgLat = lats.length ? Math.round(lats.reduce(function (x, y) { return x + y; }, 0) / lats.length) + 'ms' : '—';
    $('#swarmKpis', root).innerHTML =
      kpi('Active agents', active, S.agents.length + ' total') +
      kpi('Completed', done, 'slices finished') +
      kpi('Token throughput', fmtTok(totalTokens()), 'est. tokens') +
      kpi('Avg first-token latency', avgLat, 'across agents');
    function kpi(k, v, s) { return '<div class="swarm-kpi"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div></div>'; }
    var dash = $('#swarmDashLog', root);
    dash.innerHTML = '';
    S.logEntries.slice(-8).forEach(function (e) {
      var d = document.createElement('div');
      d.className = 'swarm-log-entry';
      d.innerHTML = '<span class="when">' + esc(e.time) + '</span><span class="swarm-chip" style="background:' + esc(e.color) + '">' + esc(e.from) + '</span>→<span class="swarm-chip to" style="color:' + esc(e.color) + ';border-color:' + esc(e.color) + '">' + esc(e.to) + '</span><div style="margin-top:3px">' + esc(e.text) + '</div>';
      dash.appendChild(d);
    });
    if (!S.logEntries.length) dash.innerHTML = '<div style="opacity:.7;font-size:13px">No handoffs yet — launch a swarm.</div>';
  }
  function renderRegistry() {
    var el = $('#swarmRegistry', root);
    if (!S.agents.length) { el.innerHTML = '<div style="opacity:.7">No agents.</div>'; return; }
    el.innerHTML = '<table class="swarm-table"><thead><tr><th>Agent</th><th>Role</th><th>Model</th><th>Status</th><th>Slice</th><th>Tokens</th><th>Elapsed</th></tr></thead><tbody>' +
      S.agents.map(function (a) {
        var b = badgeFor(a);
        return '<tr data-agent="' + esc(a.id) + '"><td><span class="swarm-chip" style="background:' + esc(a.color) + '">' + esc(a.name) + '</span></td><td>' + esc(a.role) + '</td><td style="font-family:ui-monospace,Consolas,monospace;font-size:12px">🧠 ' + esc(modelLabelFor(a)) + '</td>' +
          '<td><span class="swarm-badge ' + b[1] + '">' + b[0] + '</span></td><td style="font-family:ui-monospace,Consolas,monospace;font-size:12px">' + esc(a.file) + '</td>' +
          '<td>' + fmtTok(a.tokens) + '</td><td>' + (a.startedAt ? fmtElapsed((a.endedAt || Date.now()) - a.startedAt) : '—') + '</td></tr>';
      }).join('') + '</tbody></table>';
    el.querySelectorAll('tr[data-agent]').forEach(function (tr) {
      tr.addEventListener('click', function () { openInspector(tr.dataset.agent); });
    });
  }
  function renderPipelines() {
    var cols = [['Idle / queued', []], ['Executing', []], ['Handoff', []], ['Done', []]];
    S.agents.forEach(function (a) {
      var idx = a.status === 'working' ? 1 : a.status === 'handoff' ? 2 : a.status === 'done' || a.status === 'error' ? 3 : 0;
      cols[idx][1].push(a);
    });
    $('#swarmKanban', root).innerHTML = cols.map(function (c) {
      return '<div class="swarm-col"><h4>' + esc(c[0]) + ' (' + c[1].length + ')</h4>' + c[1].map(function (a) {
        return '<div class="swarm-kcard" data-agent="' + esc(a.id) + '" style="--sc:' + esc(a.color) + '"><b>' + esc(a.name) + '</b><span>' + esc(a.role) + ' · ' + esc(a.file) + ' · 🧠 ' + esc(modelLabelFor(a)) + '</span></div>';
      }).join('') + (c[1].length ? '' : '<div style="opacity:.55;font-size:12.5px">Nothing here</div>') + '</div>';
    }).join('');
    $('#swarmKanban', root).querySelectorAll('[data-agent]').forEach(function (c) {
      c.addEventListener('click', function () { openInspector(c.dataset.agent); });
    });
  }
  function renderMemory() {
    var svg = $('#swarmMemGraph', root);
    var cx = 500, cy = 170;
    var parts = [];
    S.agents.forEach(function (a, i) {
      var ang = (-90 + i * (360 / Math.max(1, S.agents.length))) * Math.PI / 180;
      var x = cx + 380 * Math.cos(ang), y = cy + 118 * Math.sin(ang);
      a._mx = x; a._my = y;
      parts.push('<line class="mem-edge" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>');
    });
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="34" fill="rgba(217,119,87,.16)" style="stroke:var(--v2-accent)"/><text class="mem-label" x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle">Shared</text><text class="mem-label" x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle">Memory</text>');
    S.agents.forEach(function (a) {
      parts.push('<circle class="mem-node" cx="' + a._mx.toFixed(1) + '" cy="' + a._my.toFixed(1) + '" r="30"/>');
      parts.push('<text class="mem-label" x="' + a._mx.toFixed(1) + '" y="' + (a._my - 1).toFixed(1) + '" text-anchor="middle">' + esc(a.name) + '</text>');
      parts.push('<text class="mem-sub" x="' + a._mx.toFixed(1) + '" y="' + (a._my + 14).toFixed(1) + '" text-anchor="middle">' + esc(fmtTok(a.tokens) + ' tok') + '</text>');
    });
    svg.innerHTML = parts.join('');
    $('#swarmMemBuffers', root).innerHTML = S.agents.map(function (a) {
      var pct = Math.min(100, a.output.length / 80);
      return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="width:110px;font-size:12.5px">' + esc(a.name) + '</span>' +
        '<div class="swarm-membar" style="flex:1"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
        '<span style="font-size:11.5px;color:#94a3b8;font-family:ui-monospace,Consolas,monospace">' + (a.output.length / 1024).toFixed(1) + ' KB</span></div>';
    }).join('') || '<div style="opacity:.7">No agents yet.</div>';
  }
  var TOOLS_INFO = [
    ['GitHub', 'Repositories, branches, PRs and issues. Used by builders and the Lead to inspect and ship code.'],
    ['Python Sandbox', 'Isolated code execution for data work, checks and quick experiments.'],
    ['Web Search', 'Live web access for research agents and fact-checking claims.'],
    ['Vector DB', 'Shared long-term memory store the swarm reads from and writes findings to.']
  ];
  function renderTools() {
    $('#swarmTools', root).innerHTML = TOOLS_INFO.map(function (t) {
      var on = !!S.tools[t[0]];
      return '<div class="swarm-tool"><div style="display:flex;align-items:center;gap:10px"><h4 style="margin:0">' + esc(t[0]) + '</h4>' +
        '<button type="button" class="swarm-switch' + (on ? ' on' : '') + '" data-tool="' + esc(t[0]) + '" aria-label="Toggle ' + esc(t[0]) + '"></button></div>' +
        '<p>' + esc(t[1]) + '</p><div style="font-size:11.5px;color:' + (on ? 'var(--v2-text-link)' : 'var(--v2-text-faint)') + '">' + (on ? '● connected (UI state)' : '○ disconnected') + '</div></div>';
    }).join('');
    $('#swarmTools', root).querySelectorAll('[data-tool]').forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.dataset.tool;
        S.tools[name] = !S.tools[name];
        logEntry('You', name, '#d97757', (S.tools[name] ? 'connected (UI state)' : 'disconnected (UI state)'));
        renderTools(); refreshInspector();
      });
    });
  }
  function renderDynamic() {
    renderDashboard(); renderRegistry(); renderPipelines(); renderMemory();
    var total = totalTokens();
    var health = S.agents.length ? Math.round(100 * S.agents.filter(function (a) { return a.status === 'done'; }).length / S.agents.length) : 0;
    var ring = $('#swarmHealthRing', root);
    if (ring) ring.style.strokeDashoffset = String(150.8 * (1 - health / 100));
    $('#swarmHealthVal', root).textContent = S.agents.length ? health + '% done' : 'idle';
    $('#swarmCostVal', root).textContent = fmtTok(total) + ' tok · $' + (total * 0.003 / 1000).toFixed(2);
  }

  /* ---------- telemetry ---------- */
  function themeColor(token, fallback) {
    try { var v = getComputedStyle(document.documentElement).getPropertyValue(token).trim(); return v || fallback; } catch (e) { return fallback; }
  }
  function drawSpark(canvas, values, color, maxV) {
    if (!canvas) return;
    var ctx2 = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx2.clearRect(0, 0, W, H);
    if (values.length < 2) { ctx2.fillStyle = themeColor('--v2-text-faint', '#878787'); ctx2.font = '20px ui-monospace,monospace'; ctx2.fillText('collecting…', 6, H / 2 + 7); return; }
    var mx = Math.max(maxV || 0, Math.max.apply(null, values) * 1.15, 1);
    ctx2.beginPath();
    values.forEach(function (v, i) {
      var x = (i / (values.length - 1)) * (W - 8) + 4;
      var y = H - 6 - (v / mx) * (H - 16);
      if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
    });
    ctx2.strokeStyle = color; ctx2.lineWidth = 3; ctx2.lineJoin = 'round'; ctx2.stroke();
    ctx2.lineTo(W - 4, H - 2); ctx2.lineTo(4, H - 2); ctx2.closePath();
    ctx2.fillStyle = color.charAt(0) === '#' ? color + '29' : color.replace('rgb', 'rgba').replace(')', ',0.16)');
    ctx2.fill();
  }
  function sampleTelemetry() {
    var now = Date.now();
    var total = totalTokens();
    var dt = S.lastSampleT ? (now - S.lastSampleT) / 1000 : 0.7;
    var vel = dt > 0 ? Math.max(0, (total - S.lastTokTotal) / dt) : 0;
    S.lastTokTotal = total; S.lastSampleT = now;
    var active = S.agents.filter(function (a) { return a.status === 'working' || a.status === 'handoff'; }).length;
    S.samples.push({ vel: vel, active: active });
    if (S.samples.length > 90) S.samples.shift();
    drawSpark($('#swarmSparkTok', root), S.samples.map(function (s) { return s.vel; }), themeColor('--v2-clay-500', '#d97757'));
    drawSpark($('#swarmSparkLoad', root), S.samples.map(function (s) { return s.active; }), themeColor('--v2-clay-700', '#b25436'), Math.max(3, S.agents.length));
  }

  /* ---------- replay scrubber ---------- */
  var scrubEl = $('#swarmScrub', root);
  function applyReplay(idx) {
    S.replay = idx;
    var detail = $('#swarmScrubDetail', root);
    if (idx < 0 || idx >= S.history.length) {
      detail.textContent = 'Live — drag to replay handoffs';
      updateAllNodes();
    } else {
      var h = S.history[idx];
      detail.textContent = 'Replay #' + (idx + 1) + '/' + S.history.length + ' · ' + h.label + ': ' + h.text;
      // dim/focus log entries in Logs view
      var all = $('#swarmLogListAll', root);
      if (all) Array.prototype.forEach.call(all.children, function (el, i) {
        el.classList.toggle('dim', i > idx);
        el.classList.toggle('hot', i === idx);
      });
      S.agents.forEach(function (a) { updateNode(a); });
    }
    refreshInspector();
  }
  scrubEl.addEventListener('input', function () {
    var idx = parseInt(scrubEl.value, 10) || 0;
    if (idx >= S.history.length - 1) { scrubEl.value = String(Math.max(0, S.history.length - 1)); applyReplay(-1); }
    else applyReplay(idx);
  });
  $('#swarmLiveBtn', root).addEventListener('click', function () {
    scrubEl.value = String(Math.max(0, S.history.length - 1));
    applyReplay(-1);
  });

  /* ---------- view switching ---------- */
  var VIEW_NAMES = { dashboard: 'Dashboard', topology: 'Swarm Topology', registry: 'Agent Registry', pipelines: 'Task Pipelines', memory: 'Memory & Knowledge Graph', tools: 'Tool Integrations', logs: 'Logs & Telemetry' };
  function setView(name) {
    root.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('on', b.dataset.view === name); });
    root.querySelectorAll('.swarm-view').forEach(function (v) { v.classList.toggle('on', v.id === 'swarmView-' + name); });
    $('#swarmViewName', root).textContent = VIEW_NAMES[name] || name;
    if (name === 'dashboard' || name === 'registry' || name === 'pipelines' || name === 'memory' || name === 'logs') renderDynamic();
    if (name === 'topology') { fitView(); }
  }
  root.querySelectorAll('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () { setView(b.dataset.view); });
  });

  /* ---------- timers ---------- */
  function startTimer() {
    if (S.timer) return;
    S.lastSampleT = Date.now();
    S.timer = setInterval(function () {
      S.agents.forEach(function (a) {
        if (a.el && (a.status === 'working' || a.status === 'queued') && a.startedAt) {
          a.el.act2.textContent = fmtElapsed(Date.now() - a.startedAt);
        }
      });
      sampleTelemetry();
      if (S.dirty) { S.dirty = false; renderDynamic(); refreshInspector(); }
      updateHub();
    }, 700);
  }
  function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

  /* ---------- wire up ---------- */
  $('#swarmLaunch', root).addEventListener('click', launch);
  synthBtn.addEventListener('click', synthesize);
  $('#swarmStop', root).addEventListener('click', function () { stopAll(false); });
  $('#swarmClose', root).addEventListener('click', closeSwarm);
  countSel.addEventListener('change', function () {
    if (S.agents.every(function (a) { return !a.startedAt; })) { S.agents = templateAgents(); buildNodes(); fitView(); }
  });
  taskInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') launch(); });
  window.addEventListener('resize', function () { if (root.classList.contains('open')) fitView(); });

  function openSwarm() {
    S.prevMode = document.body.classList.contains('mode-code') ? 'code' : 'chat';
    try { if (window.__wsV3 && window.__wsV3.setMode) window.__wsV3.setMode('code'); } catch (e) {}
    root.classList.add('open');
    if (!S.agents.length) buildNodes();
    startTimer();
    fitView();
    setTimeout(function () { fitView(); taskInput.focus(); }, 150);
  }
  function closeSwarm() {
    root.classList.remove('open'); stopTimer();
    try { if (window.__wsV3 && window.__wsV3.setMode) window.__wsV3.setMode(S.prevMode === 'code' ? 'code' : 'chat'); } catch (e) {}
  }
  window.__openSwarm = openSwarm;

  var swarmBtn = document.getElementById('swarmBtn');
  if (swarmBtn) swarmBtn.addEventListener('click', openSwarm);

  buildNodes();
  renderTools();
  renderDynamic();
})();
