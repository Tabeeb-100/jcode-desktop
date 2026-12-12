import * as THREE from 'three';
import { buildTrack } from './track.js';
import { buildCar } from './car.js';
import { createTraffic } from './traffic.js';
import { createInput, bindKeys, stepCar, resetToTrack } from './physics.js';
import { buildEnvironment } from './environment.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { createHUD } from './hud.js';
import { createMinimap } from './minimap.js';
import { createMenus } from './menus.js';

const $ = (s) => document.querySelector(s);
const wrap = $('#game');
const TOTAL_LAPS = 3;

function fail(msg) {
  const b = $('#errBox');
  if (b) { b.textContent = 'Error: ' + msg; b.classList.remove('hidden'); }
  console.error(msg);
}

let renderer, scene, camera, track, env, traffic, effects, audio, hud, minimap, menus;
let playerCar, wheels = [], steerWheels = [];
let input, state;
let mode = 'menu'; // menu | countdown | racing | finished
let camMode = 0; // 0 chase far, 1 chase close, 2 hood
let raceT = 0, lapStart = 0, lastLapShown = -1, bestLap = null, finishedLaps = [];
let boostLevel = 1, boostActive = false;
let muted = false;
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(0, 8, -14);
const camTarget = new THREE.Vector3();
let attractT = 0;
let crashedCooldown = 0;
let prevSpeed = 0;
// --- Perf governor (AGT071-080 audit) -------------------------------------
// Budget: 16.7ms/frame (60fps). GPU-bound scene, so the lever that matters
// without touching other lanes is render resolution. Step DPR down when
// the rolling frame average stays over budget, recover when headroom
// returns. Hysteresis (60 slow frames to drop, 300 fast to raise) avoids
// oscillating resolution mid-corner.
const DPR_STEPS = [1, 1.25, 1.5, 1.75, 2];
let dprStep = DPR_STEPS.length - 1;
let perfEMA = 16.7, slowFrames = 0, fastFrames = 0, minimapT = 0;
const trafficUsCache = new Array(14).fill(0);
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(),
      _back = new THREE.Vector3(), _desired = new THREE.Vector3(), _look = new THREE.Vector3();
function applyDPR() {
  const cap = Math.min(2, devicePixelRatio || 1);
  const dpr = Math.min(cap, DPR_STEPS[dprStep]);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  return dpr;
}
function perfTick(dtMs) {
  perfEMA = perfEMA * 0.95 + dtMs * 0.05;
  if (perfEMA > 19 && dprStep > 0) { if (++slowFrames > 60) { dprStep--; applyDPR(); slowFrames = 0; } }
  else slowFrames = 0;
  if (perfEMA < 12 && dprStep < DPR_STEPS.length - 1) { if (++fastFrames > 300) { dprStep = Math.min(DPR_STEPS.length - 1, dprStep + 1); applyDPR(); fastFrames = 0; } }
  else fastFrames = 0;
  perf.fps = Math.round(1000 / Math.max(perfEMA, 0.01)); perf.frameMs = +perfEMA.toFixed(2); perf.dpr = DPR_STEPS[dprStep];
  if (renderer) { perf.calls = renderer.info.render.calls; perf.triangles = renderer.info.render.triangles; }
}
const perf = { fps: 0, frameMs: 0, dpr: 0, calls: 0, triangles: 0 };
window.__apexPerf = perf;

function fmt(t) {
  if (t == null || !isFinite(t)) return '—';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function initState() {
  state = {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(),
    heading: 0, speed: 0, steerAngle: 0,
    offroad: false, onGrass: false, u: 0, lateral: 0,
    lap: 1, lastU: 0, wrongWay: false, drift: 0,
    boostLevel: 1, rpm01: 0, gear: 1, crashed: false,
  };
  resetToTrack(state, track);
  state.pos.y = 0;
  state.lap = 1; state.lastU = state.u;
  // first minimap paint (menu attract mode doesn't call draw)
  try { minimap?.draw?.(state.u, (traffic?.cars || []).map((c) => c.u), state.u / TOTAL_LAPS); } catch {}
}

function applyCarTransform() {
  playerCar.position.copy(state.pos);
  playerCar.rotation.set(0, Math.atan2(
    Math.sin(state.heading), Math.cos(state.heading)), 0);
  // body roll/pitch juice
  const steerVis = state.steerAngle || 0;
  playerCar.rotation.z = -steerVis * (state.speed / 40) * 0.04;
  playerCar.rotation.x = THREE.MathUtils.clamp((prevSpeed - state.speed) * 0.004, -0.03, 0.05);
  // wheels: spin by speed, steer fronts
  const spin = state.speed * 0.016 / 0.34;
  for (const w of wheels) w.rotation.x += spin;
  for (const w of steerWheels) w.rotation.y = steerVis;
  prevSpeed = state.speed;
}

function updateCamera(dt) {
  const speedKmh = Math.abs(state.speed) * 3.6;
  const fovTarget = 62 + Math.min(18, speedKmh / 12) + (boostActive ? 6 : 0);
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
  if (camMode === 2) {
    // hood cam
    _fwd.set(Math.sin(state.heading), 0, Math.cos(state.heading));
    camera.position.copy(state.pos).addScaledVector(_fwd, 0.4).add(_look.set(0, 1.05, 0));
    camera.lookAt(_desired.copy(state.pos).addScaledVector(_fwd, 12).add(_look.set(0, 0.7, 0)));
    return;
  }
  const dist = camMode === 1 ? 7.5 : 11;
  const height = camMode === 1 ? 2.6 : 4.2;
  _back.set(-Math.sin(state.heading), 0, -Math.cos(state.heading));
  const desired = _desired.copy(state.pos).addScaledVector(_back, dist).add(_look.set(0, height, 0));
  // keep camera above ground and lightly lagging
  camPos.lerp(desired, 1 - Math.exp(-dt * (camMode === 1 ? 7 : 5)));
  if (camPos.y < 0.7) camPos.y = 0.7;
  camera.position.copy(camPos);
  const shake = state.offroad && Math.abs(state.speed) > 4 ? 0.05 : 0;
  if (shake) camera.position.y += (Math.random() - 0.5) * shake;
  camTarget.copy(state.pos).add(_look.set(Math.sin(state.heading) * 6, 1.1, Math.cos(state.heading) * 6));
  camera.lookAt(camTarget);
}

function attractCamera(dt) {
  attractT += dt * 0.07;
  const c = track.centerAt((attractT % 1));
  const ahead = track.centerAt(((attractT + 0.06) % 1));
  camera.position.set(c.x + 26, 15, c.z + 26);
  camera.lookAt(ahead.x, 1, ahead.z);
  camera.fov += (58 - camera.fov) * dt * 2;
  camera.updateProjectionMatrix();
}

function startRace() {
  audio?.start?.();
  initState();
  for (const w of wheels) w.rotation.set(0, 0, 0);
  boostLevel = 1; boostActive = false;
  raceT = 0; lapStart = 0; lastLapShown = -1; bestLap = null; finishedLaps = [];
  crashedCooldown = 0;
  camPos.copy(state.pos).add(new THREE.Vector3(-Math.sin(state.heading) * 11, 4.2, -Math.cos(state.heading) * 11));
  mode = 'countdown';
  menus?.hideAll?.();
  menus?.showCountdown?.(() => {
    mode = 'racing'; lapStart = 0;
    hud?.showMessage?.('GO!', '3 laps — good luck!');
    setTimeout(() => hud?.showMessage?.('', ''), 1600);
  });
  hud?.setLapTimes?.(1, TOTAL_LAPS, null);
}

function finishRace() {
  mode = 'finished';
  const total = raceT;
  menus?.showResults?.({
    lap: TOTAL_LAPS + '/' + TOTAL_LAPS,
    total: fmt(total),
    best: fmt(bestLap),
    laps: finishedLaps.map((t, i) => 'Lap ' + (i + 1) + ': ' + fmt(t)).join('<br>') || '—',
  });
  hud?.showMessage?.('FINISH!', 'Total ' + fmt(total));
}

function toMenu() {
  mode = 'menu';
  menus?.showMenu?.();
  initState();
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(0.05, rawDt);
  perfTick(rawDt * 1000);
  const t = clock.elapsedTime;

  if (mode === 'menu') {
    attractCamera(dt);
    traffic?.update?.(dt, state?.pos, state?.u || 0);
    env?.update?.(t, camera);
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'countdown') {
    // hold car still behind the line, traffic rolling, camera settling
    applyCarTransform();
    traffic?.update?.(dt, state.pos, state.u);
    updateCamera(dt);
    env?.update?.(t, camera);
    effects?.update?.(dt, state, playerCar);
    hud?.update?.(state, { lap: state.lap, totalLaps: TOTAL_LAPS, time: 0, best: bestLap, boostLevel });
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'racing' || mode === 'finished') {
    // boost economy
    const wantBoost = input?.boost && boostLevel > 0.02 && state.speed > 2;
    boostActive = !!wantBoost && mode === 'racing';
    if (boostActive) boostLevel = Math.max(0, boostLevel - dt * 0.28);
    else boostLevel = Math.min(1, boostLevel + dt * 0.055);
    state.boostLevel = boostLevel;
    if (input) input.boostActive = boostActive;

    if (mode === 'racing') {
      stepCar(state, input, dt, track, playerCar);
      raceT += dt;
      // lap detection from physics wrap
      if (state.lap !== lastLapShown) {
        if (lastLapShown > 0) {
          const lt = raceT - lapStart;
          finishedLaps.push(lt);
          if (bestLap == null || lt < bestLap) bestLap = lt;
          lapStart = raceT;
          hud?.showMessage?.('LAP ' + state.lap, 'Last ' + fmt(lt) + ' · Best ' + fmt(bestLap));
          setTimeout(() => hud?.showMessage?.('', ''), 2200);
        }
        lastLapShown = state.lap;
        hud?.setLapTimes?.(state.lap, TOTAL_LAPS, bestLap);
        if (state.lap > TOTAL_LAPS) { finishRace(); }
      }
      // reset key
      if (input?.resetPressed) { resetToTrack(state, track); input.resetPressed = false; }
      if (input?.camPress) { camMode = (camMode + 1) % 3; input.camPress = false; hud?.showMessage?.('', ''); }
      // crash detection: hard barrier hit flagged by physics via state.crashed
      if (state.crashed && crashedCooldown <= 0) {
        crashedCooldown = 0.6;
        effects?.burst?.(state.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffb347, 26);
        audio?.crash?.();
      }
      if (crashedCooldown > 0) crashedCooldown -= dt;
    }

    applyCarTransform();
    traffic?.update?.(dt, state.pos, state.u);
    effects?.update?.(dt, state, playerCar);
    env?.update?.(t, camera);
    updateCamera(dt);

    // audio
    const rpm = state.rpm01 ?? Math.min(1, Math.abs(state.speed) / 55);
    audio?.setEngine?.(rpm, input?.throttle ? 1 : 0.35);
    audio?.setSkid?.(Math.min(1, Math.abs(state.drift || 0)));

    // HUD + minimap + timing
    const race = { lap: Math.min(state.lap, TOTAL_LAPS), totalLaps: TOTAL_LAPS, time: raceT, best: bestLap, boostLevel };
    // HUD every frame (cheap text writes); minimap at ~20Hz (2D canvas clear+path is not free)
    hud?.update?.(state, race);
    hud?.setLapTimes?.(race.lap, TOTAL_LAPS, bestLap, raceT);
    minimapT -= dt;
    if (minimapT <= 0) {
      minimapT = 0.05;
      const cars = traffic?.cars || [];
      for (let i = 0; i < cars.length; i++) trafficUsCache[i] = cars[i].u;
      minimap?.draw?.(state.u, trafficUsCache.subarray(0, cars.length), (state.lap - 1 + state.u) / TOTAL_LAPS);
    }

    renderer.render(scene, camera);
    return;
  }

  renderer.render(scene, camera);
}

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(applyDPR()); // adaptive; also sets size
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  wrap.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc2e8);
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2500);
  camera.position.set(0, 16, 30);

  track = buildTrack(THREE);
  scene.add(track.group);

  env = buildEnvironment(scene, renderer);

  playerCar = buildCar(0xd97757);
  playerCar.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  scene.add(playerCar);
  wheels = playerCar.userData?.wheels || [];
  steerWheels = wheels.filter((w) => w.userData?.steer);

  traffic = createTraffic(track, 14);
  scene.add(traffic.group);

  effects = createEffects(scene);

  audio = createAudio();
  hud = createHUD();
  minimap = createMinimap($('#minimap'), track);

  input = createInput();
  bindKeys(input);

  menus = createMenus({
    onStart: startRace,
    onRestart: startRace,
    onMenu: toMenu,
    beep: (final) => audio?.countBeep?.(final),
  });

  initState();
  // input extras used by main (guarded; physics workers may already provide)
  input.boostActive = false;

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') { muted = audio?.toggleMute?.() ?? muted; }
    if (e.code === 'Escape' && (mode === 'racing' || mode === 'finished')) toMenu();
    if (e.code === 'KeyC') input.camPress = true;
    if (e.code === 'KeyR') input.resetPressed = true;
  });
  addEventListener('pointerdown', () => audio?.start?.(), { once: true });

  menus.showMenu();
  hud?.update?.(state, { lap: 1, totalLaps: TOTAL_LAPS, time: 0, best: null, boostLevel: 1 });
  // ensure minimap paints even in menu/attract (rAF may be throttled headless)
  // menu-only minimap heartbeat (racing path draws it in animate)
  setInterval(() => { if (mode !== 'menu') return; try { minimap?.draw?.(state?.u || 0, (traffic?.cars || []).map((c) => c.u), ((state?.lap || 1) - 1 + (state?.u || 0)) / TOTAL_LAPS); } catch {} }, 500);
}

try {
  setup();
  animate();
} catch (err) {
  fail('Failed to start APEX VELOCITY: ' + (err?.message || err) + ' — serve over http (npx serve .) so ES modules + importmap load.');
}
