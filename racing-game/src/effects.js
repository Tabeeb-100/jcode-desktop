import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Effects (Worker 6): tire smoke, skid marks, crash sparks, boost flame.
// All pools are fixed-size and preallocated at creation. The per-frame update
// writes into reused arrays / temp objects only (no hot-loop allocations).
// ---------------------------------------------------------------------------

const SMOKE_COUNT = 300;
const SKID_COUNT = 400;
const SPARK_COUNT = 400;

const SMOKE_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (240.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const SMOKE_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float soft = smoothstep(0.5, 0.08, d);
    if (soft <= 0.001 || vAlpha <= 0.001) discard;
    gl_FragColor = vec4(vec3(0.82, 0.83, 0.86), soft * vAlpha * 0.38);
  }
`;

// Reusable temps (module-level so nothing is allocated per frame).
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _color = new THREE.Color();
const _quat = new THREE.Quaternion();
const _flatQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _matrix = new THREE.Matrix4();
const _scale = new THREE.Vector3();

// Rear-wheel local offsets on a car with forward = +Z (see car.js spec):
// length 4.4 (Z), width 1.9 (X). Left/right are mirrored, order is irrelevant.
const REAR_WHEEL_L = new THREE.Vector3(-0.85, 0.18, -1.45);
const REAR_WHEEL_R = new THREE.Vector3(0.85, 0.18, -1.45);

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function createSmoke() {
  const positions = new Float32Array(SMOKE_COUNT * 3);
  const sizes = new Float32Array(SMOKE_COUNT);
  const alphas = new Float32Array(SMOKE_COUNT);
  const velocities = new Float32Array(SMOKE_COUNT * 3);
  const life = new Float32Array(SMOKE_COUNT); // remaining seconds, <=0 = dead
  const maxLife = new Float32Array(SMOKE_COUNT);
  for (let i = 0; i < SMOKE_COUNT; i++) positions[i * 3 + 1] = -50;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: SMOKE_VERTEX,
    fragmentShader: SMOKE_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;

  return { points, positions, sizes, alphas, velocities, life, maxLife, cursor: 0 };
}

function createSparks() {
  const positions = new Float32Array(SPARK_COUNT * 3);
  const colors = new Float32Array(SPARK_COUNT * 3);
  const velocities = new Float32Array(SPARK_COUNT * 3);
  const life = new Float32Array(SPARK_COUNT);
  for (let i = 0; i < SPARK_COUNT; i++) positions[i * 3 + 1] = -50;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 11;

  return { points, positions, colors, velocities, life, cursor: 0 };
}

function createSkidMesh() {
  // Thin plane, length along local Y; flattened onto the road at placement.
  const geo = new THREE.PlaneGeometry(0.3, 1.0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x111214,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, SKID_COUNT);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  // Park every instance far below the road until the ring cursor reaches it.
  _quat.identity();
  _scale.set(0.001, 0.001, 0.001);
  _v1.set(0, -50, 0);
  _matrix.compose(_v1, _quat, _scale);
  for (let i = 0; i < SKID_COUNT; i++) mesh.setMatrixAt(i, _matrix);
  mesh.instanceMatrix.needsUpdate = true;

  return mesh;
}

function createFlame() {
  const group = new THREE.Group();
  group.name = 'boostFlame';

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff7722,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x66d9ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Cone tip points +Y by default; rotating X by -90deg aims the tip to -Z
  // (rearward), so scale.y stretches the flame backwards.
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.95, 12, 1, true), outerMat);
  outer.rotation.x = -Math.PI / 2;
  outer.position.set(0.32, 0.42, -2.62);

  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 10, 1, true), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(0.32, 0.42, -2.42);

  group.add(outer);
  group.add(inner);
  group.visible = false;
  group.renderOrder = 12;

  return { group, outer, inner };
}

export function createEffects(scene) {
  const root = new THREE.Group();
  root.name = 'effects';

  const smoke = createSmoke();
  const sparks = createSparks();
  const skidMesh = createSkidMesh();
  const skidMarks = new THREE.Group();
  skidMarks.name = 'skidMarks';
  skidMarks.add(skidMesh);

  const flame = createFlame();
  let flameAttachedTo = null;

  let smokeCursor = 0;
  let sparkCursor = 0;
  let skidCursor = 0;
  let smokeAcc = 0;
  let skidAcc = 0;
  let flameTime = 0;

  root.add(smoke.points);
  root.add(sparks.points);
  root.add(skidMarks);
  if (scene) scene.add(root);

  function emitSmoke(x, y, z, vx, vy, vz) {
    const i = smokeCursor;
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    const i3 = i * 3;
    smoke.positions[i3] = x;
    smoke.positions[i3 + 1] = y;
    smoke.positions[i3 + 2] = z;
    smoke.velocities[i3] = vx;
    smoke.velocities[i3 + 1] = vy;
    smoke.velocities[i3 + 2] = vz;
    const lifeSecs = 0.7 + Math.random() * 0.7;
    smoke.life[i] = lifeSecs;
    smoke.maxLife[i] = lifeSecs;
    smoke.sizes[i] = 0.5;
    smoke.alphas[i] = 0;
  }

  // Place one skid segment. Exported per spec (used internally for drift).
  function setSkid(x, y, z, yaw) {
    // Yaw about Y, then lay the plane flat (rotate X -90deg).
    _flatQuat.setFromEuler(_euler.set(0, yaw || 0, 0));
    _quat.setFromEuler(_euler.set(-Math.PI / 2, 0, 0));
    _quat.premultiply(_flatQuat);

    _v1.set(x, Math.max(0.02, (y || 0) + 0.02), z);
    _scale.set(1, 1.1, 1);
    _matrix.compose(_v1, _quat, _scale);
    skidMesh.setMatrixAt(skidCursor, _matrix);
    skidMesh.instanceMatrix.needsUpdate = true;
    skidCursor = (skidCursor + 1) % SKID_COUNT;
  }

  // Crash sparks. `color` may be a hex number, CSS string, or THREE.Color.
  function burst(pos, color, n = 24) {
    if (!pos) return;
    if (color && color.isColor) _color.copy(color);
    else if (color !== undefined && color !== null) _color.set(color);
    else _color.set(0xffaa33);

    const count = Math.max(1, Math.min(SPARK_COUNT, n | 0));
    const px = pos.x, py = pos.y, pz = pos.z;
    for (let k = 0; k < count; k++) {
      const i = sparkCursor;
      sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
      const i3 = i * 3;

      sparks.positions[i3] = px;
      sparks.positions[i3 + 1] = py;
      sparks.positions[i3 + 2] = pz;

      // Random direction in a sphere, biased upward/outward, speed 3..11 m/s.
      const theta = Math.random() * Math.PI * 2;
      const up = Math.random() * 2 - 0.4;
      const horiz = Math.sqrt(Math.max(0, 1 - up * up));
      const speed = 3 + Math.random() * 8;
      sparks.velocities[i3] = Math.cos(theta) * horiz * speed;
      sparks.velocities[i3 + 1] = up * speed;
      sparks.velocities[i3 + 2] = Math.sin(theta) * horiz * speed;

      const jitter = 0.75 + Math.random() * 0.45;
      sparks.colors[i3] = Math.min(1, _color.r * jitter);
      sparks.colors[i3 + 1] = Math.min(1, _color.g * jitter);
      sparks.colors[i3 + 2] = Math.min(1, _color.b * jitter);
      sparks.life[i] = 0.45 + Math.random() * 0.6;
    }
    sparks.points.geometry.attributes.color.needsUpdate = true;
  }

  function updateSmoke(dt) {
    const { positions, sizes, alphas, velocities, life, maxLife } = smoke;
    let any = false;
    for (let i = 0; i < SMOKE_COUNT; i++) {
      if (life[i] <= 0) continue;
      any = true;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) {
        positions[i3 + 1] = -50;
        alphas[i] = 0;
        sizes[i] = 0;
        continue;
      }
      // Drag + gentle rise/expansion as the particle ages.
      const drag = Math.max(0, 1 - dt * 1.6);
      velocities[i3] *= drag;
      velocities[i3 + 2] *= drag;
      velocities[i3 + 1] += dt * 0.7;
      positions[i3] += velocities[i3] * dt;
      positions[i3 + 1] += velocities[i3 + 1] * dt;
      positions[i3 + 2] += velocities[i3 + 2] * dt;

      const t = 1 - life[i] / maxLife[i]; // 0 fresh -> 1 dead
      sizes[i] = 0.5 + t * 2.2;
      alphas[i] = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    }
    if (any) {
      smoke.points.geometry.attributes.position.needsUpdate = true;
      smoke.points.geometry.attributes.aSize.needsUpdate = true;
      smoke.points.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }

  function updateSparks(dt) {
    const { positions, velocities, life } = sparks;
    let any = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      if (life[i] <= 0) continue;
      any = true;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) {
        positions[i3 + 1] = -50;
        continue;
      }
      velocities[i3 + 1] -= 9.8 * dt;
      positions[i3] += velocities[i3] * dt;
      positions[i3 + 1] += velocities[i3 + 1] * dt;
      positions[i3 + 2] += velocities[i3 + 2] * dt;
      if (positions[i3 + 1] < 0.04) {
        positions[i3 + 1] = 0.04;
        velocities[i3 + 1] *= -0.45;
        velocities[i3] *= 0.7;
        velocities[i3 + 2] *= 0.7;
      }
    }
    if (any) sparks.points.geometry.attributes.position.needsUpdate = true;
  }

  function update(dt, playerState, carGroup) {
    const step = Math.min(dt || 0, 0.05);
    if (step <= 0) return;

    updateSmoke(step);
    updateSparks(step);

    // Re-attach the boost flame if the tracked car changed.
    if (carGroup && flameAttachedTo !== carGroup) {
      if (flameAttachedTo) flameAttachedTo.remove(flame.group);
      carGroup.add(flame.group);
      flameAttachedTo = carGroup;
    }

    if (!playerState || !carGroup) {
      flame.group.visible = false;
      return;
    }

    const heading = typeof playerState.heading === 'number' ? playerState.heading : carGroup.rotation.y;
    const speed = typeof playerState.speed === 'number'
      ? playerState.speed
      : (playerState.vel ? playerState.vel.length() : 0);

    // --- Drift amount -------------------------------------------------------
    // Prefer an explicit drift/slip value if main/physics provides one,
    // otherwise derive slip from velocity vs. heading (forward = +Z).
    let drift = 0;
    if (typeof playerState.drift === 'number') {
      drift = clamp01(Math.abs(playerState.drift));
    } else if (typeof playerState.slip === 'number') {
      drift = clamp01(Math.abs(playerState.slip));
    } else if (playerState.vel) {
      // forward = (sin h, 0, cos h); right = (cos h, 0, -sin h)
      const sinH = Math.sin(heading), cosH = Math.cos(heading);
      const vx = playerState.vel.x, vz = playerState.vel.z;
      const fwdSpeed = vx * sinH + vz * cosH;
      const latSpeed = vx * cosH - vz * sinH;
      if (fwdSpeed > 4) drift = clamp01(Math.abs(latSpeed) / 9);
      else if (fwdSpeed < -4) drift = clamp01(Math.abs(latSpeed) / 12);
    }
    const handbrake = !!playerState.handbrake;
    if (handbrake && Math.abs(speed) > 4) drift = Math.max(drift, 0.6);

    // Burnout: full throttle from (near) standstill.
    const throttle = typeof playerState.throttle === 'number' ? playerState.throttle : 0;
    const burnout = throttle > 0.5 && Math.abs(speed) < 3;

    const drifting = drift > 0.28 || burnout;

    // Rear-wheel world positions (offsets rotated by the car's quaternion).
    _v1.copy(REAR_WHEEL_L).applyQuaternion(carGroup.quaternion).add(carGroup.position);
    _v2.copy(REAR_WHEEL_R).applyQuaternion(carGroup.quaternion).add(carGroup.position);

    if (drifting) {
      // Smoke: ~55/s while drifting, seeded at both rear wheels.
      smokeAcc += step * (burnout ? 70 : 55) * (0.5 + drift * 0.5);
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const left = Math.random() < 0.5;
        const src = left ? _v1 : _v2;
        emitSmoke(
          src.x + (Math.random() - 0.5) * 0.25,
          0.15 + Math.random() * 0.15,
          src.z + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 1.2,
          0.8 + Math.random() * 1.2,
          (Math.random() - 0.5) * 1.2
        );
      }

      // Skid marks: a segment at each rear wheel every ~0.55m travelled.
      skidAcc += Math.abs(speed) * step;
      if (skidAcc >= 0.55) {
        skidAcc %= 0.55;
        setSkid(_v1.x, 0, _v1.z, heading);
        setSkid(_v2.x, 0, _v2.z, heading);
      }
    } else {
      smokeAcc = 0;
      skidAcc = 0;
    }

    // --- Boost flame ---------------------------------------------------------
    const boosting = playerState.boosting === true
      || playerState.boost === true
      || (typeof playerState.boostLevel === 'number' && playerState.boostLevel > 0.05);

    if (boosting && flameAttachedTo === carGroup) {
      flameTime += step;
      const flicker = 0.8 + Math.sin(flameTime * 63) * 0.12 + Math.random() * 0.22;
      const stretch = (typeof playerState.boostLevel === 'number'
        ? 0.7 + playerState.boostLevel * 0.5
        : 1) * flicker;
      flame.group.visible = true;
      flame.outer.scale.set(flicker, stretch, flicker);
      flame.inner.scale.set(flicker, stretch * 0.9, flicker);
      flame.outer.material.opacity = 0.65 + Math.random() * 0.25;
    } else {
      flame.group.visible = false;
    }
  }

  return { update, burst, setSkid, skidMarks };
}

export default createEffects;
