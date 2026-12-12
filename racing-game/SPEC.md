# Racing Game — Swarm Contract (READ FIRST)

Build a realistic 3D car racing game in `racing-game/` using Three.js (ES modules).
Each worker owns ONE file in `racing-game/src/`. Do NOT edit other files.
Root owns `index.html`, `src/main.js`, `src/style.css`.

## Global rules
- Three.js r160+ via importmap in index.html: `"three"` and `"three/addons/"`.
- Every module: `import * as THREE from 'three';` (only import what you need).
- Units: meters. Track is a CLOSED LOOP centerline (CatmullRomCurve3, closed=true)
  in XZ plane, Y≈0. X right, Z toward camera start. Forward = decreasing? No:
  forward along curve = increasing `u` param. Cars face curve tangent.
- No external assets (no textures/models fetched). Procedural geometry/materials only.
- Keep each file self-contained, export exactly the documented API.
- `node --check` must pass on your file (ESM syntax OK).

## Track (src/track.js) — Worker 1
Export: `buildTrack(THREE)` → {
  group, curve (CatmullRomCurve3 closed), length (curve.getLength()),
  width (road half-width, e.g. 9), centerAt(u) -> Vector3,
  tangentAt(u) -> Vector3 (normalized), normalAt(u) -> Vector3 (perp in XZ),
  nearestU(pos) -> u in [0,1) closest point param (sample 400 points, refine),
  startU: 0
}
Build: asphalt ribbon following curve (BufferGeometry strip, UVs for markings),
red/white kerbs, start/finish line (checkered plane at u=0), guardrails or
tire walls on edges, grandstand boxes + floodlight poles scattered, distant
hills ring (low cones), trees (cone+cylinder) outside track, road shoulder.
Road width total 18 (half=9). Centerline control points: loop radius ~260–380m
with varied corners (chicane, hairpin). Y flat 0.

## Car (src/car.js) — Worker 2
Export: `buildCar(color)` → THREE.Group, origin at road contact center,
forward = +Z? Use forward = -Z is Three convention for lookAt... DECISION:
car forward = +X? NO — use forward = +Z and yaw = atan2(tangent.x, tangent.z).
Car dims: length 4.4 (Z), width 1.9 (X), body height ~0.55 at y 0.35–0.9.
Detailed: rounded body (box + bevel look via extra boxes), cabin/greenhouse
(dark glass), 4 wheels (cylinder rotated Z 90°, tire + rim disc + spokes),
headlights (emissive discs + SpotLights? NO lights per car except player —
just emissive), taillights (red emissive bar), rear wing, front splitter,
side mirrors, exhaust pipes, grille. Materials: MeshStandardMaterial metalness .8 roughness .35.
Also export `WHEEL_POSITIONS` = [{x,z}...] relative coords for spin/steer refs,
and attach named refs: group.userData.wheels = [FL,FR,RL,RR] meshes with
userData.steer=true for front pair. Wheels spin around their local X axis.

## Traffic (src/traffic.js) — Worker 3
Export: `createTraffic(track, count=14)` → {
  group, cars: [{mesh, u, speed, lane (offset -5..5), color}...],
  update(dt, playerPos, playerU) — advance along curve at own speed (8–22 m/s),
  keep lane offset, simple avoidance: if car ahead within 12m splice speed to match;
  orient via tangent + yaw; wheels spin. Respawn ahead if too far behind player.
}
Use buildCar from './car.js' with varied colors. Spread u evenly + jitter.

## Physics (src/physics.js) — Worker 4
Export:
- `createInput()` → input state object + `bindKeys(state)` (WASD/arrows,
  space=handbrake, shift=boost, R=reset, C=camera, M=mute; preventDefault arrows/space).
  state: {throttle, brake, steer (-1..1), handbrake, boost, resetPressed...} read live by main.
- `stepCar(state, input, dt, track, car)` mutates state:
  state = {pos:Vector3, heading (yaw rad), vel:Vector3, speed (scalar fwd),
           steerAngle, offroad:boolean, u, lap, wrongWay}
  Arcade-realistic: accel curve, drag, brake/reverse, steering speed-sensitive,
  grip loss on handbrake (drift), offroad = |lateral| > track.width-1 → drag + rumble factor,
  clamp to barriers at |lateral| > width+6 (bounce back, speed cut).
  Compute u via track.nearestU(pos), lateral via normal dot.
  Lap counting: crossing u wrap 0.99→0.01 while moving forward = lap++ (best handled in main? do here: state.lap, state.lastU internal).
- `resetToTrack(state, track)` place at nearestU center, heading=tangent, speed=20%.

## Environment (src/environment.js) — Worker 5
Export: `buildEnvironment(scene, renderer)` → { sun, hemi, update(t, camera) }
- Sky: large sphere with gradient shader OR Sky addon — simple ShaderMaterial
  gradient dome (horizon warm → zenith blue) + sun disc glow. Fog: scene.fog = Fog(0xc7d7ea, 120, 900) style.
- DirectionalLight sun w/ shadows (2048 map, fitted ortho ~180), HemisphereLight.
- Ground: big circle plane grass green with subtle color noise via vertex colors
  or canvas texture (procedural canvas OK). 
- Clouds: ~25 billboard-ish groups of white spheres flattened, drift slowly.
- update(t): drift clouds, subtle sun shimmer none. Keep cheap.

## Effects (src/effects.js) — Worker 6
Export: `createEffects(scene)` → {
  update(dt, playerState, carGroup),
  burst(pos, color, n=24) — spark burst on crash,
  setSkid(x,y,z,yaw) internal,
  skidMarks: THREE.Group (add dark plane strips where drifting),
  speedLines? FOV kick handled by main.
}
- Tire smoke: Points pool (e.g. 300 particles) emitted at rear wheels when
  |drift| high or burnout from standstill; fade+grow.
- Skid marks: pool of thin dark planes on road when drifting, cap ~400, recycle.
- Crash sparks: burst() Points with velocities+gravity.
- Exhaust flame when boosting (cone additive at exhaust, flicker).
Keep pools fixed-size, no per-frame allocations in hot loop (reuse arrays).

## Audio (src/audio.js) — Worker 7
Export: `createAudio()` → { start() (resume ctx on gesture), setEngine(rpm01, load),
  setSkid(amount), crash(), countBeep(final:boolean), toggleMute() -> bool, muted }
WebAudio only, no assets: engine = 2 oscillators (saw+square detuned) → lowpass,
freq 60→220Hz by rpm; skid = filtered noise buffer loop, gain by amount;
crash = noise burst + low thud; beep = sine 440/880 short.
Master gain 0.5, compressor. Must no-op safely before start().

## HUD (src/hud.js) — Worker 8
Export: `createHUD()` → { update(state, race), showMessage(text, sub?), setLapTimes(lap,total,best) }
DOM in index (elements exist): #speedVal #speedUnit #gear #rpmBar #lapVal
#timeVal #bestVal #posVal #msgBox #offroadTag. Style in style.css is root's —
wait, HUD worker also writes CSS into src/hud.css? NO: HUD worker writes
`src/hud.js` only; root adds HUD styles to style.css from hud worker's class list —
CONTRACT: use these classes/ids exactly: .hud, .speedo(.speed-num,.speed-unit),
.rpm-wrap>#rpmBar, .race-info spans #lapVal #timeVal #bestVal #posVal,
#msgBox (.msg-title,.msg-sub), #offroadTag, .boost-bar>#boostBar.
update(): speed km/h = speed*3.6 round; gear from speed thresholds (1..6,R);
rpm01 = frac-ish from speed within gear; boost 0..1 (pass via state.boostLevel);
offroadTag visible if state.offroad; wrongWay tag if state.wrongWay (reuse offroadTag text swap via showMessage? simpler: #offroadTag textContent set here).

## Minimap (src/minimap.js) — Worker 9
Export: `createMinimap(canvasEl, track)` → { draw(playerU, trafficUs, playerProgress) }
Precompute curve points (220 samples), fit to canvas with padding.
Draw: dark rounded bg handled by CSS; track path thick dark stroke + lighter center line,
start line tick, traffic dots (colored), player dot white pulsing ring.
Handle DPR scaling internally. Called each frame by main (cheap 2D).

## Menus (src/menus.js) — Worker 10
Export: `createMenus(callbacks)` → { showMenu(), hideAll(), showCountdown(cb), showResults(data) }
DOM ids root provides in index.html: #menu (title, buttons #btnStart #btnHow,
#howPanel), #countdown, #results (#resBody, #btnRestart #btnMenu).
callbacks: { onStart(), onRestart(), onMenu() }.
showCountdown: 3·2·1·GO! big center text, beeps via callbacks.beep(final) if provided, then cb().
showResults(data): fill table rows from {lap,total,best} strings, show panel.
Menu styling classes: .menu-panel .big-btn .count-num — root styles style.css; USE THOSE NAMES.
Also keyboard: Enter on menu = start.

## main.js (root, not a worker)
Imports all above, sets up renderer (shadowMap PCFSoft, ACESFilmic, sRGB),
camera chase (lerp, FOV speed kick, slight shake offroad), countdown flow,
lap timing, traffic updates, effects/audio hooks, resize, pause on blur,
demo attract camera on menu (slow orbit of track until start).
