// Crestline 3D — Hero Trail Bike, Articulated Rider & 3 Rivals (matched to Asset Sheets!)
import * as THREE from '../vendor/three.module.min.js';

export const RIDER_CONFIGS = [
  { name: 'You', isPlayer: true, jersey: 0xef5350, frame: 0xd94848, helmet: 0xf4f7fa, climbSkill: 1.0, speedBias: 1.0 },
  { name: 'Teal', isPlayer: false, jersey: 0x26a69a, frame: 0x1b7c73, helmet: 0x26a69a, climbSkill: 1.04, speedBias: 1.02 },
  { name: 'Amber', isPlayer: false, jersey: 0xf5b82e, frame: 0xc9931a, helmet: 0xf5b82e, climbSkill: 0.97, speedBias: 1.05 },
  { name: 'Navy', isPlayer: false, jersey: 0x33507d, frame: 0x243b5e, helmet: 0x2b456e, climbSkill: 1.02, speedBias: 0.98 }
];

function tubeBetween(p1, p2, radius, mat) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function buildWheel(wheelRadius, tireMat, rimMat, rotorMat, glowMat) {
  const wheelGroup = new THREE.Group();
  const spinGroup = new THREE.Group();

  // Chunky tubeless MTB knobby tire
  const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.068, 10, 22), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  spinGroup.add(tire);

  // Inner alloy rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.06, 0.022, 6, 18), rimMat);
  rim.rotation.y = Math.PI / 2;
  spinGroup.add(rim);

  // Disc brake rotor (left side + brushed steel sheen!)
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 12), rotorMat);
  rotor.rotation.z = Math.PI / 2;
  rotor.position.x = -0.04;
  spinGroup.add(rotor);

  // Crisp spokes
  const spokeGeo = new THREE.CylinderGeometry(0.008, 0.008, wheelRadius * 1.82, 4);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.rotation.x = (i * Math.PI) / 4;
    spinGroup.add(sp);
  }

  wheelGroup.add(spinGroup);

  // Golden Flow Boost halo ring (hidden unless flowTimer > 0)
  const halo = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius + 0.06, 0.032, 8, 22), glowMat);
  halo.rotation.y = Math.PI / 2;
  halo.visible = false;
  wheelGroup.add(halo);

  return { wheelGroup, spinGroup, halo };
}

/**
 * Builds a sleek 3D coral-carbon full-suspension trail bike + articulated rider facing `-Z`!
 */
export function createCyclistMesh(cfg) {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group(); // pitches & leans independently for uphill/tuck/air!
  root.add(bodyTilt);

  const frameMat = new THREE.MeshStandardMaterial({ color: cfg.frame, roughness: 0.34, metalness: 0.42 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.42, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171a1e, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.32, metalness: 0.78 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0xdce4ec, roughness: 0.22, metalness: 0.9 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });

  const jerseyMat = new THREE.MeshStandardMaterial({ color: cfg.jersey, roughness: 0.74, metalness: 0.05 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1f252c, roughness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x262d35, roughness: 0.7 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: cfg.helmet, roughness: 0.28, metalness: 0.16 });
  const goggleMat = new THREE.MeshStandardMaterial({ color: 0xe69c24, roughness: 0.12, metalness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b697, roughness: 0.68 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.85 });

  // Bike geometry anchors (forward is -Z, up is +Y, wheel radius 0.38)
  const r = 0.38;
  const rearHub = new THREE.Vector3(0, r, 0.58);
  const frontHub = new THREE.Vector3(0, r, -0.60);
  const bb = new THREE.Vector3(0, 0.35, 0.04); // bottom bracket
  const seatTop = new THREE.Vector3(0, 0.88, 0.22);
  const headTop = new THREE.Vector3(0, 0.92, -0.38);

  // Wheels
  const rearW = buildWheel(r, tireMat, rimMat, rotorMat, glowMat);
  rearW.wheelGroup.position.copy(rearHub);
  bodyTilt.add(rearW.wheelGroup);

  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0.92, -0.38);
  const frontW = buildWheel(r, tireMat, rimMat, rotorMat, glowMat);
  frontW.wheelGroup.position.set(0, r - 0.92, -0.22);
  frontPivot.add(frontW.wheelGroup);

  // Front suspension fork & wide trail handlebars
  frontPivot.add(tubeBetween(new THREE.Vector3(-0.075, -0.04, -0.04), new THREE.Vector3(-0.075, r - 0.92, -0.22), 0.024, carbonMat));
  frontPivot.add(tubeBetween(new THREE.Vector3(0.075, -0.04, -0.04), new THREE.Vector3(0.075, r - 0.92, -0.22), 0.024, carbonMat));
  frontPivot.add(tubeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.14, -0.05), 0.028, carbonMat));
  frontPivot.add(tubeBetween(new THREE.Vector3(-0.42, 0.16, -0.05), new THREE.Vector3(0.42, 0.16, -0.05), 0.02, carbonMat));
  bodyTilt.add(frontPivot);

  // Full-suspension frame tubes
  bodyTilt.add(tubeBetween(bb, seatTop, 0.032, frameMat));
  bodyTilt.add(tubeBetween(bb, headTop, 0.038, frameMat));
  bodyTilt.add(tubeBetween(seatTop.clone().add(new THREE.Vector3(0, -0.04, 0)), headTop, 0.032, frameMat));
  bodyTilt.add(tubeBetween(bb, rearHub.clone().add(new THREE.Vector3(-0.07, 0, 0)), 0.02, frameMat));
  bodyTilt.add(tubeBetween(bb, rearHub.clone().add(new THREE.Vector3(0.07, 0, 0)), 0.02, frameMat));
  bodyTilt.add(tubeBetween(seatTop.clone().add(new THREE.Vector3(0, -0.1, 0)), rearHub.clone().add(new THREE.Vector3(-0.07, 0, 0)), 0.018, carbonMat));
  bodyTilt.add(tubeBetween(seatTop.clone().add(new THREE.Vector3(0, -0.1, 0)), rearHub.clone().add(new THREE.Vector3(0.07, 0, 0)), 0.018, carbonMat));

  // Rear shock canister
  bodyTilt.add(tubeBetween(new THREE.Vector3(0, 0.54, 0.12), new THREE.Vector3(0, 0.72, -0.12), 0.026, carbonMat));

  // Dropper seatpost & saddle
  const saddleTop = new THREE.Vector3(0, 1.06, 0.25);
  bodyTilt.add(tubeBetween(seatTop, saddleTop, 0.02, carbonMat));
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.28), carbonMat);
  saddle.position.copy(saddleTop);
  bodyTilt.add(saddle);

  // Emissive Red LED Tail-Light beneath saddle (visible in Rainy Forest reflections!)
  const ledSeat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.035), ledMat);
  ledSeat.position.set(0, 0.96, 0.29);
  bodyTilt.add(ledSeat);

  // Low-range red point light that glows onto wet mud puddles behind the bike
  const tailLight = new THREE.PointLight(0xff2b2b, 0.3, 6.5);
  tailLight.position.set(0, 0.85, 0.55);
  bodyTilt.add(tailLight);

  // Ground contact shadow plane right beneath wheels
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 16),
    new THREE.MeshBasicMaterial({ color: 0x0b1118, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.scale.set(0.75, 1.35, 1);
  root.add(shadow);

  // ARTICULATED RIDER
  const rider = new THREE.Group();
  rider.position.set(0, 1.08, 0.24);
  bodyTilt.add(rider);

  // Pelvis / Shorts
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.24), shortsMat);
  hips.castShadow = true;
  rider.add(hips);

  // Upper body pivot (tilts forward for aero tuck or stands up on steep climbs!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.08, 0);
  rider.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.24), jerseyMat);
  torso.position.set(0, 0.26, -0.02);
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Charcoal hydration pack + red LED dot facing directly at rear chase cam!
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.14), packMat);
  pack.position.set(0, 0.28, 0.16);
  pack.castShadow = true;
  torsoPivot.add(pack);

  const ledPack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.025), ledMat);
  ledPack.position.set(0, 0.14, 0.24);
  torsoPivot.add(ledPack);

  // Head + White Trail Helmet + Visor + Amber Goggles
  const head = new THREE.Group();
  head.position.set(0, 0.64, -0.06);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skinMat);
  skull.castShadow = true;
  head.add(skull);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
  helmet.position.y = 0.02;
  helmet.castShadow = true;
  head.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.12), carbonMat);
  visor.position.set(0, 0.06, -0.17);
  visor.rotation.x = 0.18;
  head.add(visor);

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.05), goggleMat);
  goggles.position.set(0, 0.02, -0.13);
  head.add(goggles);
  torsoPivot.add(head);

  // Left & Right Arms reaching forward to handlebars
  const armL = new THREE.Group();
  armL.position.set(-0.23, 0.46, -0.02);
  armL.add(tubeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.14, -0.28, -0.52), 0.052, jerseyMat));
  torsoPivot.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.23, 0.46, -0.02);
  armR.add(tubeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.14, -0.28, -0.52), 0.052, jerseyMat));
  torsoPivot.add(armR);

  // Animated Left & Right Legs
  const makeLeg = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, -0.02, 0);
    const thigh = tubeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.34, -0.12), 0.068, shortsMat);
    leg.add(thigh);
    const calf = tubeBetween(new THREE.Vector3(0, -0.34, -0.12), new THREE.Vector3(0, -0.68, 0.02), 0.054, skinMat);
    leg.add(calf);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.71, -0.04);
    leg.add(shoe);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  rider.add(legL);
  rider.add(legR);

  return {
    root,
    bodyTilt,
    frontPivot,
    rearW,
    frontW,
    rider,
    torsoPivot,
    armL,
    armR,
    legL,
    legR,
    tailLight,
    shadow,
    setFlowGlow(on) {
      rearW.halo.visible = on;
      frontW.halo.visible = on;
    }
  };
}

/**
 * Translucent glowing hot-pink/red GHOST RIDER racing along the mountain line ahead!
 * Matches the reference screenshots' signature ghost silhouette (`+1.26 s` / `-7.53 s`).
 */
export function createGhostMesh() {
  const g = createCyclistMesh({
    name: 'Ghost',
    isPlayer: false,
    jersey: 0xff2e63,
    frame: 0xff2e63,
    helmet: 0xff4f7e
  });
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0xff2e63,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  g.root.traverse((obj) => {
    if (obj.isMesh && obj !== g.shadow) {
      obj.material = ghostMat;
      obj.castShadow = false;
    }
  });
  g.shadow.visible = false;
  g.tailLight.intensity = 0;
  return g;
}
