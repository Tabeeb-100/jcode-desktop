// physics.js — Worker 4 (see SPEC.md "Physics (src/physics.js)")
//
// Arcade-realistic car physics on a closed-loop CatmullRom track.
// No three.js import needed: vectors are duck-typed ({x,y,z} with
// .copy/.set when available), which also keeps this module node-testable.
//
// Conventions (aligned with main.js / car.js):
//   forward = +Z rotated by yaw:  fwd = (sin(heading), 0, cos(heading))
//   heading = atan2(fwd.x, fwd.z)
//   input.steer: +1 = steer right (D), -1 = steer left (A).
//     Increasing heading turns toward local +X, which is screen-left from
//     the chase camera, so steering right DECREASES heading. steerAngle
//     carries that sign, so front-wheel meshes (rotation.y = steerAngle)
//     visually point the way the car turns.
//   state.speed is the signed forward speed (negative = reversing).
//   state.drift is an unsigned 0..1 slip amount for audio/effects.
//   state.crashed is true only on the frame of a hard barrier impact.
//
// Track contract used (from buildTrack): width (half-width, ~9),
// nearestU(pos), centerAt(u), tangentAt(u), normalAt(u) — all XZ, Y~0.

const MAX_SPEED = 54; // m/s ~ 194 km/h
const BOOST_MAX_SPEED = 66; // m/s ~ 238 km/h
const REVERSE_MAX = 9; // m/s
const ENGINE_ACCEL = 10.5; // m/s^2 at standstill, tapering with speed
const BRAKE_DECEL = 17; // m/s^2
const REVERSE_ACCEL = 6;
const WHEELBASE = 2.7; // m, bicycle-model-ish wheelbase
const GRIP_ROAD = 9; // lateral-velocity decay /s on road
const GRIP_GRASS = 5.5;
const GRIP_DRIFT = 1.1; // handbrake: rear breaks loose
const COAST_DECEL = 0.7; // m/s^2 engine-off drag toward 0
const DRAG_K = 0.0016; // quadratic aero drag
const BARRIER_EXTRA = 6; // barrier sits this far beyond track.width

// ---------- small helpers (no per-frame allocation) ----------

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function expDamp(rate, dt) {
  return Math.exp(-rate * dt);
}

// Heading (yaw) whose forward (sin, cos) matches direction (x, z).
function yawOf(x, z) {
  return Math.atan2(x, z);
}

function dampAngle(current, target, rate, dt) {
  return current + wrapAngle(target - current) * (1 - expDamp(rate, dt));
}

function posSet(state, x, y, z) {
  const p = state.pos;
  if (typeof p.copy === 'function') {
    // THREE.Vector3.copy expects a vector-like; plain {x,y,z} works.
    p.copy({ x, y, z });
  } else {
    p.x = x; p.y = y; p.z = z;
  }
}

function gearFor(speed) {
  const s = Math.abs(speed);
  if (speed < -0.5) return 'R';
  if (s < 11) return 1;
  if (s < 21) return 2;
  if (s < 32) return 3;
  if (s < 43) return 4;
  if (s < 54) return 5;
  return 6;
}

function rpmFor(speed, throttle) {
  // rpm01 within the current gear band, with a raised idle under throttle.
  const bands = [11, 21, 32, 43, 54, 66];
  const s = Math.abs(speed);
  let lo = 0;
  for (let i = 0; i < bands.length; i++) {
    if (s < bands[i]) {
      const frac = clamp((s - lo) / (bands[i] - lo), 0, 1);
      return clamp(0.22 + 0.78 * frac, 0, 1);
    }
    lo = bands[i];
  }
  return 1;
}

// ---------- input ----------

// Held-key sets per input state (kept off the state object main reads).
const heldKeys = new WeakMap();

export function createInput() {
  return {
    throttle: 0, // 0..1 (W / ArrowUp)
    brake: 0, // 0..1 (S / ArrowDown); doubles as reverse from a standstill
    steer: 0, // -1..1 (A/left .. D/right), set by bindKeys when bound
    handbrake: false, // Space
    boost: false, // Shift (raw intent; main gates it via boostActive)
    resetPressed: false, // R, edge-triggered, cleared by main
    camPress: false, // C, edge-triggered, cleared by main
    camPressed: false, // alias of camPress
    mutePressed: false, // M, edge-triggered
  };
}

function refreshInput(state, held) {
  const up = held.has('KeyW') || held.has('ArrowUp');
  const down = held.has('KeyS') || held.has('ArrowDown');
  const left = held.has('KeyA') || held.has('ArrowLeft');
  const right = held.has('KeyD') || held.has('ArrowRight');
  state.throttle = up ? 1 : 0;
  state.brake = down ? 1 : 0;
  state.steer = (right ? 1 : 0) - (left ? 1 : 0);
  state.handbrake = held.has('Space');
  state.boost = held.has('ShiftLeft') || held.has('ShiftRight');
}

export function bindKeys(state, target) {
  const el = target || (typeof globalThis !== 'undefined' ? globalThis : null);
  if (!state || !el || typeof el.addEventListener !== 'function') return state;
  let held = heldKeys.get(state);
  if (!held) {
    held = new Set();
    heldKeys.set(state, held);
  }
  const prevent = (code) =>
    code === 'Space' || code.startsWith('Arrow');

  el.addEventListener('keydown', (e) => {
    if (prevent(e.code) && typeof e.preventDefault === 'function') e.preventDefault();
    held.add(e.code);
    if (!e.repeat) {
      if (e.code === 'KeyR') state.resetPressed = true;
      if (e.code === 'KeyC') { state.camPress = true; state.camPressed = true; }
      if (e.code === 'KeyM') state.mutePressed = true;
    }
    refreshInput(state, held);
  });

  el.addEventListener('keyup', (e) => {
    held.delete(e.code);
    refreshInput(state, held);
  });

  // Losing focus must not leave the car accelerating forever.
  const clear = () => { held.clear(); refreshInput(state, held); };
  el.addEventListener('blur', clear);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clear();
    });
  }
  refreshInput(state, held);
  return state;
}

// ---------- track surface query ----------

// Fills scratch fields on `out` (module-level, reused): {u, lateral, tx, tz, nx, nz}
const surf = { u: 0, lateral: 0, tx: 0, tz: 1, nx: 1, nz: 0, cx: 0, cz: 0 };

function querySurface(state, track, out) {
  const width = typeof track.width === 'number' ? track.width : 9;
  const u = track.nearestU(state.pos);
  const c = track.centerAt(u);
  const t = track.tangentAt(u);
  const n = track.normalAt(u);
  const tl = Math.hypot(t.x, t.z) || 1;
  const nl = Math.hypot(n.x, n.z) || 1;
  out.u = ((u % 1) + 1) % 1;
  out.cx = c.x; out.cz = c.z;
  out.tx = t.x / tl; out.tz = t.z / tl;
  out.nx = n.x / nl; out.nz = n.z / nl;
  out.lateral = (state.pos.x - c.x) * out.nx + (state.pos.z - c.z) * out.nz;
  out.width = width;
  return out;
}

// ---------- reset ----------

export function resetToTrack(state, track) {
  if (!state || !track) return state;
  if (!state.pos) state.pos = { x: 0, y: 0, z: 0 };
  if (!state.vel || typeof state.vel.set !== 'function') {
    state.vel = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  }
  querySurface(state, track, surf);
  posSet(state, surf.cx, 0, surf.cz);
  state.heading = yawOf(surf.tx, surf.tz);
  const v = MAX_SPEED * 0.2; // SPEC: resume at 20% speed
  state.vel.set(surf.tx * v, 0, surf.tz * v);
  state.speed = v;
  state.steerAngle = 0;
  state.u = surf.u;
  state.lastU = surf.u; // sync lap-wrap tracking: a reset is not a lap
  state.lateral = 0;
  state.offroad = false;
  state.onGrass = false;
  state.rumble = 0;
  state.drift = 0;
  state.wrongWay = false;
  state.crashed = false;
  if (typeof state.lap !== 'number' || !isFinite(state.lap)) state.lap = 1;
  state.gear = gearFor(v);
  state.rpm01 = rpmFor(v, 0);
  return state;
}

// ---------- main step ----------

export function stepCar(state, input, dt, track, car) {
  void car; // mesh transform is main's job (applyCarTransform)
  if (!state || !track) return state;
  if (!state.pos) state.pos = { x: 0, y: 0, z: 0 };
  if (!state.vel || typeof state.vel.set !== 'function') {
    state.vel = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  }
  if (typeof state.heading !== 'number' || !isFinite(state.heading)) state.heading = 0;
  if (typeof state.lap !== 'number' || !isFinite(state.lap)) state.lap = 1;
  if (typeof state.lastU !== 'number' || !isFinite(state.lastU)) state.lastU = 0;
  if (typeof state.steerAngle !== 'number' || !isFinite(state.steerAngle)) state.steerAngle = 0;
  state.crashed = false;

  dt = clamp(typeof dt === 'number' && isFinite(dt) ? dt : 0, 0, 0.05);
  if (dt <= 0) return state;

  const inp = input || {};
  const throttle = clamp(typeof inp.throttle === 'number' ? inp.throttle : inp.throttle ? 1 : 0, 0, 1);
  const brakeIn = clamp(typeof inp.brake === 'number' ? inp.brake : inp.brake ? 1 : 0, 0, 1);
  let steerIn = typeof inp.steer === 'number' ? inp.steer : 0;
  if (!inp.steer && (inp.left || inp.right)) {
    steerIn = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  }
  steerIn = clamp(steerIn, -1, 1);
  const handbrake = !!inp.handbrake;
  // Main owns the boost economy and publishes boostActive; fall back to the
  // raw Shift state when nobody is gating it.
  const boosting = inp.boostActive != null ? !!inp.boostActive : !!inp.boost;

  // Surface at the START of the frame drives grip/drag for this step.
  querySurface(state, track, surf);
  const width = surf.width;
  const offroad = Math.abs(surf.lateral) > width - 1;
  state.offroad = offroad;
  state.onGrass = offroad;
  state.lateral = surf.lateral;

  // Substep so large frame times stay stable (heading/vel integration).
  const steps = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 120))));
  const h = dt / steps;

  let fx = Math.sin(state.heading);
  let fz = Math.cos(state.heading);
  let fwdSpeed = state.vel.x * fx + state.vel.z * fz;
  let latX = state.vel.x - fx * fwdSpeed;
  let latZ = state.vel.z - fz * fwdSpeed;

  for (let i = 0; i < steps; i++) {
    // --- steering: speed-sensitive, smoothed ---
    const speedAbs = Math.abs(fwdSpeed);
    const sf = clamp(speedAbs / MAX_SPEED, 0, 1);
    // Max wheel angle shrinks with speed; eased so low-speed lock stays high.
    const maxSteer = lerp(0.58, 0.085, Math.pow(sf, 0.75));
    const targetSteer = -steerIn * maxSteer; // sign: see header
    const steerRate = targetSteer !== 0 ? 9 : 11;
    state.steerAngle += (targetSteer - state.steerAngle) * (1 - expDamp(steerRate, h));

    // --- longitudinal: engine curve, brake/reverse, drag ---
    const topSpeed = boosting ? BOOST_MAX_SPEED : MAX_SPEED;
    let accel = 0;
    if (throttle > 0) {
      const taper = clamp(1 - fwdSpeed / topSpeed, 0, 1);
      accel += throttle * ENGINE_ACCEL * Math.pow(taper, 0.65);
      if (boosting) accel += throttle * 2.2 * taper;
    }
    if (brakeIn > 0) {
      if (fwdSpeed > 0.4) {
        accel -= brakeIn * (offroad ? 12 : BRAKE_DECEL);
      } else {
        // Reverse gear: back up to REVERSE_MAX.
        const revTaper = clamp(1 - Math.abs(fwdSpeed) / REVERSE_MAX, 0, 1);
        accel -= brakeIn * REVERSE_ACCEL * revTaper;
      }
    }
    // Drag: coast, aero, grass.
    accel -= COAST_DECEL * Math.sign(fwdSpeed) * (throttle > 0 && !offroad ? 0.25 : 1);
    accel -= DRAG_K * fwdSpeed * Math.abs(fwdSpeed);
    if (offroad) {
      accel -= Math.sign(fwdSpeed) * 3.2; // heavy grass drag
      if (speedAbs > 20) accel -= Math.sign(fwdSpeed) * (speedAbs - 20) * 0.35;
    }
    // Handbrake kills drive and drags the car down.
    if (handbrake) {
      if (throttle > 0) accel -= throttle * ENGINE_ACCEL * 0.75;
      if (fwdSpeed > 0) accel -= 5.5;
    }

    fwdSpeed += accel * h;
    const hardTop = offroad ? Math.max(20, topSpeed * 0.55) : topSpeed + 4;
    fwdSpeed = clamp(fwdSpeed, -REVERSE_MAX - 1, hardTop);

    // --- yaw from bicycle-ish model ---
    let yawRate = 0;
    if (speedAbs > 0.05) {
      yawRate = (state.steerAngle * fwdSpeed) / WHEELBASE;
      const maxYaw = lerp(1.9, 0.7, sf) * (handbrake ? 1.55 : 1);
      yawRate = clamp(yawRate, -maxYaw, maxYaw);
      if (offroad) yawRate *= 0.82;
    }
    state.heading = wrapAngle(state.heading + yawRate * h);

    // --- grip: kill lateral velocity, much less so while drifting ---
    const grip = handbrake ? GRIP_DRIFT : offroad ? GRIP_GRASS : GRIP_ROAD;
    const keep = expDamp(grip, h);
    latX *= keep;
    latZ *= keep;

    // Recompose world velocity in the NEW heading (this is what lets the
    // car slide: old lateral velocity survives a heading change).
    fx = Math.sin(state.heading);
    fz = Math.cos(state.heading);
    state.vel.x = fx * fwdSpeed + latX;
    state.vel.z = fz * fwdSpeed + latZ;
    state.vel.y = 0;

    state.pos.x += state.vel.x * h;
    state.pos.z += state.vel.z * h;
    state.pos.y = 0;

    // refresh decomposition for the next substep
    fwdSpeed = state.vel.x * fx + state.vel.z * fz;
    latX = state.vel.x - fx * fwdSpeed;
    latZ = state.vel.z - fz * fwdSpeed;
  }

  state.speed = fwdSpeed;
  const latSpeed = Math.hypot(latX, latZ);

  // Drift amount 0..1: lateral slide plus yaw-induced slip, smoothed.
  const slipAngle = Math.abs(fwdSpeed) > 0.5
    ? Math.abs(Math.atan2(latSpeed, Math.abs(fwdSpeed)))
    : 0;
  const driftTarget = clamp(latSpeed / 13 + slipAngle * 0.9, 0, 1);
  const prevDrift = typeof state.drift === 'number' && isFinite(state.drift) ? state.drift : 0;
  state.drift = prevDrift + (driftTarget - prevDrift) * (1 - expDamp(driftTarget > prevDrift ? 10 : 5, dt));
  state.latVel = latSpeed; // extra readout, harmless if unused

  // Rumble factor for camera/audio juice: grass only, grows with speed
  // and with how deep past the asphalt edge the car is.
  const pastEdge = Math.abs(state.lateral) - (width - 1);
  state.rumble = offroad
    ? clamp((0.35 + clamp(pastEdge / 6, 0, 0.65)) * clamp(Math.abs(fwdSpeed) / 18, 0, 1), 0, 1)
    : 0;

  // --- post-move: track position, barriers, lap wrap, wrong way ---
  querySurface(state, track, surf);
  state.u = surf.u;
  state.lateral = surf.lateral;
  state.offroad = Math.abs(surf.lateral) > width - 1;
  state.onGrass = state.offroad;

  const limit = width + BARRIER_EXTRA;
  if (Math.abs(surf.lateral) > limit) {
    const sign = Math.sign(surf.lateral) || 1;
    const push = Math.abs(surf.lateral) - limit;
    state.pos.x -= surf.nx * push * sign;
    state.pos.z -= surf.nz * push * sign;
    state.pos.y = 0;
    state.lateral = limit * sign;

    const vn = state.vel.x * surf.nx + state.vel.z * surf.nz; // outward velocity
    const outward = vn * sign;
    if (outward > 0) {
      // Reflect the outward normal component with a little bounce...
      const bounce = clamp(outward / 60, 0.12, 0.4); // restitution
      state.vel.x -= surf.nx * vn * (1 + bounce);
      state.vel.z -= surf.nz * vn * (1 + bounce);
      // ...and scrub forward speed; hard hits count as crashes.
      const hard = outward > 6;
      const keepF = hard ? 0.45 : 0.75;
      state.vel.x *= keepF;
      state.vel.z *= keepF;
      state.crashed = hard;
      state.crashSpeed = outward;
      if (hard) {
        // Deflect the nose back toward the racing direction a touch.
        const tYaw = yawOf(surf.tx, surf.tz);
        state.heading = dampAngle(state.heading, tYaw, 6, dt);
        // Re-derive signed speed after the deflection.
        fx = Math.sin(state.heading); fz = Math.cos(state.heading);
        state.speed = state.vel.x * fx + state.vel.z * fz;
        fwdSpeed = state.speed;
      }
    } else {
      state.vel.x *= 0.8;
      state.vel.z *= 0.8;
    }
    state.speed = state.vel.x * Math.sin(state.heading) + state.vel.z * Math.cos(state.heading);
    fwdSpeed = state.speed;
  }

  // Lap wrap: crossing the start line forward (u wraps ~1 -> ~0) counts a
  // lap; crossing backward un-counts it (never below 1). Thresholds are
  // wide (0.9/0.1) so a briefly-sampled wrap is never missed, and
  // resetToTrack()/initState() sync lastU so teleports can't fake a lap.
  const prevU = state.lastU;
  const u = state.u;
  if (prevU > 0.9 && u < 0.1 && fwdSpeed > -1) {
    state.lap += 1;
  } else if (prevU < 0.1 && u > 0.9 && fwdSpeed < 1) {
    state.lap = Math.max(1, state.lap - 1);
  }
  state.lastU = u;

  // Wrong way: nose pointing against the track direction at speed.
  const alongTrack = Math.sin(state.heading) * surf.tx + Math.cos(state.heading) * surf.tz;
  state.wrongWay = alongTrack < -0.35 && state.speed > 3;

  state.gear = gearFor(state.speed);
  state.rpm01 = rpmFor(state.speed, throttle);
  return state;
}
