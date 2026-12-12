# APEX VELOCITY — Perf / FPS Budget Audit (AGT071-080, S8)

Scope: `racing-game/` (Three.js, procedural, no assets). Static audit of
`src/` + the fixes landed in `src/main.js` only (other lanes untouched).
No GPU in this environment, so frame numbers below are budgeted/estimated
from draw-call counts and Three.js r160 costs, not measured timings.
Runtime truth is exposed at `window.__apexPerf` = `{fps (EMA), frameMs,
dpr, calls, triangles}` (renderer.info from the previous frame).

## Budget (target 60 fps = 16.7 ms)

| Slice | Budget | Notes |
|---|---|---|
| Simulation (physics+traffic) | <= 2.0 ms | see below, currently fine |
| Scene-graph traversal + draw submission | <= 3.0 ms | **the risk**, see draw calls |
| Shadow pass (2048 PCFSoft) | <= 3.0 ms | re-renders all casters |
| Main pass raster (MSAA, DPR<=2, ACES) | <= 7.0 ms | scales with pixels * 4 at DPR 2 |
| HUD + minimap (2D/DOM) | <= 1.0 ms | minimap now throttled |
| Headroom / spikes (crash burst, lap) | <= 0.7 ms | |

## Where the frame goes (static counts)

Renderer (`main.js:236-243`): `antialias:true`, `setPixelRatio(min(2,dpr))`,
`PCFSoftShadowMap`, ACESFilmic, sRGB. At 1920x1080 CSS + DPR 2 that is a
3840x2160 render target *with MSAA* = roughly 4x the fragment work of
1080p. This is the single biggest GPU lever.

Draw calls (estimated, before frustum culling):
- Cars: `buildCar` = 23 `Mesh` per car. Player + 14 traffic = **~345 calls**,
  and every mesh sets `castShadow+receiveShadow` (car.js), so all 345 also
  render into the shadow map.
- Trees (track.js:402-429): 140 trees x 3 meshes (trunk + 2 cones) =
  **~420 calls**, all `castShadow=true`, none instanced.
- Floodlights (track.js:346-349): 14 x (pole+frame+8 lamps) = **~140 calls**.
- Grandstands: 5 x ~12 = ~60, most `castShadow=true`.
- Clouds (environment.js): ~25 groups of flattened spheres, ~75-125 calls.
- Good: barriers are one `InstancedMesh` (track.js:258); ribbon/kerb/road
  are single meshes; effects use pooled `Points`/`InstancedMesh` with
  `frustumCulled=false` (correct for pooled particles).
- Total order **~1,000-1,200 calls/frame** submitted, plus a near-equal
  shadow-pass submission for casters. Three.js skips off-frustum draws,
  but traversal, matrix updates and projectObject bookkeeping still run
  over every object every frame. On a mid laptop that alone can eat the
  3 ms submission budget.

Per-frame CPU (logic, excluding GPU):
- `traffic.update`: O(n^2) avoidance is 14*13 = trivial; but `placeCar`
  calls `track.centerAt/tangentAt/normalAt` per car per frame, and each
  allocates a fresh `Vector3` (`curve.getPointAt/getTangentAt` without a
  target, track.js:37-55) -> ~42 allocs/frame + copies.
- `physics.stepCar` -> `track.nearestU`: 400-sample scan + 24-iteration
  golden-section refinement, each refine step allocates via `centerAt`.
  ~424 distance evals/frame for the player alone. Fine in isolation
  (<0.5 ms) but pure GC pressure at 60 fps.
- HUD: textContent/style writes every frame (hud.js:88-145) — cheap
  individually, but `setLapTimes` is called twice per frame from main
  (update + explicit), and minimap redrew its full 2D path every frame.
- `main.js` camera: 3-5 `new Vector3` + 2 `.clone()` per frame in chase/
  hood modes. Fixed in this audit (hoisted temps).

## Fixes landed in `src/main.js` (this lane)

1. **Adaptive DPR governor** — EMA frame time; if EMA > 19 ms for >60
   frames step DPR 2 -> 1.75 -> 1.5 -> 1.25 -> 1; recover after 300 fast
   frames (EMA < 12 ms). Hysteresis prevents resolution flutter. This is
   the safe lever that does not touch other lanes' files.
2. **Minimap throttled to 20 Hz** in racing (was every frame) and the
   500 ms menu heartbeat now no-ops outside menu mode. Traffic `u` values
   go into a preallocated cache instead of a fresh `.map()` array.
3. **Hoisted camera temp vectors** — zero allocations in `updateCamera`.
4. **`window.__apexPerf`** telemetry (fps/frameMs/dpr/calls/triangles)
   for live verification in devtools.

## Recommendations for owning lanes (not done here, file ownership)

P0 (biggest win, lowest risk):
- Instance the trees: one `InstancedMesh` per part (trunk, cone1, cone2)
  with per-instance matrix from the existing placement loop
  (track.js:390-429). 420 calls -> 3. Set `castShadow=false` on trees;
  at 2048/360 m the texel is ~18 cm, tree shadows barely read anyway.
- Same for floodlight lamps + grandstand rows, or at minimum
  `castShadow=false` on floodlight heads/grandstand poles.
- Cars: traffic cars do not need `receiveShadow=true` on every panel and
  the shadow pass doubles their cost. Keep player full-detail; for
  traffic, cast shadow from body+wheels only.

P1:
- Shadow map 2048 -> 1024 halves shadow-pass cost; the ortho box is
  +/-180 m so 1024 gives ~35 cm texels (soft but fine with PCFSoft), or
  shrink the box to +/-120 m and keep 2048 (~12 cm texels, sharper AND
  cheaper to frustum-cull into). Recentre already snaps to a 20 m grid
  (environment.js:298-310), good.
- `antialias:true` at DPR 2 is largely wasted (pixels already dense).
  Consider `antialias:false` when DPR >= 1.5, or FXAA. Note toggling
  requires renderer recreation, so do it once at startup from DPR.
- `track.centerAt/tangentAt/normalAt` should accept an optional target
  (Curve.getPointAt(u, target) already supports it) and traffic/physics
  should pass reused temps. Removes ~50 allocs/frame of GC churn.
- Cache `nearestU` result: physics already knows last u; search a window
  around it (e.g. +/-40 samples) with full scan as fallback. 400 -> ~80
  evals. Careful at hairpins where the closest point can jump segments.

P2:
- Clouds: merge each cloud's spheres into one geometry or use a single
  InstancedMesh of flattened spheres; drift via instance matrix in
  update() instead of moving ~100 groups.
- HUD: skip text writes when the string is unchanged (cache last values
  in hud.js); drop the duplicate `setLapTimes` call in main.
- `renderer.info.autoReset` is fine; if telemetry logging is added later,
  sample it once per 500 ms, not per frame.

## Verification

- `node --check` passes on all `src/*.js` including patched main.js.
- No behaviour change: governor only moves DPR steps within [1, cap],
  minimap cadence 60 -> 20 Hz is visually identical for a dot map,
  camera math unchanged (same vectors, hoisted).
- Live check: open the game, run `window.__apexPerf` in console;
  `calls`/`triangles` confirm the draw-call estimates above, `dpr`
  shows the governor stepping on weaker GPUs.
