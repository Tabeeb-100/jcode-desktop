// HUD (Worker 8) — DOM contract from SPEC.md / index.html / style.css.
// Elements: #speedVal #speedUnit #gear #rpmBar #lapVal #timeVal #bestVal
//           #posVal #msgBox (.msg-title,.msg-sub) #offroadTag #boostBar
// Classes used: .hud .speedo(.speed-num,.speed-unit) .rpm-wrap .race-info
//               .boost-bar .msg-title .msg-sub (all styled by root).

const GEAR_EDGES_KMH = [50, 95, 140, 185, 235]; // km/h upper edges for gears 1..5, 6 = above

function clamp01(v) {
  return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
}

function fmtTime(v) {
  if (v == null || v === '') return '—';
  if (typeof v === 'string') return v;
  if (!Number.isFinite(v) || v <= 0) return '—';
  const tenths = Math.floor(v * 10);
  const t = Math.floor(tenths / 10);
  const frac = tenths % 10;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, '0') + '.' + frac;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function gearFromKmh(kmh) {
  if (kmh < -2) return { gear: 'R', rpm01: 0.25 };
  if (Math.abs(kmh) < 2) return { gear: 'N', rpm01: 0.08 };
  const a = Math.abs(kmh);
  let g = 6;
  for (let i = 0; i < GEAR_EDGES_KMH.length; i++) {
    if (a < GEAR_EDGES_KMH[i]) { g = i + 1; break; }
  }
  const lo = g === 1 ? 0 : GEAR_EDGES_KMH[g - 2];
  const hi = g <= 5 ? GEAR_EDGES_KMH[g - 1] : 285;
  const rpm01 = Math.min(1, Math.max(0.12, 0.15 + (a - lo) / Math.max(1, hi - lo) * 0.8));
  return { gear: String(g), rpm01 };
}

export function createHUD() {
  const $ = (id) => document.getElementById(id);
  const speedVal = $('speedVal');
  const speedUnit = $('speedUnit');
  const gear = $('gear');
  const rpmBar = $('rpmBar');
  const lapVal = $('lapVal');
  const timeVal = $('timeVal');
  const bestVal = $('bestVal');
  const posVal = $('posVal');
  const msgBox = $('msgBox');
  const msgTitle = $('msgTitle') || (msgBox && msgBox.querySelector('.msg-title'));
  const msgSub = $('msgSub') || (msgBox && msgBox.querySelector('.msg-sub'));
  const offroadTag = $('offroadTag');
  const boostBar = $('boostBar');

  let msgTimer = null;
  if (speedUnit) speedUnit.textContent = 'KM/H';

  function setLapText(lap, total) {
    if (!lapVal || lap == null) return;
    if (typeof lap === 'string' && lap.includes('/')) { lapVal.textContent = lap; return; }
    lapVal.textContent = total != null && total !== '' ? `${lap}/${total}` : String(lap);
  }

  function setLapTimes(lap, total, best) {
    setLapText(lap, total);
    if (bestVal) bestVal.textContent = fmtTime(best);
  }

  function showMessage(text, sub, durationMs) {
    if (msgTimer) { clearTimeout(msgTimer); msgTimer = null; }
    if (!msgBox) return;
    if (!text) {
      msgBox.classList.remove('show');
      if (msgTitle) msgTitle.textContent = '';
      if (msgSub) msgSub.textContent = '';
      return;
    }
    if (msgTitle) msgTitle.textContent = String(text);
    if (msgSub) msgSub.textContent = sub == null ? '' : String(sub);
    msgBox.classList.add('show');
    if (Number.isFinite(durationMs) && durationMs > 0) {
      msgTimer = setTimeout(() => { msgBox.classList.remove('show'); msgTimer = null; }, durationMs);
    }
  }

  function update(state, race) {
    const s = state || {};
    // Speed: state.speed is scalar signed forward speed in m/s (physics SPEC).
    let speedMs = Number.isFinite(s.speed) ? s.speed
      : (s.vel && Number.isFinite(s.vel.z) ? s.vel.z : 0);
    const kmh = speedMs * 3.6;

    if (speedVal) speedVal.textContent = String(Math.round(Math.abs(kmh)));

    // Gear + rpm (allow physics/main to override via state.gear / rpm01 / rpm)
    const auto = gearFromKmh(kmh);
    if (gear) gear.textContent = s.gear != null ? String(s.gear) : auto.gear;

    let rpm01 = Number.isFinite(s.rpm01) ? s.rpm01
      : (Number.isFinite(s.rpm) ? s.rpm : auto.rpm01);
    if (rpmBar) rpmBar.style.width = `${Math.round(clamp01(rpm01) * 100)}%`;

    // Boost: state.boostLevel per SPEC (race.boostLevel/boost as fallback)
    const boostRaw = s.boostLevel != null ? s.boostLevel
      : (race && race.boostLevel != null ? race.boostLevel
        : (race && race.boost != null ? race.boost : s.boost));
    if (boostBar) {
      const b = clamp01(boostRaw);
      // style.css anchors #boostBar with transform-origin:right
      boostBar.style.transform = `scaleX(${b})`;
      boostBar.style.width = '100%';
    }

    // Race info supplied per-frame via race (tolerate varied field names)
    if (race) {
      const lap = race.lap != null ? race.lap : race.currentLap;
      const total = race.totalLaps != null ? race.totalLaps
        : (race.laps != null ? race.laps : race.total);
      if (lap != null) setLapText(lap, total);
      const time = race.time != null ? race.time
        : (race.elapsed != null ? race.elapsed : race.raceTime);
      if (timeVal && time != null) timeVal.textContent = fmtTime(time);
      const best = race.best != null ? race.best : race.bestLap;
      if (bestVal && best != null) bestVal.textContent = fmtTime(best);
      const pos = race.pos != null ? race.pos
        : (race.position != null ? race.position : race.posVal);
      if (posVal && pos != null) posVal.textContent = typeof pos === 'string' ? pos : String(pos);
    }

    // Warning tag: wrong-way takes precedence over off-road
    if (offroadTag) {
      if (s.wrongWay) {
        offroadTag.textContent = 'WRONG WAY';
        offroadTag.style.display = '';
      } else if (s.offroad) {
        offroadTag.textContent = 'OFF ROAD';
        offroadTag.style.display = '';
      } else {
        offroadTag.textContent = '';
        offroadTag.style.display = 'none';
      }
    }
  }

  return { update, showMessage, setLapTimes };
}
