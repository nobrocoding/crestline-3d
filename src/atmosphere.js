// Crestline 3D — Sky Dome Shader, Volumetric-Style 3D Cloudbanks & Dynamic Weather Particles
import * as THREE from '../vendor/three.module.min.js';

export class Atmosphere {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    // 1. Custom GLSL Sky Dome Shader (seamless gradient + warm glowing sun disc!)
    this.skyUniforms = {
      uTop: { value: new THREE.Color(0.34, 0.55, 0.78) },
      uMid: { value: new THREE.Color(0.68, 0.82, 0.93) },
      uBot: { value: new THREE.Color(0.95, 0.92, 0.89) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.94, 0.82) },
      uSunStrength: { value: 1.0 }
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.26, h));
          col = mix(col, uTop, smoothstep(0.22, 0.86, h));
          float sd = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
          float halo = pow(sd, 10.0) * 0.42 * uSunStrength;
          float disc = smoothstep(0.996, 0.9992, sd) * 1.45 * uSunStrength;
          col += uSunColor * (halo + disc);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), skyMat);
    scene.add(this.skyDome);

    // 1b. Distant 3D Horizon Mountain Ring (massive depth behind every biome!)
    this.horizonRing = new THREE.Group();
    const peakCount = 30;
    this.peakMat = new THREE.MeshStandardMaterial({
      color: 0x8eaac4,
      roughness: 0.9,
      metalness: 0.04,
      fog: true
    });
    this.peakCapMat = new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
      roughness: 0.78,
      fog: true
    });
    this.peakMeshes = [];
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2;
      const dist = 290 + (i % 3) * 42;
      const h = 68 + ((i * 37) % 64);
      const r = 48 + ((i * 19) % 34);
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), this.peakMat);
      m.position.set(Math.cos(ang) * dist, h * 0.28 - 22, Math.sin(ang) * dist);
      m.rotation.y = i * 1.1;
      this.horizonRing.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.44, 6), this.peakCapMat);
      cap.position.y = h * 0.28;
      m.add(cap);
      this.peakMeshes.push({ mesh: m, cap, baseH: h, baseY: m.position.y });
    }
    scene.add(this.horizonRing);

    // 1c. Diagonal Volumetric-Style Rain Streaks (crisp console rain in Rainy Forest!)
    this.rainCount = 280;
    const rPos = new Float32Array(this.rainCount * 6);
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3 + 0] = (Math.random() - 0.5) * 46;
      this.rainOffsets[i * 3 + 1] = Math.random() * 24;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 46;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xc2e4f0,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(rGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    // 1d. Diagonal Golden God-Ray Shafts (Autumn Canyon & sunny dawn peaks!)
    this.godRayGroup = new THREE.Group();
    this.godRayMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    for (let i = 0; i < 4; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(16, 120), this.godRayMat);
      ray.position.set(-28 + i * 22, 24, -42 - i * 16);
      ray.rotation.z = -0.34;
      this.godRayGroup.add(ray);
    }
    scene.add(this.godRayGroup);

    // 1e. High-Speed Slipstream / Tailwind Ribbons (Open Plains & fast descents!)
    this.windCount = 44;
    const wsPos = new Float32Array(this.windCount * 6);
    this.windOffsets = new Float32Array(this.windCount * 3);
    for (let i = 0; i < this.windCount; i++) {
      this.windOffsets[i * 3 + 0] = (Math.random() - 0.5) * 26;
      this.windOffsets[i * 3 + 1] = 0.6 + Math.random() * 7.5;
      this.windOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const wsGeo = new THREE.BufferGeometry();
    wsGeo.setAttribute('position', new THREE.BufferAttribute(wsPos, 3));
    this.windMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.windLines = new THREE.LineSegments(wsGeo, this.windMat);
    this.windLines.frustumCulled = false;
    scene.add(this.windLines);

    // 2. Volumetric-Style Layered 3D Cloudbanks (sunlit top puffs + cool shaded lower puffs!)
    this.cloudGroup = new THREE.Group();
    this.clouds = [];
    const cloudMatBase = new THREE.SpriteMaterial({
      map: textures.cloudPuff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    for (let i = 0; i < 28; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const dist = 165 + Math.random() * 190;
      const y = 38 + Math.random() * 92;
      cluster.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);

      const litMat = cloudMatBase.clone();
      const shMat = cloudMatBase.clone();
      shMat.opacity = 0.55;

      // Upper sunlit puffs
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const sp = new THREE.Sprite(litMat);
        sp.position.set((p - puffs * 0.5) * 26 + (Math.random() - 0.5) * 14, Math.random() * 12, (Math.random() - 0.5) * 16);
        const w = 68 + Math.random() * 52;
        sp.scale.set(w, w * 0.52, 1);
        cluster.add(sp);
      }
      // Underside darker shadow volume puff (gives genuine 3D volumetric depth!)
      const under = new THREE.Sprite(shMat);
      under.position.set(0, -10, 4);
      under.scale.set(112 + Math.random() * 48, 44, 1);
      cluster.add(under);

      cluster.userData = { litMat, shMat, drift: 2.5 + Math.random() * 4.5, baseX: cluster.position.x, baseY: y, baseZ: cluster.position.z };
      this.cloudGroup.add(cluster);
      this.clouds.push(cluster);
    }
    scene.add(this.cloudGroup);

    // 3. Ambient Weather Particles around player (snow, rain, sand wisps, autumn leaves!)
    this.weatherCount = 460;
    const wPos = new Float32Array(this.weatherCount * 3);
    this.weatherVel = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      wPos[i * 3 + 0] = (Math.random() - 0.5) * 58;
      wPos[i * 3 + 1] = Math.random() * 24;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 58;
      this.weatherVel[i * 3 + 0] = (Math.random() - 0.5) * 1.4;
      this.weatherVel[i * 3 + 1] = -2.2 - Math.random() * 3.0;
      this.weatherVel[i * 3 + 2] = Math.random() * 1.8;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    this.weatherMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.28,
      transparent: true,
      opacity: 0.8,
      depthWrite: false
    });
    this.weatherPoints = new THREE.Points(wGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    scene.add(this.weatherPoints);

    // 4. Tire Spray / Flow Boost / Finish Confetti Burst Pool
    this.burstCount = 260;
    const bPos = new Float32Array(this.burstCount * 3);
    for (let i = 0; i < this.burstCount; i++) bPos[i * 3 + 1] = -9999;
    const bCol = new Float32Array(this.burstCount * 3);
    this.burstLife = new Float32Array(this.burstCount);
    this.burstVel = new Float32Array(this.burstCount * 3);
    this.burstCursor = 0;
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
    this.burstMat = new THREE.PointsMaterial({
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.burstPoints = new THREE.Points(bGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    scene.add(this.burstPoints);
  }

  emitBurst(x, y, z, colorHex, count = 4, speed = 5.5, up = 3.2) {
    const pos = this.burstPoints.geometry.attributes.position.array;
    const col = this.burstPoints.geometry.attributes.color.array;
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const k = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % this.burstCount;
      pos[k * 3 + 0] = x + (Math.random() - 0.5) * 0.4;
      pos[k * 3 + 1] = y + Math.random() * 0.3;
      pos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
      this.burstVel[k * 3 + 0] = (Math.random() - 0.5) * speed;
      this.burstVel[k * 3 + 1] = Math.random() * up + 1.0;
      this.burstVel[k * 3 + 2] = (Math.random() - 0.5) * speed;
      col[k * 3 + 0] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      this.burstLife[k] = 0.45 + Math.random() * 0.45;
    }
  }

  update(dt, time, focusPos, biome, dirLight, hemiLight, fog, playerSpeed = 0) {
    // Keep sky dome, horizon peaks & clouds anchored around player horizon
    this.skyDome.position.copy(focusPos);
    this.horizonRing.position.set(focusPos.x, focusPos.y * 0.62, focusPos.z);
    this.cloudGroup.position.set(focusPos.x, focusPos.y * 0.55, focusPos.z);
    this.godRayGroup.position.set(focusPos.x, focusPos.y, focusPos.z);

    // Tint distant 3D mountain ring & snow caps smoothly by biome
    const snowAmt = biome.weights[0];
    this.peakMat.color.setRGB(...biome.cloudShadow);
    this.peakCapMat.color.setRGB(
      biome.cloudLit[0],
      biome.cloudLit[1],
      biome.cloudLit[2]
    );
    for (let i = 0; i < this.peakMeshes.length; i++) {
      const pm = this.peakMeshes[i];
      const flat = biome.weights[2] * 0.45 + biome.weights[3] * 0.25;
      pm.mesh.scale.y = Math.max(0.45, 1.0 - flat);
      pm.cap.visible = snowAmt > 0.15;
    }

    // Update volumetric rain streaks in Rainy Forest
    const rainW = biome.weights[1];
    this.rainMat.opacity = rainW * 0.58;
    if (rainW > 0.04) {
      const rp = this.rainLines.geometry.attributes.position.array;
      for (let i = 0; i < this.rainCount; i++) {
        let rx = this.rainOffsets[i * 3 + 0];
        let ry = this.rainOffsets[i * 3 + 1] - dt * 36;
        let rz = this.rainOffsets[i * 3 + 2];
        if (ry < -4) ry = 22 + Math.random() * 6;
        this.rainOffsets[i * 3 + 1] = ry;
        const wx = focusPos.x + rx;
        const wy = focusPos.y + ry;
        const wz = focusPos.z + rz;
        rp[i * 6 + 0] = wx;
        rp[i * 6 + 1] = wy;
        rp[i * 6 + 2] = wz;
        rp[i * 6 + 3] = wx - 0.28;
        rp[i * 6 + 4] = wy - 1.9;
        rp[i * 6 + 5] = wz + 0.15;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Golden god-rays in Autumn Canyon & warm Snowy dawn
    this.godRayMat.opacity = Math.min(0.11, biome.weights[4] * 0.095 + biome.weights[0] * 0.035);

    // Update Sky Shader uniforms smoothly
    this.skyUniforms.uTop.value.setRGB(...biome.skyTop);
    this.skyUniforms.uMid.value.setRGB(...biome.skyMid);
    this.skyUniforms.uBot.value.setRGB(...biome.skyBot);
    this.skyUniforms.uSunColor.value.setRGB(...biome.sunColor);
    this.skyUniforms.uSunStrength.value = biome.id === 'rain' ? 0.25 : 1.05;

    // Update scene lights & fog smoothly
    dirLight.color.setRGB(...biome.sunColor);
    dirLight.intensity = biome.sunIntensity;
    hemiLight.color.setRGB(...biome.hemiSky);
    hemiLight.groundColor.setRGB(...biome.hemiGround);
    fog.color.setRGB(...biome.fogColor);
    fog.density = biome.fogDensity;

    // Tint & gently drift volumetric cloud clusters
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      cl.userData.litMat.color.setRGB(...biome.cloudLit);
      cl.userData.shMat.color.setRGB(...biome.cloudShadow);
      cl.userData.litMat.opacity = biome.id === 'rain' ? 0.88 : 0.78;
      cl.position.x = cl.userData.baseX + Math.sin(time * 0.04 + i) * 18;
      cl.position.y = cl.userData.baseY + Math.cos(time * 0.06 + i * 0.7) * 4;
    }

    // High-speed tailwind / slipstream ribbons past camera
    const spFactor = Math.min(1, Math.max(0, (playerSpeed - 14) / 18));
    this.windMat.opacity = spFactor * (0.18 + biome.weights[2] * 0.28);
    if (this.windMat.opacity > 0.02) {
      const wp = this.windLines.geometry.attributes.position.array;
      for (let i = 0; i < this.windCount; i++) {
        let z = this.windOffsets[i * 3 + 2] + dt * (28 + playerSpeed * 1.4);
        if (z > 22) z = -26 - Math.random() * 14;
        this.windOffsets[i * 3 + 2] = z;
        const wx = focusPos.x + this.windOffsets[i * 3 + 0];
        const wy = focusPos.y + this.windOffsets[i * 3 + 1];
        const wz = focusPos.z + z;
        wp[i * 6 + 0] = wx;
        wp[i * 6 + 1] = wy;
        wp[i * 6 + 2] = wz;
        wp[i * 6 + 3] = wx;
        wp[i * 6 + 4] = wy;
        wp[i * 6 + 5] = wz + 4.2 + spFactor * 3.5;
      }
      this.windLines.geometry.attributes.position.needsUpdate = true;
    }

    // Biome weather particle styling
    const pos = this.weatherPoints.geometry.attributes.position.array;
    let fallMul = 1.0;
    let opacity = 0.72;
    if (biome.id === 'snow') {
      this.weatherMat.color.setHex(0xffffff);
      this.weatherMat.size = 0.28;
      fallMul = 1.0;
    } else if (biome.id === 'rain') {
      this.weatherMat.color.setHex(0xb8dce8);
      this.weatherMat.size = 0.20;
      fallMul = 5.4;
      opacity = 0.88;
    } else if (biome.id === 'plains') {
      this.weatherMat.color.setHex(0xffffff);
      this.weatherMat.size = 0.16;
      fallMul = 0.25;
      opacity = 0.28;
    } else if (biome.id === 'desert') {
      this.weatherMat.color.setHex(0xf4c474);
      this.weatherMat.size = 0.22;
      fallMul = 0.35;
      opacity = 0.45;
    } else {
      // autumn leaves!
      this.weatherMat.color.setHex(0xeb8438);
      this.weatherMat.size = 0.36;
      fallMul = 0.75;
      opacity = 0.86;
    }
    this.weatherMat.opacity = opacity;

    for (let i = 0; i < this.weatherCount; i++) {
      let x = pos[i * 3 + 0] + this.weatherVel[i * 3 + 0] * dt * (biome.id === 'desert' ? 4.5 : 1.0);
      let y = pos[i * 3 + 1] + this.weatherVel[i * 3 + 1] * dt * fallMul;
      let z = pos[i * 3 + 2] + this.weatherVel[i * 3 + 2] * dt;

      // Wrap relative to player camera volume
      if (x - focusPos.x > 29) x -= 58;
      if (x - focusPos.x < -29) x += 58;
      if (z - focusPos.z > 29) z -= 58;
      if (z - focusPos.z < -29) z += 58;
      if (y < focusPos.y - 2) y = focusPos.y + 18 + Math.random() * 8;
      if (y > focusPos.y + 28) y = focusPos.y + 16;

      pos[i * 3 + 0] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    this.weatherPoints.geometry.attributes.position.needsUpdate = true;

    // Update burst particles (spray / flow boost / confetti)
    const bp = this.burstPoints.geometry.attributes.position.array;
    for (let i = 0; i < this.burstCount; i++) {
      if (this.burstLife[i] <= 0) {
        bp[i * 3 + 1] = -9999;
        continue;
      }
      this.burstLife[i] -= dt;
      bp[i * 3 + 0] += this.burstVel[i * 3 + 0] * dt;
      bp[i * 3 + 1] += this.burstVel[i * 3 + 1] * dt;
      bp[i * 3 + 2] += this.burstVel[i * 3 + 2] * dt;
      this.burstVel[i * 3 + 1] -= 9.8 * dt;
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
  }
}
