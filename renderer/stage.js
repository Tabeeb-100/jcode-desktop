'use strict';
/* Visual Swarm Stage v2 — dark mesh topology (reference style).
   Hex cluster platforms per squad, nodes = agents, curved streams = messages.
   Public API: window.JStage = { onChatEvent, onSend, replayDemo, stopDemo } */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wrap = $('#stageWrap'), canvas = $('#stageCanvas');
  if (!wrap || !canvas) return;
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  let W = 800, H = 520;

  const ROLES = {
    coordinator: { label: 'Coordinator', color: '#f0a35e', glow: 'rgba(240,163,94,.30)', hex: '#d97c2b' },
    scout:       { label: 'Scout',       color: '#38bdf8', glow: 'rgba(56,189,248,.26)', hex: '#1899d6' },
    builder:     { label: 'Builder',     color: '#34d399', glow: 'rgba(52,211,153,.26)', hex: '#17a673' },
    tester:      { label: 'Tester',      color: '#a78bfa', glow: 'rgba(167,139,250,.28)', hex: '#7c5cd6' },
    reviewer:    { label: 'Reviewer',    color: '#fb7185', glow: 'rgba(251,113,133,.26)', hex: '#e04f68' },
    you:         { label: 'You',         color: '#94a3b8', glow: 'rgba(148,163,184,.24)', hex: '#64748b' },
  };
  const TOOL_ICON = { bash: '⌘', read: '◎', write: '✎', edit: '✎', grep: '⌕', web: '◐', browser: '◐', todo: '☰', swarm: '✳' };
  const toolIcon = (n) => { const s = String(n || '').toLowerCase(); for (const k in TOOL_ICON) if (s.includes(k)) return TOOL_ICON[k]; return '⚙'; };
  function roleForTool(name) {
    const n = String(name || '').toLowerCase();
    if (/read|grep|glob|search|list/.test(n)) return 'scout';
    if (/bash|terminal|run|exec/.test(n)) return 'scout';
    if (/test|build|lint/.test(n)) return 'tester';
    return 'builder';
  }

  /* ---- agents (nodes) ---- */
  function mkAgent(id, role, name) {
    return { id, role, name, x: 0, y: 0, hx: 0, hy: 0, nom: Math.random() * 6.28, ox: (Math.random() - .5) * 10, oy: (Math.random() - .5) * 8,
      status: 'idle', task: 'Waiting for work', detail: '', tool: '', progress: 0, burst: 0, selected: false, onPlatform: OFF[id] };
  }
  const OFF = { scout: [0, 0], builder: [0, 0], tester: [0, 0], reviewer: [0, 0], coord: [0, 0], you: [0, 0] };
  let agents = [];
  function platformPos() {
    /* 4 hex clusters + coordinator core + you, in the free area left of inspector */
    return {
      scout:  [W * 0.16, H * 0.36], builder: [W * 0.35, H * 0.29],
      tester: [W * 0.24, H * 0.64], reviewer: [W * 0.50, H * 0.60],
      coord:  [W * 0.34, H * 0.44], you:     [W * 0.34, H * 0.84],
    };
  }
  function layout(first) {
    const pos = platformPos();
    if (first || !agents.length) {
      agents = ['you', 'coord', 'scout', 'builder', 'tester', 'reviewer'].map((id) => {
        const role = id === 'coord' ? 'coordinator' : id;
        const a = mkAgent(id, role, id === 'coord' ? 'Coordinator' : ROLES[role].label);
        a.hx = pos[id][0]; a.hy = pos[id][1]; a.x = a.hx; a.y = a.hy;
        return a;
      });
    } else {
      agents.forEach((a) => { a.hx = pos[a.id][0]; a.hy = pos[a.id][1]; });
    }
  }
  const byId = (id) => agents.find((a) => a.id === id);
  const byRole = (r) => agents.find((a) => a.role === r);
  let packets = [], pulses = [], spark = new Array(42).fill(8), sparkTick = 0;

  function resize() {
    const r = wrap.getBoundingClientRect();
    W = Math.max(300, r.width); H = Math.max(260, r.height);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout(!agents.length);
  }
  new ResizeObserver(() => resize()).observe(wrap);

  /* ---- feed ---- */
  const feedEl = $('#feedList');
  function pushFeed(agent, tag, tagColor, html) {
    if (!feedEl || !agent) return;
    const it = document.createElement('div'); it.className = 'feed-item';
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    it.innerHTML = '<span class="fav" style="background:' + ROLES[agent.role].color + '">' + esc((agent.name || '?')[0].toUpperCase()) + '</span>' +
      '<span>' + html + '</span>' +
      (tag ? '<span class="ftag" style="background:' + tagColor + '22;color:' + tagColor + '">' + esc(tag) + '</span>' : '') +
      '<span class="ftime">' + esc(time) + '</span>';
    feedEl.prepend(it);
    while (feedEl.children.length > 40) feedEl.lastChild.remove();
  }

  /* ---- hud / pipeline / inspector ---- */
  const hudTask = $('#hudTask'), hudMeta = $('#hudMeta'), hudBar = $('#hudBar'), pipeEl = $('#pipeline'), inspEl = $('#inspector');
  const STEPS = ['Plan', 'Delegate', 'Execute', 'Verify', 'Review', 'Done'];
  let stepIdx = -1, inspected = null;
  function renderPipeline() {
    if (!pipeEl) return;
    pipeEl.innerHTML = STEPS.map((s, i) =>
      '<div class="pipe-step' + (i === stepIdx ? ' active' : i < stepIdx ? ' done' : '') + '">' +
      '<span class="pdot">' + (i < stepIdx ? '✓' : (i + 1)) + '</span>' + esc(s) + '</div>').join('');
  }
  const setStep = (i) => { stepIdx = i; renderPipeline(); };
  function bars(a) {
    const conf = a.status === 'done' ? 98 : a.status === 'working' ? 74 : a.status === 'thinking' ? 61 : 42;
    const attn = a.status === 'working' ? 92 : a.status === 'talking' ? 78 : 35;
    const bar = (label, v) => '<div class="insp-bar"><span>' + label + '</span><div class="insp-track"><i style="width:' + Math.round(v) + '%;background:' + ROLES[a.role].color + '"></i></div><span>' + Math.round(v) + '%</span></div>';
    return '<div class="insp-bars">' + bar('PROGRESS', a.progress) + bar('CONFIDENCE', conf) + bar('ATTENTION', attn) + '</div>';
  }
  function renderInspector(a) {
    if (!inspEl) return;
    a = a || inspected || byId('coord'); if (!a) return;
    inspected = a;
    inspEl.innerHTML = '<div class="insp-cap">Agent Inspector · ' + esc(a.id) + '</div>' +
      '<div class="insp-name" style="margin-top:4px">' + esc(ROLES[a.role].label) + ' <span style="color:' + ROLES[a.role].color + '">● ' + esc(a.status) + '</span></div>' +
      '<div class="insp-role">' + esc(a.name) + (a.tool ? ' · ' + esc(a.tool) : '') + '</div>' + bars(a) +
      '<div class="insp-task"><span class="insp-cap">Current task</span>' + esc(a.task) +
      (a.detail ? '<br><span style="color:#72829c">' + esc(a.detail) + '</span>' : '') + '</div>';
  }

  /* ---- packets along bezier streams ---- */
  function bez(p, t) {
    const mx = (p.f.x + p.t.x) / 2, my = Math.min(p.f.y, p.t.y) - 46;
    const u = 1 - p.p;
    return { x: u * u * p.f.x + 2 * u * p.p * mx + p.p * p.p * p.t.x,
             y: u * u * p.f.y + 2 * u * p.p * my + p.p * p.p * p.t.y, mx, my };
  }
  function sendPacket(fromId, toId, label, color) {
    const f = byId(fromId), t = byId(toId); if (!f || !t) return;
    const mx = (f.x + t.x) / 2, my = Math.min(f.y, t.y) - 46;
    packets.push({ f, t, p: 0, label: label || '', color: color || ROLES[f.role].color, mx, my });
  }
  const pulse = (a) => pulses.push({ a, r: 12, alpha: .6, color: ROLES[a.role].color });
  function setAgent(a, status, task, detail) {
    if (!a) return;
    if (status) a.status = status;
    if (task) a.task = task;
    if (detail !== undefined) a.detail = detail;
    if (inspected === a) renderInspector(a);
  }

  /* ---- drawing ---- */
  function hexPath(cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI / 3 * i - Math.PI / 6;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
  function drawPlatform(a, t) {
    if (a.id === 'you') return;
    const R = ROLES[a.role], r = a.role === 'coordinator' ? 56 : 50;
    hexPath(a.x, a.y, r);
    ctx.fillStyle = R.glow.replace(/[\d.]+\)$/, '.14)'); ctx.fill();
    ctx.strokeStyle = R.hex; ctx.globalAlpha = a.status === 'idle' ? .45 : .95; ctx.lineWidth = 1.6; ctx.stroke(); ctx.globalAlpha = 1;
    hexPath(a.x, a.y, r * 0.72);
    ctx.strokeStyle = R.color; ctx.globalAlpha = .28; ctx.lineWidth = 1; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function drawStream(f, t2, t) {
    const mx = (f.x + t2.x) / 2, my = Math.min(f.y, t2.y) - 46;
    const active = f.status !== 'idle' || t2.status !== 'idle';
    ctx.strokeStyle = active ? 'rgba(125,160,220,.5)' : 'rgba(125,160,220,.16)';
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.shadowColor = 'rgba(56,189,248,.6)'; ctx.shadowBlur = active ? 7 : 0;
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.quadraticCurveTo(mx, my, t2.x, t2.y); ctx.stroke();
    ctx.shadowBlur = 0;
    /* travelling dash sparkle */
    if (active) {
      const p = (t * 0.00055 + f.nom) % 1, u = 1 - p;
      const x = u * u * f.x + 2 * u * p * mx + p * p * t2.x, y = u * u * f.y + 2 * u * p * my + p * p * t2.y;
      ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.29); ctx.fill();
    }
  }
  function drawNode(a, t) {
    const R = ROLES[a.role];
    const r = a.role === 'coordinator' ? 17 : a.role === 'you' ? 14 : 15;
    const y = a.y + Math.sin(t * .002 + a.nom) * 2;
    /* satellite deco nodes */
    ctx.fillStyle = R.color;
    for (let k = 0; k < 3; k++) {
      const ang = t * .0007 + a.nom + k * 2.1;
      ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(a.x + Math.cos(ang) * (r + 13), y + Math.sin(ang) * (r + 13) * .62, 2.4, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(a.x - 4, y - 5, 2, a.x, y, r * 1.9);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.25, R.color); g.addColorStop(1, R.hex);
    if (a.selected || a.status === 'working') {
      ctx.strokeStyle = R.color; ctx.lineWidth = 2; ctx.globalAlpha = .55 + .3 * Math.sin(t * .006);
      ctx.beginPath(); ctx.arc(a.x, y, r + (a.selected ? 10 : 7), 0, 6.29); ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(a.x, y, r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#0b101c'; ctx.font = '700 ' + (r - 2) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(a.role === 'you' ? 'Y' : a.role === 'coordinator' ? '✳' : R.label[0], a.x, y + 1);
    if (a.burst > 0) { ctx.strokeStyle = R.color; ctx.globalAlpha = a.burst * .8; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(a.x, y, r + 12 + (1 - a.burst) * 18, 0, 6.29); ctx.stroke(); ctx.globalAlpha = 1; }
    /* label under node */
    ctx.font = '600 10.5px system-ui'; const tw = ctx.measureText(R.label).width;
    ctx.fillStyle = 'rgba(10,14,22,.85)'; rr(a.x - tw / 2 - 8, y + r + 9, tw + 16, 17, 8); ctx.fill();
    ctx.fillStyle = '#dbe7f5'; ctx.fillText(R.label, a.x, y + r + 18);
    ctx.font = '10px system-ui'; ctx.fillStyle = '#7d8aa0';
    ctx.fillText(a.task.length > 30 ? a.task.slice(0, 29) + '…' : a.task, a.x, y + r + 36);
    if (a.progress > 0 || a.status === 'working') {
      ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(a.x - 26, y + r + 42, 52, 5, 2.5); ctx.fill();
      ctx.fillStyle = R.color; rr(a.x - 26, y + r + 42, 52 * Math.min(1, a.progress / 100), 5, 2.5); ctx.fill();
    }
    if (a.tool && a.status === 'working') {
      ctx.fillStyle = '#0b101c'; rr(a.x + r - 6, y - r - 10, 20, 20, 7); ctx.fill();
      ctx.strokeStyle = R.color; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.fillText(a.tool, a.x + r + 4, y - r + 1);
    }
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawSpark() {
    const sc = $('#sparkCanvas'); if (!sc) return;
    const c2 = sc.getContext('2d'), w = sc.width, h = sc.height;
    c2.clearRect(0, 0, w, h);
    const lines = [['#a78bfa', 0], ['#38bdf8', .5], ['#34d399', 1]];
    for (const [col, ph] of lines) {
      c2.strokeStyle = col; c2.lineWidth = 1.8; c2.beginPath();
      spark.forEach((v, i) => {
        const x = i / (spark.length - 1) * (w - 4) + 2;
        const y = h - 5 - (v / 100) * (h - 12) * (0.75 + ph * 0.25) - Math.sin(i * .4 + ph * 6) * 3;
        i ? c2.lineTo(x, y) : c2.moveTo(x, y);
      });
      c2.stroke();
    }
    const sv = $('#sparkVal'); if (sv) sv.textContent = Math.round(spark[spark.length - 1] * 14) + ' t/s';
  }
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    /* perspective grid */
    ctx.strokeStyle = 'rgba(110,150,220,.07)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = 0; gx <= W; gx += 44) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (let gy = 0; gy <= H; gy += 44) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();
    const coord = byId('coord');
    /* streams first */
    if (coord) agents.forEach((a) => { if (a.id !== 'coord') drawStream(coord, a, t); });
    /* inter-worker streams */
    const S = byId('scout'), B = byId('builder'), T = byId('tester'), R = byId('reviewer');
    if (S && B) drawStream(S, B, t);
    if (B && T) drawStream(B, T, t);
    if (T && R) drawStream(T, R, t);
    /* hex platforms */
    agents.forEach((a) => drawPlatform(a, t));
    /* packets */
    packets = packets.filter((p) => p.p <= 1);
    for (const p of packets) {
      p.p += 0.015;
      const u = 1 - p.p;
      const x = u * u * p.f.x + 2 * u * p.p * p.mx + p.p * p.p * p.t.x;
      const y = u * u * p.f.y + 2 * u * p.p * p.my + p.p * p.p * p.t.y;
      const g2 = ctx.createRadialGradient(x, y, 1, x, y, 12);
      g2.addColorStop(0, p.color); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.29); ctx.fill();
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, 4.6, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.29); ctx.fill();
      if (p.label && p.p > .3 && p.p < .85) {
        ctx.font = '600 10px system-ui'; const tw = ctx.measureText(p.label).width;
        ctx.fillStyle = 'rgba(10,14,22,.88)'; rr(x - tw / 2 - 7, y - 24, tw + 14, 16, 8); ctx.fill();
        ctx.strokeStyle = p.color; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#e8edf5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.label, x, y - 16);
      }
      if (p.p >= 1 && !p.arrived) { p.arrived = true; p.t.burst = 1; }
    }
    pulses = pulses.filter((p) => p.alpha > .02);
    for (const p of pulses) {
      p.r += 1.5; p.alpha *= .94;
      ctx.strokeStyle = p.color; ctx.globalAlpha = p.alpha; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.a.x, p.a.y, p.r, 0, 6.29); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const a of agents) {
      a.x += (a.hx + a.ox - a.x) * .04 + Math.sin(t * .0011 + a.nom) * .18;
      a.y += (a.hy + a.oy - a.y) * .04 + Math.cos(t * .0009 + a.nom) * .14;
      if (a.burst > 0) a.burst = Math.max(0, a.burst - .02);
      if (a.status === 'working' && a.progress < 96) a.progress = Math.min(96, a.progress + .3);
    }
    agents.slice().sort((x, y) => x.y - y.y).forEach((a) => drawNode(a, t));
    const avg = agents.reduce((s, a) => s + (a.progress || 0), 0) / Math.max(1, agents.length);
    if (hudBar) hudBar.style.width = Math.round(avg) + '%';
    if (++sparkTick % 18 === 0) {
      const live = agents.some((a) => a.status === 'working' || a.status === 'thinking');
      spark.push(live ? 45 + Math.random() * 45 : 4 + Math.random() * 10); spark.shift();
      drawSpark();
    }
    requestAnimationFrame(draw);
  }

  /* ---- selection ---- */
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = 1e9;
    for (const a of agents) { const d = (a.x - mx) ** 2 + (a.y - my) ** 2; if (d < bd) { bd = d; best = a; } }
    agents.forEach((a) => a.selected = false);
    if (best && bd < 80 * 80) { best.selected = true; pulse(best); renderInspector(best); }
  });

  /* ---- demo ---- */
  let demoTimers = [];
  const stopDemo = () => { demoTimers.forEach(clearTimeout); demoTimers = []; };
  function replayDemo() {
    stopDemo();
    const later = (ms, fn) => demoTimers.push(setTimeout(fn, ms));
    agents.forEach((a) => { a.status = 'idle'; a.progress = 0; a.tool = ''; a.task = 'Waiting for work'; a.detail = ''; a.selected = false; });
    packets = []; pulses = [];
    if (feedEl) feedEl.innerHTML = '';
    document.body.classList.remove('is-live');
    const lt = $('#feedLiveTxt'); if (lt) lt.textContent = 'simulated · demo';
    if (hudTask) hudTask.textContent = '“Build a small landing page with a hero, pricing, and footer.”';
    if (hudMeta) hudMeta.textContent = 'Demo swarm — streams carry each message: Coordinator → squads → Reviewer → You';
    setStep(0);
    const C = byId('coord'), S = byId('scout'), B = byId('builder'), T = byId('tester'), R = byId('reviewer'), Y = byId('you');
    renderInspector(C); inspected = C; C.selected = true;
    const msg = (from, to, label, task, tag, tc, html) => {
      sendPacket(from.id, to.id, label, ROLES[from.role].color);
      setAgent(from, 'talking', task);
      if (html) pushFeed(from, tag, tc, html);
    };
    later(150, () => { setAgent(Y, 'talking', 'Asked: build a landing page'); setAgent(C, 'thinking', 'Planning the work…'); pushFeed(Y, 'TASK', '#94a3b8', '<b>You</b> gave the task: “Build a small landing page…”'); });
    later(950, () => { msg(C, S, 'survey the project', 'Delegating: survey files', 'PLAN', '#f0a35e', '<b>Coordinator</b> plans &amp; delegates → <b>Scout</b>: survey the project'); setStep(1); });
    later(1500, () => msg(C, B, 'build the page', 'Delegating: build landing page'));
    later(2100, () => { setAgent(S, 'working', 'Reading project files', 'read · app.js'); S.tool = '◎'; S.progress = 6; setStep(2); pushFeed(S, 'TOOL', '#38bdf8', '<b>Scout</b> is reading files <span style="color:#72829c">read · app.js</span>'); renderInspector(S); });
    later(2800, () => { setAgent(B, 'working', 'Building the page…', 'write · index.html'); B.tool = '✎'; B.progress = 9; pushFeed(B, 'TOOL', '#34d399', '<b>Builder</b> is writing <span style="color:#72829c">write · index.html</span>'); });
    later(3500, () => { msg(S, C, 'survey done · 12 files', 'Survey done — reporting back', 'DONE', '#38bdf8', '<b>Scout</b> → Coordinator: survey done, 12 files found'); S.status = 'done'; S.progress = 100; S.tool = ''; });
    later(4150, () => msg(C, B, 'context ready', 'Relayed Scout’s findings to Builder'));
    later(4750, () => { setAgent(B, 'working', 'Building hero + pricing…', 'write · styles.css'); B.progress = 48; pushFeed(B, 'TOOL', '#34d399', '<b>Builder</b> · hero + pricing sections drafted'); });
    later(5450, () => { setAgent(T, 'working', 'Testing the build', 'bash · npm test'); T.tool = '⌘'; T.progress = 12; setStep(3); msg(B, T, 'ready to test', 'Handing off to Tester'); pushFeed(T, 'TEST', '#a78bfa', '<b>Tester</b> running checks <span style="color:#72829c">bash · npm test</span>'); renderInspector(T); });
    later(6250, () => { setAgent(T, 'working', 'All checks passing…', '12 passed'); T.progress = 82; pushFeed(T, 'TEST', '#a78bfa', '<b>Tester</b>: 12 passed, 0 failed'); });
    later(6850, () => { T.status = 'done'; T.progress = 100; T.tool = ''; msg(T, R, 'tests pass ✓', 'Tests green — sending to Reviewer'); setStep(4); });
    later(7450, () => { setAgent(R, 'working', 'Reviewing the work…', 'checking diff'); R.progress = 16; pushFeed(R, 'REVIEW', '#fb7185', '<b>Reviewer</b> is checking the diff'); renderInspector(R); });
    later(8200, () => { msg(R, C, 'approved ✓', 'Reviewer approved'); R.status = 'done'; R.progress = 100; setStep(5); });
    later(8750, () => { B.status = 'done'; B.progress = 100; B.tool = ''; setAgent(C, 'talking', 'Wrapping up for you…'); msg(C, Y, 'done ✓', 'Reporting back to you', 'DONE', '#f0a35e', '<b>Coordinator</b> → <b>You</b>: landing page ready — hero, pricing, footer'); });
    later(9350, () => {
      setAgent(C, 'done', 'Task complete ✓', 'All agents finished'); setAgent(Y, 'done', 'Got the result ✓');
      agents.forEach((a) => { if (a.id !== 'you') a.progress = Math.max(a.progress, 100); });
      if (hudMeta) hudMeta.textContent = 'Demo complete — send a real message and this mesh mirrors your live agents.';
      renderInspector(C);
    });
  }

  /* ---- live ---- */
  function onSend(text) {
    stopDemo();
    const task = String(text || '').slice(0, 90);
    document.body.classList.add('is-live');
    const lt = $('#feedLiveTxt'); if (lt) lt.textContent = 'live';
    if (hudTask) hudTask.textContent = task || 'Working…';
    if (hudMeta) hudMeta.textContent = 'Live mesh — streams + packets are your real agent messages';
    const C = byId('coord'), Y = byId('you');
    if (feedEl) feedEl.innerHTML = '';
    agents.forEach((a) => { a.status = 'idle'; a.progress = 0; a.tool = ''; a.task = 'Waiting for work'; });
    if (Y) setAgent(Y, 'talking', 'Asked: ' + (task.slice(0, 36) || 'your task'));
    if (C) { setAgent(C, 'thinking', 'Planning…'); C.progress = 8; pulse(C); renderInspector(C); }
    setStep(0);
    pushFeed(Y, 'TASK', '#94a3b8', '<b>You</b> → task started');
  }
  function onChatEvent(ev) {
    if (!ev || !ev.type) return;
    const C = byId('coord'); if (!C) return;
    stopDemo();
    document.body.classList.add('is-live');
    const lt = $('#feedLiveTxt'); if (lt) lt.textContent = 'live';
    if (ev.type === 'tool') {
      const a = byRole(roleForTool(ev.name)) || C;
      const failed = ev.status === 'error';
      setAgent(a, failed ? 'error' : 'working', (failed ? 'Failed: ' : 'Running ') + (ev.name || 'tool'), '');
      a.tool = toolIcon(ev.name);
      a.progress = Math.min(92, Math.max(a.progress + 14, 18));
      pulse(a);
      sendPacket('coord', a.id, String(ev.name || 'tool'), ROLES.coordinator.color);
      pushFeed(a, failed ? 'ERROR' : 'TOOL', failed ? '#fb7185' : ROLES[a.role].color,
        '<b>' + esc(a.name) + '</b> ' + esc(failed ? 'failed' : 'ran') + ' <span style="color:#72829c">' + esc(String(ev.name || 'tool')) + '</span>');
      setStep(ev.status === 'done' ? 3 : 2);
      if (!inspected || inspected.id === 'coord') renderInspector(a);
    } else if (ev.type === 'thinking' && ev.text) {
      setAgent(C, 'thinking', 'Thinking…'); C.progress = Math.min(60, C.progress + 3);
    } else if (ev.type === 'text' && ev.text) {
      setAgent(C, 'talking', 'Replying…'); C.progress = Math.max(C.progress, 55); setStep(4);
    } else if (ev.type === 'done') {
      agents.forEach((a) => { a.tool = ''; if (a.status !== 'idle') { a.status = 'done'; a.progress = 100; } });
      const Y = byId('you');
      setAgent(C, 'done', 'Task complete ✓');
      if (Y) { setAgent(Y, 'done', 'Got the result ✓'); sendPacket('coord', 'you', 'done ✓', ROLES.coordinator.color); }
      pushFeed(C, 'DONE', '#f0a35e', '<b>Coordinator</b> → <b>You</b>: task complete ✓');
      setStep(5);
      if (hudMeta) hudMeta.textContent = 'Done — send another message to run the mesh again.';
      renderInspector(C);
    } else if (ev.type === 'error') {
      setAgent(C, 'error', 'Error — see chat ✓'.replace(' ✓', ''), String(ev.text || '').slice(0, 80));
      pushFeed(C, 'ERROR', '#fb7185', '<b>Coordinator</b>: ' + esc(String(ev.text || 'error').slice(0, 90)));
    }
  }

  /* ---- buttons ---- */
  const demoBtn = $('#stageDemoBtn');
  const stageArt = $('#stageArt');
  if (stageArt) stageArt.addEventListener('click', () => {
    const hidden = document.body.classList.toggle('stage-art-hidden');
    const tag = stageArt.querySelector('.stage-art-tag');
    if (tag) tag.textContent = hidden ? 'Show reference art' : 'Reference art · click for live mesh';
    setTimeout(resize, 60);
  });
  if (demoBtn) demoBtn.addEventListener('click', replayDemo);
  const hideBtn = $('#stageHideBtn'), tog = $('#stageToggleBtn');
  function setHidden(h) {
    document.body.classList.toggle('stage-hidden', h);
    if (tog) tog.classList.toggle('on', !h);
    setTimeout(resize, 60);
  }
  if (hideBtn) hideBtn.addEventListener('click', () => setHidden(true));
  if (tog) tog.addEventListener('click', () => setHidden(!document.body.classList.contains('stage-hidden')));
  if (tog) tog.classList.add('on');

  window.JStage = { onChatEvent, onSend, replayDemo, stopDemo };
  resize(); renderPipeline();
  requestAnimationFrame(draw);
  setTimeout(() => { if (!document.body.classList.contains('is-live')) replayDemo(); }, 500);
})();
