// Crestline 3D — First-Person GoPro Helmet-Cam Downhill MTB Cockpit
// Matches reference screenshots: wide riser bars, hot-pink grips & cables, blue fork caps, gloved hands & sleeves!
import * as THREE from '../vendor/three.module.min.js';

function tubeCurve(points, radius, mat, tubularSegs = 24, radialSegs = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function createHelmetCockpit() {
  const root = new THREE.Group();
  // Positioned cleanly at the bottom edge of the wide-angle GoPro helmet camera view!
  const rig = new THREE.Group();
  rig.position.set(0, -0.44, -0.66);
  root.add(rig);

  // Materials matching the reference screenshots exactly
  const barMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.42, metalness: 0.65 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.35, metalness: 0.72 });
  const forkBlackMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.28, metalness: 0.78 });
  const blueCapMat = new THREE.MeshStandardMaterial({ color: 0x1b74d8, roughness: 0.22, metalness: 0.85 });
  const pinkGripMat = new THREE.MeshStandardMaterial({ color: 0xf43f78, roughness: 0.82, metalness: 0.05 });
  const pinkCableMat = new THREE.MeshStandardMaterial({ color: 0xff4b86, roughness: 0.45, metalness: 0.12 });
  const blackCableMat = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.52, metalness: 0.2 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.92, metalness: 0.04 });
  const knuckleMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.8, metalness: 0.08 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.88, metalness: 0.05 });
  const frameHintMat = new THREE.MeshStandardMaterial({ color: 0xd94848, roughness: 0.38, metalness: 0.4 });

  // 1. Wide Curved Downhill Riser Handlebars
  const bars = tubeCurve([
    [-0.56, 0.045, 0.085],
    [-0.36, 0.038, 0.025],
    [-0.14, 0.012, -0.01],
    [0.0, 0.0, -0.015],
    [0.14, 0.012, -0.01],
    [0.36, 0.038, 0.025],
    [0.56, 0.045, 0.085]
  ], 0.021, barMat, 30, 12);
  rig.add(bars);

  // 2. Central CNC Direct-Mount Stem + Top Cap
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.11), stemMat);
  stem.position.set(0, -0.012, -0.01);
  rig.add(stem);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 16), forkBlackMat);
  topCap.position.set(0, 0.028, 0.018);
  rig.add(topCap);

  // Subtle top tube peeking straight down-center
  const topTube = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.08, 0.32), frameHintMat);
  topTube.position.set(0, -0.18, 0.11);
  topTube.rotation.x = 0.25;
  rig.add(topTube);

  // 3. Dual-Crown Downhill Fork Stanchions + Anodized Blue Compression Knobs!
  [-0.095, 0.095].forEach((fx) => {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.28, 18), forkBlackMat);
    stanchion.position.set(fx, -0.14, -0.025);
    stanchion.rotation.x = -0.22;
    rig.add(stanchion);

    const crownPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.085), stemMat);
    crownPlate.position.set(fx * 0.55, -0.04, -0.02);
    rig.add(crownPlate);

    // Signature blue anodized fork dials from reference screenshots!
    const knobBase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.022, 14), blueCapMat);
    knobBase.position.set(fx, -0.01, -0.048);
    knobBase.rotation.x = -0.22;
    rig.add(knobBase);

    const knobTop = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.018, 10), stemMat);
    knobTop.position.set(fx, 0.008, -0.052);
    knobTop.rotation.x = -0.22;
    rig.add(knobTop);
  });

  // 4. Hot-Pink Grips, Brake Reservoirs & Levers
  [-1, 1].forEach((side) => {
    const grip = tubeCurve([
      [side * 0.36, 0.038, 0.025],
      [side * 0.46, 0.042, 0.054],
      [side * 0.56, 0.046, 0.088]
    ], 0.0285, pinkGripMat, 12, 12);
    rig.add(grip);

    // Brake master cylinder pod
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.034, 0.052), barMat);
    pod.position.set(side * 0.25, 0.032, -0.016);
    pod.rotation.y = -side * 0.22;
    rig.add(pod);

    // Brake lever blade
    const lever = tubeCurve([
      [side * 0.27, 0.015, -0.035],
      [side * 0.34, 0.008, -0.052],
      [side * 0.41, 0.002, -0.036]
    ], 0.007, barMat, 8, 6);
    rig.add(lever);
  });

  // 5. Looping Hot-Pink & Black Hydraulic Brake Cables (signature visual pop!)
  rig.add(tubeCurve([
    [-0.24, 0.032, -0.035],
    [-0.12, -0.025, -0.085],
    [0.02, -0.055, -0.075],
    [0.14, -0.018, -0.082],
    [0.24, 0.032, -0.035]
  ], 0.0065, pinkCableMat, 22, 8));

  rig.add(tubeCurve([
    [-0.22, 0.025, -0.028],
    [-0.10, -0.078, -0.068],
    [0.04, -0.085, -0.055],
    [0.19, -0.035, -0.078],
    [0.26, 0.026, -0.026]
  ], 0.0052, blackCableMat, 20, 8));

  rig.add(tubeCurve([
    [-0.26, 0.042, -0.018],
    [-0.16, 0.065, -0.042],
    [-0.02, -0.012, -0.095],
    [0.12, -0.05, -0.10]
  ], 0.0045, blackCableMat, 18, 6));

  // 6. Mud-Dusted Gloved Hands & Textured Jacket Sleeves
  [-1, 1].forEach((side) => {
    const hand = new THREE.Group();
    hand.position.set(side * 0.445, 0.042, 0.065);
    hand.rotation.y = -side * 0.34;
    hand.rotation.x = 0.14;

    // Palm & wrapped knuckles
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.072, 0.11), gloveMat);
    hand.add(palm);

    for (let f = 0; f < 4; f++) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), knuckleMat);
      knuckle.position.set(side * (-0.036 + f * 0.024), 0.028, -0.045);
      hand.add(knuckle);
    }

    // Pink thumb inner peek + wrist cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.066, 0.09, 10), gloveMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.rotation.z = side * 0.25;
    cuff.position.set(side * 0.032, -0.012, 0.09);
    hand.add(cuff);

    // Forearm jacket sleeve extending off bottom-outer screen corner (just like GoPro POV!)
    const sleeve = tubeCurve([
      [side * 0.48, 0.02, 0.16],
      [side * 0.64, -0.05, 0.34],
      [side * 0.86, -0.16, 0.56]
    ], 0.074, sleeveMat, 12, 10);
    rig.add(sleeve);

    rig.add(hand);
  });

  return {
    root,
    rig,
    /** Animates steering twist, uphill/downhill pump bob, brake dive & landing fork compression */
    update(dt, time, state) {
      const { steer, speed, slope, grounded, suspDip, pedal, brake } = state;
      const spNorm = Math.min(1, speed / 32);
      const bobY = grounded && speed > 2
        ? Math.sin(time * (8.5 + speed * 0.42)) * (pedal ? 0.018 : 0.008) * (0.4 + spNorm * 0.6)
        : 0;
      const jitterX = grounded ? Math.sin(time * 41) * 0.006 * spNorm : 0;
      const diveZ = brake ? 0.055 : pedal ? -0.018 : 0;

      rig.rotation.y = THREE.MathUtils.lerp(rig.rotation.y, -steer * 0.24, Math.min(1, dt * 12));
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, -steer * 0.11, Math.min(1, dt * 10));
      rig.rotation.x = THREE.MathUtils.lerp(rig.rotation.x, (brake ? -0.06 : slope * 0.08) + suspDip * 0.22, Math.min(1, dt * 10));

      rig.position.set(
        jitterX,
        THREE.MathUtils.lerp(rig.position.y, -0.44 + bobY - suspDip * 0.22, Math.min(1, dt * 16)),
        THREE.MathUtils.lerp(rig.position.z, -0.66 + diveZ, Math.min(1, dt * 12))
      );
    }
  };
}
