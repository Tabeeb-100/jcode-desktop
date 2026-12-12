import * as THREE from 'three';
import { buildCar } from './car.js';

// Varied traffic paints (metallic cars read well in MeshStandardMaterial).
const COLORS = [
  0xc0392b, 0x2980b9, 0xf39c12, 0x27ae60, 0x8e44ad,
  0xecf0f1, 0x2c3e50, 0xe67e22, 0x16a085, 0xd35400,
  0x7f8c8d, 0xc2185b, 0x3949ab, 0x6d4c41, 0x00838f,
  0x9e9d24, 0x5e35b1, 0xef6c00, 0x2e7d32, 0x880e4f,
];

const MIN_SPEED = 8;          // m/s, per SPEC
const MAX_SPEED = 22;         // m/s, per SPEC
const AVOID_DIST = 12;        // m ahead, per SPEC
const RESPAWN_BEHIND = 280;   // m behind player -> respawn ahead
const ACCEL = 5;              // m/s^2 easing back up to cruise speed
const BRAKE = 14;             // m/s^2 easing down to the car ahead
const WHEEL_RADIUS = 0.34;    // m, for wheel spin

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function wrap01(u) {
  return ((u % 1) + 1) % 1;
}

export function createTraffic(track, count = 14) {
  if (!track) throw new Error('createTraffic: track is required');
  const total = Math.max(0, Math.floor(count) || 0);
  const length = track.length || (track.curve ? track.curve.getLength() : 1000);
  const halfWidth = track.width || 9;
  const laneLimit = Math.max(0, Math.min(5, halfWidth - 2.5));

  const group = new THREE.Group();
  group.name = 'traffic';

  const _center = new THREE.Vector3();
  const _tangent = new THREE.Vector3();
  const _normal = new THREE.Vector3();

  // Track helpers (SPEC API, with a curve fallback for robustness).
  function sampleAt(u, center, tangent, normal) {
    if (typeof track.centerAt === 'function') center.copy(track.centerAt(u));
    else if (track.curve) track.curve.getPointAt(wrap01(u), center);

    if (typeof track.tangentAt === 'function') tangent.copy(track.tangentAt(u));
    else if (track.curve) track.curve.getTangentAt(wrap01(u), tangent);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();

    if (typeof track.normalAt === 'function') normal.copy(track.normalAt(u));
    else normal.set(-tangent.z, 0, tangent.x);
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) normal.set(-tangent.z, 0, tangent.x);
    normal.normalize();
  }

  // Forward distance in metres from uFrom to uTo along the loop.
  function forwardDist(uFrom, uTo) {
    return wrap01(uTo - uFrom) * length;
  }

  function placeCar(car) {
    sampleAt(car.u, _center, _tangent, _normal);
    car.mesh.position.set(
      _center.x + _normal.x * car.lane,
      _center.y,
      _center.z + _normal.z * car.lane,
    );
    car.mesh.rotation.order = 'YXZ';
    car.mesh.rotation.set(0, Math.atan2(_tangent.x, _tangent.z), 0);
  }

  function spinWheels(car, dt) {
    const wheels = car.mesh.userData && car.mesh.userData.wheels;
    if (!wheels) return;
    const delta = (car.speed * dt) / WHEEL_RADIUS;
    for (let i = 0; i < wheels.length; i++) {
      if (wheels[i]) wheels[i].rotation.x += delta;
    }
  }

  function spotFree(u, ignore) {
    for (let i = 0; i < cars.length; i++) {
      const other = cars[i];
      if (other === ignore) continue;
      const d = forwardDist(u, other.u);
      if (d < 9 || length - d < 9) return false;
    }
    return true;
  }

  function respawnAhead(car, playerU) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const ahead = rand(90, 260);
      const u = wrap01(playerU + ahead / length);
      if (spotFree(u, car)) {
        car.u = u;
        break;
      }
      if (attempt === 7) car.u = u; // last resort: take it anyway
    }
    car.lane = rand(-laneLimit, laneLimit);
    car.cruiseSpeed = rand(MIN_SPEED, MAX_SPEED);
    car.speed = car.cruiseSpeed;
  }

  const cars = [];
  for (let i = 0; i < total; i++) {
    const color = COLORS[i % COLORS.length];
    const mesh = buildCar(color);
    const cruiseSpeed = rand(MIN_SPEED, MAX_SPEED);
    // Spread evenly around the loop, with jitter so they do not march in convoy.
    const jitter = total > 0 ? rand(-0.4, 0.4) / total : 0;
    const car = {
      mesh,
      u: wrap01(i / Math.max(1, total) + jitter),
      speed: cruiseSpeed,
      cruiseSpeed,
      lane: rand(-laneLimit, laneLimit),
      color,
    };
    placeCar(car);
    group.add(mesh);
    cars.push(car);
  }

  function update(dt, playerPos, playerU) {
    if (!(dt > 0)) return;
    const step = Math.min(dt, 0.1);

    let pU = (typeof playerU === 'number' && Number.isFinite(playerU)) ? wrap01(playerU) : null;
    if (pU === null && playerPos && typeof track.nearestU === 'function') {
      pU = wrap01(track.nearestU(playerPos));
    }

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];

      // Respawn well behind the player to a spot ahead of them.
      if (pU !== null) {
        const behind = forwardDist(car.u, pU); // >0 small when just behind
        if (behind > RESPAWN_BEHIND && behind < length * 0.5) {
          respawnAhead(car, pU);
        }
      }

      // Simple avoidance: match speed of the nearest car ahead in a nearby lane.
      let targetSpeed = car.cruiseSpeed;
      let nearestAhead = Infinity;
      let leader = null;
      for (let j = 0; j < cars.length; j++) {
        if (j === i) continue;
        const other = cars[j];
        if (Math.abs(other.lane - car.lane) > 3) continue; // parallel lane, no conflict
        const d = forwardDist(car.u, other.u);
        if (d > 0.01 && d < nearestAhead) {
          nearestAhead = d;
          leader = other;
        }
      }
      if (leader && nearestAhead < AVOID_DIST) {
        // Ease onto the leader's speed, dropping a little if very close.
        targetSpeed = nearestAhead < 6 ? Math.max(0, leader.speed - 2) : leader.speed;
      }

      // Ease speed toward target (gentle accel, firmer braking).
      if (car.speed < targetSpeed) {
        car.speed = Math.min(targetSpeed, car.speed + ACCEL * step);
      } else if (car.speed > targetSpeed) {
        car.speed = Math.max(targetSpeed, car.speed - BRAKE * step);
      }

      car.u = wrap01(car.u + (car.speed * step) / length);
      placeCar(car);
      spinWheels(car, step);
    }
  }

  return { group, cars, update };
}
