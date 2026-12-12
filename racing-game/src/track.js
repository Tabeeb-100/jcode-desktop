import * as THREE from 'three';

/**
 * buildTrack(THREE) — Worker 1.
 * Returns { group, curve, length, width, centerAt, tangentAt, normalAt, nearestU, startU }
 * width = road half-width (9), total road width 18m.
 * Closed CatmullRom loop in XZ plane, Y = 0, forward = increasing u.
 * THREE param is optional: defaults to the imported module so callers may
 * pass the same namespace (as main.js does) or omit it.
 */
export function buildTrack(ThreeArg) {
  const T = ThreeArg || THREE;

  const HALF = 9; // road half-width
  const WIDTH = HALF;

  // --- Centerline: varied loop, radius ~260-380m, chicane + hairpin ---
  // Points ordered around the loop (XZ). First point is the start/finish
  // straight; u=0 lands on that straight.
  const pts = [
    [0, -320], [140, -300], [250, -225], [315, -95],      // T1 sweeper into right side
    [300, 35],                                            // down the east side
    [215, 95], [245, 175], [180, 225],                    // chicane (in-out-in)
    [70, 195], [-35, 260], [-130, 245],                   // onto the hairpin approach
    [-185, 165], [-145, 95], [-185, 40],                  // hairpin (tight, ~180deg)
    [-260, 55], [-325, -15], [-335, -140],                // west side, fast kink
    [-285, -240], [-165, -295], [-70, -330],              // back to main straight
  ].map(([x, z]) => new T.Vector3(x, 0, z));

  const curve = new T.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const length = curve.getLength();

  const group = new T.Group();
  group.name = 'track';

  // --- API helpers ---
  function centerAt(u) {
    const uu = ((u % 1) + 1) % 1;
    return curve.getPointAt(uu);
  }
  function tangentAt(u) {
    const uu = ((u % 1) + 1) % 1;
    const t = curve.getTangentAt(uu);
    t.y = 0;
    return t.normalize();
  }
  function normalAt(u) {
    const t = tangentAt(u);
    // Perp in XZ: rotate tangent +90deg about Y => (t.z, 0, -t.x)? Use
    // right-hand: right = (tz, 0, -tx) is tangent rotated -90... choose a
    // consistent lateral direction: n = new Vector3(t.z, 0, -t.x) is the
    // left normal when forward is +Z-ish; sign only needs consistency for
    // physics lateral = dot(pos-center, normal). We return that perp.
    return new T.Vector3(t.z, 0, -t.x).normalize();
  }

  // Pre-sampled points for nearestU (spec: sample 400, refine).
  const SAMPLES = 400;
  const samples = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) samples[i] = curve.getPointAt(i / SAMPLES);

  function nearestU(pos) {
    let best = 0, bestD2 = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const p = samples[i];
      const dx = pos.x - p.x, dz = pos.z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    // Golden-section refinement on the arc between neighbours (wrapped).
    const step = 1 / SAMPLES;
    const distAt = (u) => {
      const p = centerAt(u);
      const dx = pos.x - p.x, dz = pos.z - p.z;
      return dx * dx + dz * dz;
    };
    let a = best * step - step, b = best * step + step;
    const gr = (Math.sqrt(5) - 1) / 2;
    let c = b - gr * (b - a), d = a + gr * (b - a);
    let fc = distAt(c), fd = distAt(d);
    for (let i = 0; i < 24; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = distAt(c); }
      else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = distAt(d); }
    }
    const u = ((a + b) / 2) % 1;
    return u < 0 ? u + 1 : u;
  }

  // Deterministic pseudo-random for scenery scatter (stable layout).
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  // --- Procedural asphalt canvas texture with markings ---
  // Texture U runs across road (0..1 = -HALF..+HALF), V along length.
  // Markings drawn: edge lines at |x|~8.2, dashed center line, lane lines.
  function asphaltTexture() {
    if (typeof document === 'undefined') return null;
    const W = 512, H = 512;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#33363b';
    ctx.fillRect(0, 0, W, H);
    // asphalt noise
    for (let i = 0; i < 9000; i++) {
      const g = 42 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
      ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
    }
    // darker tyre bands
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(W * 0.22, 0, W * 0.13, H);
    ctx.fillRect(W * 0.65, 0, W * 0.13, H);
    const xFor = (m) => ((m + HALF) / (HALF * 2)) * W; // meters -> px
    // solid edge lines (white)
    ctx.fillStyle = '#e8e8e6';
    ctx.fillRect(xFor(-8.3), 0, 5, H);
    ctx.fillRect(xFor(8.3) - 5, 0, 5, H);
    // lane divider dashes at x = -3, +3
    ctx.fillStyle = 'rgba(240,240,235,0.85)';
    for (const lx of [-3, 3]) {
      for (let y = 0; y < H; y += 64) ctx.fillRect(xFor(lx) - 2, y, 4, 34);
    }
    // center dashes (yellow-ish white, longer)
    ctx.fillStyle = 'rgba(255,230,150,0.9)';
    for (let y = 0; y < H; y += 128) ctx.fillRect(xFor(0) - 3, y, 6, 62);

    const tex = new T.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // --- Ribbon geometry builder ---
  // Strip between offsets [off0, off1] at height y, UV: u across, v along (v in repeats).
  function ribbon(off0, off1, y, vScale, segments) {
    const verts = [], uvs = [], idx = [];
    segments = segments || 400;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const c = centerAt(u);
      const n = normalAt(u);
      const lx = c.x + n.x * off0, lz = c.z + n.z * off0;
      const rx = c.x + n.x * off1, rz = c.z + n.z * off1;
      verts.push(lx, y, lz, rx, y, rz);
      uvs.push(0, u * vScale, 1, u * vScale);
      if (i < segments) {
        const a = i * 2, b = a + 1, cc = a + 2, d = a + 3;
        idx.push(a, cc, b, b, cc, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // Asphalt: vScale so one texture tile (512px incl. 62px dash) ~ every 24m.
  const vTiles = Math.max(8, Math.round(length / 24));
  const asphaltMat = new T.MeshStandardMaterial({
    map: asphaltTexture() || undefined,
    color: 0xffffff, roughness: 0.95, metalness: 0.0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  if (!asphaltMat.map) asphaltMat.color.set(0x33363b);
  const road = new T.Mesh(ribbon(-HALF, HALF, 0.02, vTiles), asphaltMat);
  road.receiveShadow = true;
  road.name = 'road';
  group.add(road);

  // Road shoulder: wider, slightly darker strip under kerbs/asphalt.
  const shoulder = new T.Mesh(
    ribbon(-HALF - 2.2, HALF + 2.2, 0.005, 40),
    new T.MeshStandardMaterial({ color: 0x4a4d4a, roughness: 1 })
  );
  shoulder.receiveShadow = true;
  shoulder.name = 'shoulder';
  group.add(shoulder);

  // --- Kerbs: alternating red/white blocks along both edges ---
  function kerbTexture() {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#d23b2e'; ctx.fillRect(0, 0, 64, 32);
    ctx.fillStyle = '#f2f0ea'; ctx.fillRect(0, 32, 64, 32);
    const tex = new T.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const kerbMat = new T.MeshStandardMaterial({
    map: kerbTexture() || undefined, color: 0xffffff, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  if (!kerbMat.map) kerbMat.color.set(0xc23a2c);
  const kerbTiles = Math.round(length / 6); // each tile ~6m => 3m red / 3m white
  for (const side of [-1, 1]) {
    const inner = side * HALF;
    const outer = side * (HALF + 1.4);
    const kerb = new T.Mesh(ribbon(Math.min(inner, outer), Math.max(inner, outer), 0.045, kerbTiles), kerbMat);
    kerb.receiveShadow = true;
    kerb.name = side < 0 ? 'kerb-left' : 'kerb-right';
    group.add(kerb);
  }

  // --- Start/finish line: checkered plane across road at u = 0 ---
  function checkerTexture() {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const ctx = cv.getContext('2d');
    const cw = 32, ch = 32;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111214' : '#f5f5f2';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  {
    const c0 = centerAt(0);
    const t0 = tangentAt(0);
    const line = new T.Mesh(
      new T.PlaneGeometry(HALF * 2, 4),
      new T.MeshStandardMaterial({ map: checkerTexture() || undefined, color: 0xffffff, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    );
    if (!line.material.map) line.material.color.set(0x222222);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = 0;
    const holder = new T.Group();
    holder.position.copy(c0);
    holder.position.y = 0.06;
    holder.rotation.y = Math.atan2(t0.x, t0.z);
    line.receiveShadow = true;
    holder.add(line);
    holder.name = 'start-line';
    group.add(holder);
  }

  // --- Barriers / tire walls ---
  // Instanced boxes every ~8m at +/- (HALF+4.5), alternating light concrete
  // color with occasional tire-stack look via darker instances. Offset far
  // enough that physics barrier clamp (width+6) sits just outside them.
  {
    const barrierOff = HALF + 4.5;
    const stepM = 8;
    const countPerSide = Math.floor(length / stepM);
    const geo = new T.BoxGeometry(1.2, 0.9, stepM * 0.96);
    const mat = new T.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.9 });
    const inst = new T.InstancedMesh(geo, mat, countPerSide * 2);
    inst.castShadow = true; inst.receiveShadow = true;
    inst.name = 'barriers';
    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    const s = new T.Vector3(1, 1, 1);
    const pos = new T.Vector3();
    const col = new T.Color();
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < countPerSide; i++) {
        const u = i / countPerSide;
        const c = centerAt(u), n = normalAt(u), t = tangentAt(u);
        pos.set(c.x + n.x * barrierOff * side, 0.45, c.z + n.z * barrierOff * side);
        const yaw = Math.atan2(t.x, t.z);
        e.set(0, yaw, 0); q.setFromEuler(e);
        m4.compose(pos, q, s);
        inst.setMatrixAt(k, m4);
        // every ~5th block: dark tire-wall tint
        if (i % 5 === 3) col.set(0x2e3033); else col.set(0xb9bcbe);
        inst.setColorAt(k, col);
        k++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  // --- Grandstands near start straight + a couple of corners ---
  const standMats = [
    new T.MeshStandardMaterial({ color: 0x8f979e, roughness: 0.85 }),
    new T.MeshStandardMaterial({ color: 0x35507a, roughness: 0.7 }),
    new T.MeshStandardMaterial({ color: 0xc7cdd2, roughness: 0.8 }),
    new T.MeshStandardMaterial({ color: 0x7a2e28, roughness: 0.8 }),
  ];
  function grandstand(u, side, dist) {
    const c = centerAt(u), n = normalAt(u), t = tangentAt(u);
    const g = new T.Group();
    g.position.set(c.x + n.x * dist * side, 0, c.z + n.z * dist * side);
    g.rotation.y = Math.atan2(t.x, t.z) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI;
    // stepped seating: 6 rows rising away from track
    for (let r = 0; r < 6; r++) {
      const row = new T.Mesh(new T.BoxGeometry(26, 0.9, 1.6), standMats[r % standMats.length]);
      row.position.set(0, 0.9 + r * 0.85, -r * 1.7);
      row.castShadow = true; row.receiveShadow = true;
      g.add(row);
    }
    // base + roof on poles
    const base = new T.Mesh(new T.BoxGeometry(27, 1, 12), standMats[0]);
    base.position.set(0, 0.5, -4.2); base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    const roof = new T.Mesh(new T.BoxGeometry(27, 0.25, 11), standMats[1]);
    roof.position.set(0, 8.2, -4.4); roof.rotation.x = 0.12; roof.castShadow = true;
    g.add(roof);
    const poleGeo = new T.CylinderGeometry(0.18, 0.18, 8, 8);
    for (const px of [-12, -4, 4, 12]) {
      const pole = new T.Mesh(poleGeo, standMats[2]);
      pole.position.set(px, 4, -8.6); pole.castShadow = true;
      g.add(pole);
    }
    g.name = 'grandstand';
    return g;
  }
  group.add(grandstand(0.015, -1, 26));
  group.add(grandstand(0.045, -1, 27));
  group.add(grandstand(0.985, 1, 26));
  group.add(grandstand(0.30, 1, 28));
  group.add(grandstand(0.58, -1, 28));

  // --- Floodlight poles ---
  const floodHeadMat = new T.MeshStandardMaterial({ color: 0xdadfe3, emissive: 0xfff3d0, emissiveIntensity: 0.9, roughness: 0.4 });
  const poleMat = new T.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.6, metalness: 0.6 });
  function floodlight(u, side, dist) {
    const c = centerAt(u), n = normalAt(u), t = tangentAt(u);
    const g = new T.Group();
    g.position.set(c.x + n.x * dist * side, 0, c.z + n.z * dist * side);
    g.rotation.y = Math.atan2(t.x, t.z) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    const pole = new T.Mesh(new T.CylinderGeometry(0.22, 0.3, 13, 10), poleMat);
    pole.position.y = 6.5; pole.castShadow = true;
    g.add(pole);
    const head = new T.Group();
    head.position.y = 13;
    head.rotation.x = 0.5;
    const frame = new T.Mesh(new T.BoxGeometry(3.4, 1.4, 0.25), poleMat);
    head.add(frame);
    const lampGeo = new T.BoxGeometry(0.7, 0.5, 0.12);
    for (let r = 0; r < 2; r++) for (let cc = 0; cc < 4; cc++) {
      const lamp = new T.Mesh(lampGeo, floodHeadMat);
      lamp.position.set(-1.2 + cc * 0.8, -0.35 + r * 0.7, 0.18);
      head.add(lamp);
    }
    g.add(head);
    g.name = 'floodlight';
    return g;
  }
  const nf = 14;
  for (let i = 0; i < nf; i++) {
    const u = i / nf + 0.02 / nf;
    group.add(floodlight(u, i % 2 ? 1 : -1, 15));
  }

  // --- Hills ring: low cones far outside ---
  {
    const hillMat = new T.MeshStandardMaterial({ color: 0x5d7d5a, roughness: 1 });
    const hillMat2 = new T.MeshStandardMaterial({ color: 0x6e8a63, roughness: 1 });
    const nHills = 10;
    for (let i = 0; i < nHills; i++) {
      const ang = (i / nHills) * Math.PI * 2 + rand() * 0.3;
      const dist = 560 + rand() * 180;
      const r = 130 + rand() * 110;
      const h = 45 + rand() * 55;
      const hill = new T.Mesh(new T.ConeGeometry(r, h, 7), i % 2 ? hillMat : hillMat2);
      hill.position.set(Math.cos(ang) * dist, h / 2 - 4, Math.sin(ang) * dist);
      hill.rotation.y = rand() * Math.PI;
      hill.name = 'hill';
      group.add(hill);
    }
  }

  // --- Trees: cone + cylinder, outside track ---
  // Min distance to any sampled centerline point keeps them off the road.
  function clearOfTrack(x, z, margin) {
    for (let i = 0; i < samples.length; i += 2) {
      const p = samples[i];
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < margin * margin) return false;
    }
    return true;
  }
  {
    const trunkGeo = new T.CylinderGeometry(0.22, 0.32, 1.8, 7);
    const trunkMat = new T.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 });
    const leafMats = [
      new T.MeshStandardMaterial({ color: 0x2f6b2f, roughness: 1 }),
      new T.MeshStandardMaterial({ color: 0x3d7d37, roughness: 1 }),
      new T.MeshStandardMaterial({ color: 0x27592c, roughness: 1 }),
    ];
    const leafGeo = new T.ConeGeometry(1.7, 4.2, 8);
    const leafGeo2 = new T.ConeGeometry(1.25, 3.0, 8);
    const treeGroup = new T.Group();
    treeGroup.name = 'trees';
    let placed = 0, tries = 0;
    while (placed < 140 && tries < 3000) {
      tries++;
      const u = rand();
      const side = rand() < 0.5 ? -1 : 1;
      const dist = 17 + rand() * 55;
      const c = centerAt(u), n = normalAt(u);
      const x = c.x + n.x * dist * side + (rand() - 0.5) * 8;
      const z = c.z + n.z * dist * side + (rand() - 0.5) * 8;
      if (!clearOfTrack(x, z, 16)) continue;
      const s = 0.8 + rand() * 0.9;
      const tree = new T.Group();
      tree.position.set(x, 0, z);
      tree.scale.setScalar(s);
      tree.rotation.y = rand() * Math.PI * 2;
      const trunk = new T.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.9; trunk.castShadow = true;
      tree.add(trunk);
      const mat = pick(leafMats);
      const c1 = new T.Mesh(leafGeo, mat);
      c1.position.y = 3.4; c1.castShadow = true;
      tree.add(c1);
      const c2 = new T.Mesh(leafGeo2, mat);
      c2.position.y = 5.2; c2.castShadow = true;
      tree.add(c2);
      treeGroup.add(tree);
      placed++;
    }
    group.add(treeGroup);
  }

  return {
    group,
    curve,
    length,
    width: WIDTH,
    centerAt,
    tangentAt,
    normalAt,
    nearestU,
    startU: 0,
  };
}

export default buildTrack;
