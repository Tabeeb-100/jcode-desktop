import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Environment (Worker 5) -- SPEC: Environment (src/environment.js)
//
// Export: buildEnvironment(scene, renderer) -> { sun, hemi, update(t, camera) }
//
//   * Sky      : large BackSide sphere, custom gradient ShaderMaterial
//                (warm horizon -> blue zenith) + sun disc glow.
//   * Fog      : scene.fog = Fog(0xc7d7ea, 120, 900).
//   * Sun      : DirectionalLight w/ shadows (2048 map, fitted ortho ~180).
//                Follows the camera (snapped, so shadows stay crisp/shimmer-free).
//   * Hemi     : HemisphereLight sky/ground bounce.
//   * Ground   : big circle plane, grass green with procedural canvas noise.
//   * Clouds   : ~25 groups of flattened white spheres, drifting slowly.
//
// update(t, camera): t is elapsed seconds (as passed by main.js). Cloud drift
// is computed statelessly from t (no per-frame allocations, no dt debt), and
// the sun/shadow frustum recentres on the camera when one is supplied.
// ---------------------------------------------------------------------------

// Small deterministic PRNG so the scene looks the same every load.
function makeRand(seed = 1234567) {
  let s = seed >>> 0;
  return function rand() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Unit vector pointing from the scene toward the sun (shared by sky + light).
const SUN_DIR = new THREE.Vector3(0.55, 0.85, 0.38).normalize();

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDirection;
  void main() {
    // Sky dome is centred on the origin (and follows the camera in update),
    // so the direction from the dome centre is the view direction.
    vWorldDirection = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_Position.z = gl_Position.w; // pin to far plane, purely decorative shell
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vWorldDirection;
  uniform vec3 uSunDirection;
  void main() {
    vec3 dir = normalize(vWorldDirection);
    float h = dir.y;

    // Palette: warm hazy horizon -> soft mid blue -> richer zenith.
    vec3 horizonColor = vec3(0.965, 0.925, 0.845);
    vec3 midColor     = vec3(0.640, 0.785, 0.940);
    vec3 zenithColor  = vec3(0.180, 0.415, 0.800);

    vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
    sky = mix(sky, zenithColor, smoothstep(0.18, 0.75, h));
    // Below the horizon blend into the fog colour (dome meets the ground edge).
    sky = mix(vec3(0.780, 0.843, 0.918), sky, smoothstep(-0.08, 0.02, h));

    // Sun: bright disc + tight glow + broad warm halo.
    float sunDot = max(dot(dir, uSunDirection), 0.0);
    float disc = smoothstep(0.9993, 0.9997, sunDot);
    float glow = pow(sunDot, 350.0) * 0.55;
    float halo = pow(sunDot, 10.0) * 0.16;
    vec3 sunCol = vec3(1.0, 0.93, 0.80) * (disc * 2.2 + glow) +
                  vec3(1.0, 0.85, 0.62) * halo;

    gl_FragColor = vec4(sky + sunCol, 1.0);
  }
`;

// Subtle grass colour-noise texture, painted procedurally on a 2d canvas.
function makeGrassTexture(rand) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5d8a43';
  ctx.fillRect(0, 0, size, size);

  // Large soft patches.
  const patches = ['#64954a', '#55803d', '#6f9c50', '#527a3a', '#5f9147'];
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 90;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, patches[(rand() * patches.length) | 0]);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine speckle (tileable-ish because we also draw wrapped copies).
  const blades = ['#6fa354', '#4c7236', '#7fae5e', '#486e34'];
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = blades[(rand() * blades.length) | 0];
    ctx.globalAlpha = 0.25 + rand() * 0.4;
    ctx.lineWidth = 1;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + (rand() - 0.5) * 3, y + oy - 2 - rand() * 3);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(28, 28);
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildSky() {
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uSunDirection: { value: SUN_DIR.clone() },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 18), material);
  sky.name = 'skyDome';
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

function buildGround(rand) {
  const material = new THREE.MeshStandardMaterial({
    map: makeGrassTexture(rand),
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1200, 64), material);
  ground.name = 'grassGround';
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05; // a hair below the asphalt (road at y ~ 0)
  ground.receiveShadow = true;
  return ground;
}

function buildClouds(rand) {
  const group = new THREE.Group();
  group.name = 'clouds';

  // Shared geometry/materials: ~25 puffs but only a handful of draw resources.
  const puffGeo = new THREE.SphereGeometry(1, 14, 10);
  const puffMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.0,
    emissive: 0x8fa3bd,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xdfe8f2,
    roughness: 1.0,
    metalness: 0.0,
    emissive: 0x6d7f96,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });

  const clouds = [];
  const COUNT = 25;
  for (let i = 0; i < COUNT; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + ((rand() * 4) | 0); // 3..6 spheres per cloud
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(puffGeo, j === 0 ? puffMat : shadeMat);
      const s = 10 + rand() * 16;
      puff.scale.set(s, s * (0.32 + rand() * 0.12), s * (0.6 + rand() * 0.3));
      puff.position.set(
        (j - puffs / 2) * (8 + rand() * 8) + (rand() - 0.5) * 8,
        (rand() - 0.5) * 3,
        (rand() - 0.5) * 14,
      );
      puff.rotation.y = rand() * Math.PI;
      cloud.add(puff);
    }

    const baseX = -720 + rand() * 1440;
    const baseZ = -720 + rand() * 1440;
    const baseY = 95 + rand() * 70;
    const speed = 2.2 + rand() * 2.6; // m/s, gentle wind toward +X
    cloud.position.set(baseX, baseY, baseZ);
    group.add(cloud);
    clouds.push({ group: cloud, baseX, baseZ, speed });
  }

  return { group, clouds };
}

export function buildEnvironment(scene, renderer) {
  const rand = makeRand();

  // Renderer: main.js already enables PCFSoft shadows; enforce cooperatively
  // in case buildEnvironment is ever called standalone.
  if (renderer) {
    renderer.shadowMap.enabled = true;
    if (renderer.shadowMap.type == null) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  // Fog (SPEC values) + matching fallback background behind the dome.
  scene.fog = new THREE.Fog(0xc7d7ea, 120, 900);
  scene.background = new THREE.Color(0xc7d7ea);

  const envGroup = new THREE.Group();
  envGroup.name = 'environment';

  const sky = buildSky();
  envGroup.add(sky);

  const ground = buildGround(rand);
  envGroup.add(ground);

  // --- Sun -----------------------------------------------------------------
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // Fitted ortho ~180 (SPEC): +-180m box around the shadow target.
  sun.shadow.camera.left = -180;
  sun.shadow.camera.right = 180;
  sun.shadow.camera.top = 180;
  sun.shadow.camera.bottom = -180;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 700;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  sun.position.copy(SUN_DIR).multiplyScalar(300);
  envGroup.add(sun);
  envGroup.add(sun.target);

  // --- Hemisphere fill ------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6d9455, 0.85);
  hemi.name = 'hemisphere';
  envGroup.add(hemi);

  // --- Clouds ---------------------------------------------------------------
  const { group: cloudsGroup, clouds } = buildClouds(rand);
  envGroup.add(cloudsGroup);

  scene.add(envGroup);

  // --- update ---------------------------------------------------------------
  const SPAN = 1500; // cloud wrap span in X/Z
  const HALF = SPAN / 2;
  const wrapSpan = (v) => (((v + HALF) % SPAN) + SPAN) % SPAN - HALF;
  let lastSnapX = Infinity;
  let lastSnapZ = Infinity;

  function update(t, camera) {
    // Cheap: drift clouds statelessly from elapsed time, wrapping in the span.
    const time = typeof t === 'number' && isFinite(t) ? t : 0;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.group.position.x = wrapSpan(c.baseX + time * c.speed);
      // position.z stays at baseZ (pure +X wind, keeps the loop allocation-free)
    }

    if (camera) {
      // Keep sky dome centred on the viewer so it never gets crossed.
      sky.position.set(camera.position.x, 0, camera.position.z);

      // Recentre the shadow frustum on the camera, snapped to a 20 m grid:
      // shadows stay fitted (~180 m) wherever the car drives on the big loop
      // without visible swimming/shimmer between frames.
      const snapX = Math.round(camera.position.x / 20) * 20;
      const snapZ = Math.round(camera.position.z / 20) * 20;
      if (snapX !== lastSnapX || snapZ !== lastSnapZ) {
        lastSnapX = snapX;
        lastSnapZ = snapZ;
        sun.target.position.set(snapX, 0, snapZ);
        sun.position.set(
          snapX + SUN_DIR.x * 300,
          SUN_DIR.y * 300,
          snapZ + SUN_DIR.z * 300,
        );
        sun.target.updateMatrixWorld();
      }
    }
  }

  return { sun, hemi, update, sky, ground, clouds: cloudsGroup };
}
