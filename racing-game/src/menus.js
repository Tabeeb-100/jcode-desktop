// Menus (Worker 10) - main menu, countdown, and results panels.
// DOM contract (provided by index.html):
//   #menu            .menu-panel > #btnStart .big-btn, #btnHow .big-btn, #howPanel
//   #countdown       .count-num (#countNum)
//   #results         .menu-panel > #resBody, #btnRestart .big-btn, #btnMenu .big-btn
// Visibility: .hidden on #menu/#results/#howPanel, .show on #countdown (see style.css).

function byId(id) {
  return document.getElementById(id);
}

function valueOf(v) {
  return v === undefined || v === null || v === '' ? '—' : String(v);
}

export function createMenus(callbacks = {}) {
  const cb = callbacks || {};
  let timers = [];
  let countdownToken = 0;

  function clearCountdownTimers() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }

  function hideCountdown() {
    const el = byId('countdown');
    if (el) el.classList.remove('show');
  }

  function show(el) {
    if (el) el.classList.remove('hidden');
  }

  function hide(el) {
    if (el) el.classList.add('hidden');
  }

  function hideAll() {
    countdownToken++;
    clearCountdownTimers();
    hideCountdown();
    hide(byId('menu'));
    hide(byId('results'));
  }

  function showMenu() {
    countdownToken++;
    clearCountdownTimers();
    hideCountdown();
    hide(byId('results'));
    show(byId('menu'));
  }

  function getCountNum() {
    let el = byId('countNum');
    if (!el) {
      const box = byId('countdown');
      if (box) {
        el = document.createElement('div');
        el.className = 'count-num';
        el.id = 'countNum';
        box.appendChild(el);
      }
    }
    return el;
  }

  function beep(final) {
    if (typeof cb.beep === 'function') {
      try { cb.beep(final); } catch { /* audio must never break menus */ }
    }
  }

  function showCountdown(done) {
    const box = byId('countdown');
    const num = getCountNum();
    countdownToken++;
    const token = countdownToken;
    clearCountdownTimers();
    if (box) box.classList.add('show');

    const steps = [
      { text: '3', final: false },
      { text: '2', final: false },
      { text: '1', final: false },
      { text: 'GO!', final: true },
    ];
    const stepMs = 900;

    steps.forEach((step, i) => {
      const t = setTimeout(() => {
        if (token !== countdownToken) return;
        if (num) {
          num.textContent = step.text;
          num.style.animation = 'none';
          void num.offsetWidth; // restart .count-num pop animation
          num.style.animation = '';
        }
        beep(step.final);
        if (step.final) {
          const finish = setTimeout(() => {
            if (token !== countdownToken) return;
            hideCountdown();
            if (typeof done === 'function') done();
          }, 700);
          timers.push(finish);
        }
      }, i * stepMs);
      timers.push(t);
    });
  }

  function addRow(parent, label, value) {
    const row = document.createElement('div');
    row.className = 'r-row';
    const l = document.createElement('span');
    l.className = 'r-label';
    l.textContent = label;
    const v = document.createElement('span');
    v.textContent = valueOf(value);
    row.appendChild(l);
    row.appendChild(v);
    parent.appendChild(row);
  }

  function showResults(data) {
    const d = data || {};
    const body = byId('resBody');
    if (body) {
      body.textContent = '';
      if (Array.isArray(d.lapTimes) && d.lapTimes.length) {
        d.lapTimes.forEach((t, i) => addRow(body, `LAP ${i + 1}`, t));
      } else {
        addRow(body, 'LAP', d.lap);
      }
      addRow(body, 'TOTAL TIME', d.total);
      addRow(body, 'BEST LAP', d.best);
    }
    hide(byId('menu'));
    hideCountdown();
    show(byId('results'));
  }

  function toggleHow() {
    const panel = byId('howPanel');
    const btn = byId('btnHow');
    if (!panel) return;
    const nowHidden = panel.classList.toggle('hidden');
    if (btn) btn.setAttribute('aria-expanded', String(!nowHidden));
  }

  const btnStart = byId('btnStart');
  if (btnStart) {
    btnStart.addEventListener('click', () => {
      hideAll();
      if (typeof cb.onStart === 'function') cb.onStart();
    });
  }

  const btnHow = byId('btnHow');
  if (btnHow) btnHow.addEventListener('click', toggleHow);

  const btnRestart = byId('btnRestart');
  if (btnRestart) {
    btnRestart.addEventListener('click', () => {
      hideAll();
      if (typeof cb.onRestart === 'function') cb.onRestart();
    });
  }

  const btnMenu = byId('btnMenu');
  if (btnMenu) {
    btnMenu.addEventListener('click', () => {
      hideAll();
      if (typeof cb.onMenu === 'function') cb.onMenu();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const menu = byId('menu');
    if (!menu || menu.classList.contains('hidden')) return;
    hideAll();
    if (typeof cb.onStart === 'function') cb.onStart();
  });

  return { showMenu, hideAll, showCountdown, showResults };
}
