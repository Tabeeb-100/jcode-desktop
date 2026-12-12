// Minimap (Worker 9) — see SPEC.md "Minimap (src/minimap.js)".
// Export: createMinimap(canvasEl, track) -> { draw(playerU, trafficUs, playerProgress) }
// Pure 2D canvas, no Three.js needed. Dark rounded bg is handled by CSS.

const SAMPLES = 220;
const PADDING = 16; // CSS px, inset from canvas edge when fitting the loop
const TRAFFIC_COLORS = [
  '#ffb020', '#3ec6ff', '#ff5d8f', '#7dff6a',
  '#b388ff', '#ffd23e', '#4dffc3', '#ff7a59',
];

function wrap01(u) {
  if (!Number.isFinite(u)) return 0;
  return ((u % 1) + 1) % 1;
}

function colorToCss(color, fallback) {
  if (typeof color === 'string' && color) return color;
  if (typeof color === 'number' && Number.isFinite(color)) {
    return '#' + (color & 0xffffff).toString(16).padStart(6, '0');
  }
  return fallback;
}

// Normalise one traffic entry (number u, or {u, color} car object) or return null.
function trafficEntry(item, index) {
  if (typeof item === 'number') {
    return { u: wrap01(item), color: TRAFFIC_COLORS[index % TRAFFIC_COLORS.length] };
  }
  if (item && typeof item === 'object') {
    const u = typeof item.u === 'number' ? item.u
      : (item.mesh && item.mesh.userData && typeof item.mesh.userData.u === 'number'
        ? item.mesh.userData.u : NaN);
    if (!Number.isFinite(u)) return null;
    return {
      u: wrap01(u),
      color: colorToCss(
        item.color !== undefined ? item.color : item.colour,
        TRAFFIC_COLORS[index % TRAFFIC_COLORS.length]),
    };
  }
  return null;
}

export function createMinimap(canvasEl, track) {
  const canvas = canvasEl || null;
  const ctx = canvas && typeof canvas.getContext === 'function'
    ? canvas.getContext('2d') : null;

  if (!canvas || !ctx || !track) {
    return { draw() {} };
  }

  // --- Precompute 220 centreline samples (world XZ) -------------------------
  const pts = []; // [{x, z}]
  const useCurve = track.curve
    && typeof track.curve.getPointAt === 'function';
  const usePoint = track.curve && typeof track.curve.getPoint === 'function';
  for (let i = 0; i < SAMPLES; i++) {
    const u = i / SAMPLES;
    let p = null;
    try {
      if (useCurve) p = track.curve.getPointAt(u, p);
      else if (typeof track.centerAt === 'function') p = track.centerAt(u);
      else if (usePoint) p = track.curve.getPoint(u, p);
    } catch { p = null; }
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
      pts.push({ x: p.x, z: p.z });
    }
  }

  if (pts.length < 2) {
    return { draw() {} };
  }

  // World bounds -> fitted transform (recomputed when CSS size changes).
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const worldW = Math.max(maxX - minX, 1);
  const worldH = Math.max(maxZ - minZ, 1);
  const roadHalfWidth = Number.isFinite(track.width) && track.width > 0
    ? track.width : 9;

  let cssW = 0, cssH = 0;   // current CSS-pixel size of the canvas
  let scale = 1, offX = 0, offZ = 0;

  function refit() {
    const w = canvas.clientWidth || canvas.width || 180;
    const h = canvas.clientHeight || canvas.height || 180;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const pxW = Math.round(w * dpr);
    const pxH = Math.round(h * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    // Always re-assert the transform so setting canvas.width can't leak state.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (w === cssW && h === cssH) return;
    cssW = w; cssH = h;
    const pad = Math.min(PADDING, w * 0.15, h * 0.15);
    scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldH);
    offX = (w - worldW * scale) / 2 - minX * scale;
    offZ = (h - worldH * scale) / 2 - minZ * scale;
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', refit);
  }
  refit();

  // World (x,z) -> canvas CSS px. Map north = -Z up, so canvas y follows +Z.
  // Interpolates smoothly between adjacent samples for any u in [0,1).
  function mapU(u, out) {
    const f = wrap01(u) * SAMPLES;
    const i = Math.floor(f) % SAMPLES;
    const j = (i + 1) % SAMPLES;
    const t = f - Math.floor(f);
    const a = pts[i], b = pts[j];
    out.x = (a.x + (b.x - a.x) * t) * scale + offX;
    out.y = (a.z + (b.z - a.z) * t) * scale + offZ;
    return out;
  }

  function tracePath() {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i].x * scale + offX;
      const y = pts[i].z * scale + offZ;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // Partial arc from u=0 to u=endU (the travelled portion of the loop).
  function traceArc(endU) {
    const end = Math.floor(wrap01(endU) * SAMPLES);
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale + offX, pts[0].z * scale + offZ);
    for (let i = 1; i <= end; i++) {
      ctx.lineTo(pts[i].x * scale + offX, pts[i].z * scale + offZ);
    }
    // Smooth endpoint between the last whole sample and the next.
    const p = mapU(endU, _tmp);
    ctx.lineTo(p.x, p.y);
  }

  const _tmp = { x: 0, y: 0 };
  const _player = { x: 0, y: 0 };
  const _ahead = { x: 0, y: 0 };

  function draw(playerU, trafficUs, playerProgress) {
    refit(); // cheap: no-ops when size/DPR unchanged, keeps us responsive
    ctx.clearRect(0, 0, cssW, cssH);

    const w = cssW, h = cssH;
    const roadPx = Math.max(7, roadHalfWidth * 2 * scale);

    // Track ribbon: thick dark stroke, then a lighter centre line.
    tracePath();
    ctx.strokeStyle = 'rgba(28,34,46,0.95)';
    ctx.lineWidth = roadPx;
    ctx.lineJoin = 'round';
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = 'rgba(90,104,128,0.85)';
    ctx.lineWidth = Math.max(1.5, roadPx * 0.16);
    ctx.stroke();

    // Travelled portion, from the start line up to the player's progress.
    const progressU = (typeof playerProgress === 'number' && Number.isFinite(playerProgress))
      ? wrap01(playerProgress) : wrap01(playerU || 0);
    if (progressU > 0.001) {
      traceArc(progressU);
      ctx.strokeStyle = '#ff7847';
      ctx.lineWidth = Math.max(2, roadPx * 0.34);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Start/finish tick across the road at u=0.
    const s0 = pts[0];
    const s1 = pts[1];
    let tx = s1.x - s0.x, tz = s1.z - s0.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const nx = -tz, nz = tx; // perpendicular in XZ
    const cx = s0.x * scale + offX, cy = s0.z * scale + offZ;
    ctx.beginPath();
    ctx.moveTo(cx - nx * roadHalfWidth * scale, cy - nz * roadHalfWidth * scale);
    ctx.lineTo(cx + nx * roadHalfWidth * scale, cy + nz * roadHalfWidth * scale);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, roadPx * 0.22);
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Traffic dots.
    if (trafficUs && typeof trafficUs.length === 'number') {
      const r = Math.max(2.2, Math.min(4, roadPx * 0.34));
      for (let i = 0; i < trafficUs.length; i++) {
        const c = trafficEntry(trafficUs[i], i);
        if (!c) continue;
        mapU(c.u, _tmp);
        ctx.beginPath();
        ctx.arc(_tmp.x, _tmp.y, r, 0, Math.PI * 2);
        ctx.fillStyle = c.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,10,16,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Player: white dot with a pulsing ring and a short heading tick.
    mapU(playerU || 0, _player);
    mapU((playerU || 0) + 1 / SAMPLES, _ahead);
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const pulse = (now % 1.6) / 1.6;                 // 0..1 expansion cycle
    const ringR = 5 + pulse * 7;
    ctx.beginPath();
    ctx.arc(_player.x, _player.y, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${(1 - pulse) * 0.9})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(_player.x, _player.y, Math.max(3, roadPx * 0.42), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,10,16,0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Forward tick toward the next sample (direction of travel along curve).
    let dx = _ahead.x - _player.x, dy = _ahead.y - _player.y;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    const hr = Math.max(3, roadPx * 0.42);
    ctx.beginPath();
    ctx.moveTo(_player.x + dx * hr, _player.y + dy * hr);
    ctx.lineTo(_player.x + dx * (hr + 4), _player.y + dy * (hr + 4));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.stroke();

    return w > 0 && h > 0; // true when a frame was actually painted
  }

  return { draw };
}
