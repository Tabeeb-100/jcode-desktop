// Car model — procedural detailed car (Worker 2).
// Forward = +Z, origin at road-contact center (y=0 touches ground).
// Yaw convention (per SPEC): yaw = atan2(tangent.x, tangent.z).
// Length 4.4m (Z), width 1.9m (X), body roughly y 0.35..0.9 plus cabin above.
//
// Exports:
//   buildCar(color) -> THREE.Group with group.userData.wheels = [FL, FR, RL, RR]
//                      (front pair have userData.steer === true; each wheel's
//                      rotation.order is 'YXZ' so main/traffic can safely do
//                      wheel.rotation.y = steerAngle and wheel.rotation.x += spin)
//   WHEEL_POSITIONS = [{x, z}, ...] in FL, FR, RL, RR order

import * as THREE from 'three';

const WHEEL_RADIUS = 0.33;
const WHEEL_WIDTH = 0.24;
const FRONT_Z = 1.45;
const REAR_Z = -1.45;
const SIDE_X = 0.82;

export const WHEEL_POSITIONS = [
  { x: -SIDE_X, z: FRONT_Z }, // FL
  { x: SIDE_X, z: FRONT_Z }, // FR
  { x: -SIDE_X, z: REAR_Z }, // RL
  { x: SIDE_X, z: REAR_Z }, // RR
];

const WHEEL_NAMES = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];

function box(w, h, d, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Cylinder whose axis runs along Z (for headlights / exhausts).
function cylinderZ(radius, length, material, x, y, z, segments = 20) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, segments),
    material,
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildWheel(materials, x, z, steer, name) {
  const { tire, rim, rimDark, brake } = materials;
  const wheel = new THREE.Group();
  wheel.name = name;
  wheel.position.set(x, WHEEL_RADIUS, z);
  // YXZ: steer (yaw Y) is applied in the car frame, spin (X) in the steered frame.
  wheel.rotation.order = 'YXZ';
  wheel.userData.steer = steer;
  wheel.userData.name = name;

  // Tire: cylinder axis Y rotated Z 90deg => axle along local X (spin axis).
  const tireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 28),
    tire,
  );
  tireMesh.rotation.z = Math.PI / 2;
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheel.add(tireMesh);

  // Slightly rounded tire shoulders (torus in the YZ plane, axle = X).
  const shoulderGeo = new THREE.TorusGeometry(
    WHEEL_RADIUS - 0.055, 0.055, 10, 28,
  );
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(shoulderGeo, tire);
    shoulder.rotation.y = Math.PI / 2;
    shoulder.position.x = side * (WHEEL_WIDTH / 2 - 0.03);
    shoulder.castShadow = true;
    wheel.add(shoulder);
  }

  // Brake disc behind the rim face.
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, WHEEL_WIDTH * 0.55, 24),
    brake,
  );
  disc.rotation.z = Math.PI / 2;
  wheel.add(disc);

  const outward = x >= 0 ? 1 : -1;

  // Rim barrel + face disc (proud of the tire sidewall on the outer side).
  const rimBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, WHEEL_WIDTH + 0.015, 24),
    rim,
  );
  rimBarrel.rotation.z = Math.PI / 2;
  rimBarrel.castShadow = true;
  wheel.add(rimBarrel);

  // Five spokes on the outer face, rotating around local X.
  const spokeLen = 0.34;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, spokeLen, 0.055),
      rimDark,
    );
    spoke.position.x = outward * (WHEEL_WIDTH / 2 + 0.012);
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    spoke.castShadow = true;
    wheel.add(spoke);
  }

  // Hub cap on the outer face.
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.04, 16),
    rimDark,
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = outward * (WHEEL_WIDTH / 2 + 0.015);
  wheel.add(hub);

  return wheel;
}

export function buildCar(color = 0xd97757) {
  const bodyColor = color !== undefined && color !== null ? color : 0xd97757;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, metalness: 0.8, roughness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0e1620, metalness: 0.9, roughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x15171a, metalness: 0.4, roughness: 0.65,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x22252a, metalness: 0.6, roughness: 0.5,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xb9c0c7, metalness: 0.9, roughness: 0.25,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2ab, metalness: 0.9, roughness: 0.3,
  });
  const rimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3a3f45, metalness: 0.85, roughness: 0.4,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x7d848c, metalness: 0.85, roughness: 0.45,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x121214, metalness: 0.0, roughness: 0.95,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0x444022, emissive: 0xfff0b3, emissiveIntensity: 3.0,
    metalness: 0.2, roughness: 0.3,
  });
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0x442b08, emissive: 0xff9a1f, emissiveIntensity: 1.6,
    metalness: 0.2, roughness: 0.4,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x33060a, emissive: 0xff1626, emissiveIntensity: 2.4,
    metalness: 0.2, roughness: 0.3,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x8f969e, metalness: 0.95, roughness: 0.28,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xe8e8e2, metalness: 0.1, roughness: 0.6,
  });

  const car = new THREE.Group();
  car.name = 'car';

  // ---- Main body: layered boxes + angled panels for a bevelled look ----
  // Lower tub (y 0.36..0.74)
  car.add(box(1.86, 0.38, 4.4, bodyMat, 0, 0.55, 0));
  // Upper shoulder / beltline (y 0.71..0.93), narrower than tub
  car.add(box(1.7, 0.22, 3.7, bodyMat, 0, 0.82, -0.15));
  // Chamfer strips along the upper body edges (rotated 45deg thin boxes)
  for (const side of [-1, 1]) {
    car.add(box(0.1, 0.1, 3.65, bodyMat, side * 0.83, 0.9, -0.15, 0, 0, side * Math.PI / 4));
    // Lower side chamfer
    car.add(box(0.09, 0.09, 4.25, bodyMat, side * 0.9, 0.4, 0, 0, 0, side * Math.PI / 4));
  }
  // Sloping hood (front +Z end lower)
  car.add(box(1.62, 0.13, 1.45, bodyMat, 0, 0.9, 1.38, 0.11));
  // Centre stripe on hood (subtle dark)
  car.add(box(0.3, 0.04, 1.4, trimMat, 0, 0.965, 1.38, 0.11));
  // Sloping rear deck (rear end lower)
  car.add(box(1.62, 0.13, 1.15, bodyMat, 0, 0.91, -1.55, -0.1));
  // Front nose panel
  car.add(box(1.76, 0.34, 0.28, bodyMat, 0, 0.62, 2.06));
  // Front bumper + splitter (extends to z = +2.2, the 4.4m length limit)
  car.add(box(1.9, 0.2, 0.3, trimMat, 0, 0.38, 2.05));
  car.add(box(1.94, 0.06, 0.52, darkMat, 0, 0.24, 1.94));
  // Splitter end winglets
  for (const side of [-1, 1]) {
    car.add(box(0.06, 0.14, 0.42, darkMat, side * 0.94, 0.32, 1.98));
  }
  // Rear bumper + diffuser with vertical fins
  car.add(box(1.88, 0.26, 0.28, trimMat, 0, 0.44, -2.06));
  car.add(box(1.6, 0.2, 0.34, darkMat, 0, 0.28, -2.04, 0.22));
  for (let i = -2; i <= 2; i++) {
    car.add(box(0.05, 0.22, 0.36, trimMat, i * 0.3, 0.3, -2.06, 0.22));
  }
  // Side skirts between the wheels
  for (const side of [-1, 1]) {
    car.add(box(0.14, 0.18, 1.95, darkMat, side * 0.9, 0.34, 0));
    // Door handle (thin dark strip)
    car.add(box(0.04, 0.05, 0.34, trimMat, side * 0.865, 0.82, 0.35));
    // Rear side intake behind the door
    car.add(box(0.05, 0.2, 0.55, trimMat, side * 0.86, 0.68, -1.05));
    // Fender over each wheel
    car.add(box(0.26, 0.16, 0.98, bodyMat, side * 0.83, 0.74, FRONT_Z));
    car.add(box(0.26, 0.16, 0.98, bodyMat, side * 0.83, 0.74, REAR_Z));
  }

  // ---- Cabin / greenhouse (dark glass) ----
  const cabin = new THREE.Group();
  cabin.add(box(1.52, 0.46, 1.95, glassMat, 0, 1.1, -0.25));
  // Sloped windshield (front +Z edge dropped) and rear window
  cabin.add(box(1.48, 0.06, 0.8, glassMat, 0, 1.17, 0.62, 0.52));
  cabin.add(box(1.48, 0.06, 0.7, glassMat, 0, 1.17, -1.12, -0.5));
  // Roof panel in body colour with centre stripe
  cabin.add(box(1.42, 0.09, 1.1, bodyMat, 0, 1.35, -0.35));
  cabin.add(box(0.3, 0.04, 1.08, trimMat, 0, 1.405, -0.35));
  // Rear pillars in body colour
  for (const side of [-1, 1]) {
    cabin.add(box(0.1, 0.42, 0.16, bodyMat, side * 0.72, 1.08, -1.18, -0.35));
    // B-pillar trim
    cabin.add(box(0.04, 0.4, 0.12, trimMat, side * 0.77, 1.1, -0.4));
  }
  // Shark-fin antenna (flattened cone on the roof rear)
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 4), bodyMat);
  fin.scale.x = 0.35;
  fin.position.set(0, 1.5, -0.82);
  fin.rotation.y = Math.PI / 4;
  fin.castShadow = true;
  cabin.add(fin);
  car.add(cabin);

  // ---- Front details: grille + slats + headlights ----
  car.add(box(1.15, 0.2, 0.07, trimMat, 0, 0.55, 2.19));
  for (let i = 0; i < 3; i++) {
    car.add(box(1.05, 0.03, 0.03, silverMat, 0, 0.5 + i * 0.055, 2.23));
  }
  for (const side of [-1, 1]) {
    // Headlight: emissive disc facing +Z
    car.add(cylinderZ(0.115, 0.06, headlightMat, side * 0.58, 0.74, 2.18));
    // Projector inner ring
    car.add(cylinderZ(0.055, 0.08, silverMat, side * 0.58, 0.74, 2.19));
    // Indicator at the outer corner
    car.add(box(0.22, 0.09, 0.06, indicatorMat, side * 0.82, 0.74, 2.18));
    // Lower air intake under each headlight
    car.add(box(0.42, 0.12, 0.06, trimMat, side * 0.62, 0.4, 2.21));
  }
  // Front plate
  car.add(box(0.52, 0.13, 0.03, plateMat, 0, 0.42, 2.21));

  // ---- Rear details: taillight bar, plate, exhausts ----
  car.add(box(1.55, 0.13, 0.07, taillightMat, 0, 0.78, -2.19));
  // Taillight segment gaps (thin trim strips over the bar)
  for (const gx of [-0.4, 0, 0.4]) {
    car.add(box(0.06, 0.14, 0.02, trimMat, gx, 0.78, -2.23));
  }
  car.add(box(0.52, 0.13, 0.03, plateMat, 0, 0.58, -2.21));
  for (const side of [-1, 1]) {
    // Exhaust pipe (axis Z) + dark inner opening at the rear face
    car.add(cylinderZ(0.062, 0.3, exhaustMat, side * 0.46, 0.42, -2.16));
    car.add(cylinderZ(0.042, 0.02, trimMat, side * 0.46, 0.42, -2.32));
    // Rear reflector at bumper corners
    car.add(box(0.2, 0.07, 0.05, taillightMat, side * 0.8, 0.46, -2.2));
  }

  // ---- Rear wing ----
  for (const side of [-1, 1]) {
    car.add(box(0.09, 0.38, 0.14, darkMat, side * 0.56, 1.02, -1.98));
    car.add(box(0.05, 0.24, 0.46, bodyMat, side * 0.96, 1.22, -2.05));
  }
  const wing = box(1.95, 0.07, 0.44, darkMat, 0, 1.24, -2.04, -0.16);
  car.add(wing);
  // Wing top strip in body colour
  car.add(box(1.95, 0.03, 0.12, bodyMat, 0, 1.285, -2.12, -0.16));

  // ---- Side mirrors ----
  for (const side of [-1, 1]) {
    const stalk = cylinderZ(0.025, 0.18, trimMat, side * 0.88, 1.08, 0.55);
    stalk.rotation.set(0, 0, Math.PI / 2); // axis along X
    car.add(stalk);
    car.add(box(0.1, 0.16, 0.24, bodyMat, side * 0.99, 1.1, 0.55));
    // Mirror glass facing rearward (-Z)
    car.add(box(0.08, 0.12, 0.03, glassMat, side * 0.99, 1.1, 0.42));
  }

  // ---- Wheels ----
  const wheelMats = { tire: tireMat, rim: rimMat, rimDark: rimDarkMat, brake: brakeMat };
  const wheels = WHEEL_POSITIONS.map((p, i) =>
    buildWheel(wheelMats, p.x, p.z, i < 2, WHEEL_NAMES[i]),
  );
  for (const wheel of wheels) car.add(wheel);

  // Named refs for spin/steer handling (main.js / traffic.js).
  car.userData.wheels = wheels;
  car.userData.wheelFL = wheels[0];
  car.userData.wheelFR = wheels[1];
  car.userData.wheelRL = wheels[2];
  car.userData.wheelRR = wheels[3];
  car.userData.steerWheels = [wheels[0], wheels[1]];
  car.userData.bodyMaterial = bodyMat;
  car.userData.dimensions = { length: 4.4, width: 1.9, wheelRadius: WHEEL_RADIUS };

  return car;
}

export default buildCar;
