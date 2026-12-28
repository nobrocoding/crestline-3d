// Crestline 3D — Dynamic Third-Person Chase Camera (Dutch-Angle Tilt, Shake & Speed FOV)
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './biomes.js';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.curPos = new THREE.Vector3(0, 4, 9);
    this.curLook = new THREE.Vector3(0, 2, -16);
    this.curRoll = 0;
    this.curFov = 92;
    this.shake = 0;
    this.modeIndex = 0; // 0: 1P GoPro Helmet-Cam (DEFAULT!), 1: 3P Chase, 2: LOW Action, 3: WIDE Panoramic
    this.modeLabels = ['1P', '3P', 'LOW', 'WIDE'];
  }

  isFirstPerson() {
    return this.modeIndex === 0;
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % 4;
    return this.modeLabels[this.modeIndex];
  }

  addShake(amt) {
    this.shake = Math.min(1.2, this.shake + amt);
  }

  snap(targetPos, yaw) {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    this.curPos.set(targetPos.x + sin * 6.4, targetPos.y + 3.2, targetPos.z + cos * 6.4);
    this.curLook.set(targetPos.x - sin * 14, targetPos.y + 1.6, targetPos.z - cos * 14);
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curLook);
  }

  update(dt, time, state) {
    const { playerPos, playerYaw, slope, speed, steerInput, grounded, surface, biomeId, isTitle, crashed } = state;

    if (isTitle) {
      // Dramatic rear lineup shot beneath snowy trailhead arch facing colossal peaks!
      const sway = Math.sin(time * 0.25) * 1.1;
      this.curPos.lerp(new THREE.Vector3(playerPos.x + sway, playerPos.y + 2.9, playerPos.z + 8.6), clamp(dt * 2.5, 0, 1));
      this.curLook.lerp(new THREE.Vector3(playerPos.x * 0.5, playerPos.y + 4.4, playerPos.z - 28), clamp(dt * 2.5, 0, 1));
      this.camera.position.copy(this.curPos);
      this.camera.lookAt(this.curLook);
      this.camera.fov = lerp(this.camera.fov, 60, clamp(dt * 3, 0, 1));
      this.camera.updateProjectionMatrix();
      return;
    }

    const spNorm = clamp(speed / 34, 0, 1);
    const sin = Math.sin(playerYaw);
    const cos = Math.cos(playerYaw);

    // First-person GoPro Helmet-Cam POV (matches reference screenshots!)
    if (this.modeIndex === 0) {
      const helmetY = playerPos.y + 1.56 - (crashed ? 0.95 : 0);
      const bob = grounded && speed > 1.5 ? Math.sin(time * (10 + speed * 0.45)) * 0.032 * spNorm : 0;
      const rumble = grounded && speed > 3
        ? (biomeId === 'snow' ? 0.03 : biomeId === 'rain' ? 0.05 : surface === 'wood' ? 0.065 : 0.022) * spNorm
        : 0;
      const sAmt = this.shake * 0.34 + rumble;
      const sx = (Math.sin(time * 57) * 0.6 + (Math.random() - 0.5) * 0.8) * sAmt;
      const sy = (Math.cos(time * 51) * 0.6 + (Math.random() - 0.5) * 0.8) * sAmt;
      this.shake = Math.max(0, this.shake - dt * 2.8);

      const eye = new THREE.Vector3(playerPos.x + sx, helmetY + bob + sy, playerPos.z);
      const look = new THREE.Vector3(
        playerPos.x - sin * 24,
        helmetY + Math.sin(slope) * 20 - 0.85,
        playerPos.z - cos * 24
      );
      this.curPos.copy(eye);
      this.curLook.lerp(look, clamp(dt * 14, 0, 1));
      this.camera.position.copy(this.curPos);
      this.camera.lookAt(this.curLook);

      // Authentic helmet-cam banking tilt into turns & ridge camber!
      const targetRoll = -steerInput * 0.16 * clamp(0.45 + spNorm * 0.6, 0, 1) + (grounded ? 0 : Math.sin(time * 3.5) * 0.03);
      this.curRoll = lerp(this.curRoll, targetRoll, clamp(dt * 7.5, 0, 1));
      this.camera.rotateZ(this.curRoll);

      // Wide GoPro FOV stretching dynamically with speed (90° -> 108°)
      const targetFov = lerp(90, 108, spNorm);
      this.curFov = lerp(this.curFov, targetFov, clamp(dt * 4.5, 0, 1));
      if (Math.abs(this.camera.fov - this.curFov) > 0.05) {
        this.camera.fov = this.curFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Pull slightly lower/tighter on steep snowy climb, wider & dramatic at high plains/dune speed!
    const distMul = this.modeIndex === 2 ? 0.80 : this.modeIndex === 3 ? 1.38 : 1.0;
    const hOff = this.modeIndex === 2 ? -0.68 : this.modeIndex === 3 ? 1.35 : 0.0;
    const dist = lerp(5.4, 7.2, spNorm) * distMul + (crashed ? 2.2 : 0);
    const height = lerp(2.55, 3.05, spNorm) + hOff + (slope < -0.1 ? 0.55 : 0);

    const desiredPos = new THREE.Vector3(
      playerPos.x + sin * dist,
      playerPos.y + height - slope * 1.4,
      playerPos.z + cos * dist
    );
    const desiredLook = new THREE.Vector3(
      playerPos.x - sin * lerp(10, 18, spNorm),
      playerPos.y + 1.5 + slope * 7.5,
      playerPos.z - cos * lerp(10, 18, spNorm)
    );

    this.curPos.lerp(desiredPos, clamp(dt * 8.0, 0, 1));
    this.curLook.lerp(desiredLook, clamp(dt * 9.5, 0, 1));

    // Surface & high-speed camera shake!
    let rumble = 0;
    if (grounded && speed > 4) {
      if (biomeId === 'snow') rumble = 0.035 * spNorm;
      if (biomeId === 'rain') rumble = 0.055 * spNorm;
      if (surface === 'wood') rumble = 0.075 * spNorm;
      rumble += 0.028 * spNorm * spNorm;
    }
    const sAmt = this.shake * 0.42 + rumble;
    const sx = (Math.sin(time * 53) * 0.6 + (Math.random() - 0.5) * 0.8) * sAmt;
    const sy = (Math.cos(time * 47) * 0.6 + (Math.random() - 0.5) * 0.8) * sAmt;
    this.shake = Math.max(0, this.shake - dt * 2.8);

    this.camera.position.set(this.curPos.x + sx, this.curPos.y + sy, this.curPos.z);
    this.camera.lookAt(this.curLook);

    // Dynamic Dutch-angle banking tilt into curves & slope camber (local roll avoids gimbal flip!)
    const targetRoll = -steerInput * 0.145 * clamp(0.45 + spNorm * 0.65, 0, 1) + (grounded ? 0 : Math.sin(time * 3) * 0.025);
    this.curRoll = lerp(this.curRoll, targetRoll, clamp(dt * 6.5, 0, 1));
    this.camera.rotateZ(this.curRoll);

    // Dynamic Speed FOV stretch (62° climb -> 84° high-speed sprint!)
    const baseFov = this.modeIndex === 3 ? 70 : this.modeIndex === 2 ? 66 : 62;
    const targetFov = lerp(baseFov, baseFov + 22, spNorm);
    this.curFov = lerp(this.curFov, targetFov, clamp(dt * 3.8, 0, 1));
    if (Math.abs(this.camera.fov - this.curFov) > 0.05) {
      this.camera.fov = this.curFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
