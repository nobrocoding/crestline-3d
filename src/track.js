// Crestline 3D — Seamless 5-Biome 3D Spline Track, Hazards, Bridges, Forests & Infinite Chunk Streaming
import * as THREE from '../vendor/three.module.min.js';
import {
  BIOMES,
  SEGMENT_LEN,
  LAP_LEN,
  TRAIL_HALF_WIDTH,
  clamp,
  lerp,
  smoothstep,
  lerp3,
  getBiomeState
} from './biomes.js';

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** 2D smooth value noise + ridged FBM for organic procedural 3D terrain sculpting! */
function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const h = (a, b) => hash(a * 19.19 + b * 73.73);
  const n00 = h(ix, iy);
  const n10 = h(ix + 1, iy);
  const n01 = h(ix, iy + 1);
  const n11 = h(ix + 1, iy + 1);
  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

function terrainFBM(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function ridgedFBM(x, y) {
  const n = terrainFBM(x, y, 4);
  return 1.0 - Math.abs(n * 2.0 - 1.0);
}

/**
 * Computes lateral centerline X(s) and elevation Y(s) with smooth loop seams at every LAP_LEN.
 * Track advances forward along -Z (`z = -s`), so +X is screen-right and -X is screen-left!
 */
export class TrackSystem {
  constructor(scene, textures, mode = 'normal') {
    this.scene = scene;
    this.textures = textures;
    this.mode = mode;
    this.chunks = new Map(); // lapIndex -> { group, features, terrainMat }
    this.tmpFwd = new THREE.Vector3();
    this.tmpRight = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3(0, 1, 0);
  }

  setMode(mode) {
    this.clear();
    this.mode = mode;
    this.ensureLap(0);
    if (mode === 'infinite') this.ensureLap(1);
  }

  clear() {
    for (const chunk of this.chunks.values()) {
      this._disposeGroup(chunk.group);
      this.scene.remove(chunk.group);
    }
    this.chunks.clear();
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  _lapAndLocal(s) {
    if (this.mode === 'normal') {
      return { lap: 0, localS: clamp(s, 0, LAP_LEN) };
    }
    const lap = Math.max(0, Math.floor(s / LAP_LEN));
    return { lap, localS: s - lap * LAP_LEN };
  }

  _centerX(localS, lap) {
    // Keep exact start/end centered at x=0 with zero slope for seamless looping
    const seamFade = smoothstep(Math.min(localS, LAP_LEN - localS) / 90);
    const seg = Math.floor(clamp(localS, 0, LAP_LEN - 0.01) / SEGMENT_LEN);
    const seed = lap * 7.31;

    let x = 0;
    if (seg === 0) {
      // Snowy cliff winding switchbacks
      x = Math.sin(localS * 0.014) * 24 + Math.sin(localS * 0.0065) * 18;
    } else if (seg === 1) {
      // Rainy forest twisting trail
      x = Math.sin(localS * 0.017 + 0.5) * 26 + Math.cos(localS * 0.009) * 16;
    } else if (seg === 2) {
      // Open plains wide sweeping speed curves
      x = Math.sin(localS * 0.009) * 32;
    } else if (seg === 3) {
      // Desert dunes broad dramatic S-bends
      x = Math.sin(localS * 0.011 + 1.2) * 28 + Math.cos(localS * 0.0055) * 14;
    } else {
      // Autumn canyon forest — shifts layout per lap in Infinite Mode!
      x = Math.sin(localS * (0.013 + (lap % 2) * 0.003) + seed) * 28 + Math.cos(localS * 0.008 + seed) * 14;
    }
    return x * seamFade;
  }

  _elevation(localS, lap) {
    const s = SEGMENT_LEN;
    const seed = lap * 11.17;

    if (localS < s) {
      // 1. SNOWY CLIFF ASCENT — steep uphill climb to summit (y: 0 -> ~132)
      const t = localS / s;
      const lead = smoothstep(clamp(localS / 55, 0, 1));
      const climb = 132 * smoothstep(t * 0.96);
      const bumps = Math.sin(t * Math.PI * 5) * 4.5 + Math.sin(t * Math.PI * 9) * 1.8;
      return (climb + bumps) * lead;
    }
    if (localS < s * 2) {
      // 2. DEEP RAINY FOREST — steep exciting descent off the peak (y: ~132 -> ~18)
      const t = (localS - s) / s;
      const drop = 132 - 114 * smoothstep(t);
      const rollers = Math.sin(t * Math.PI * 6) * 5.2 * Math.sin(t * Math.PI);
      return drop + rollers;
    }
    if (localS < s * 3) {
      // 3. OPEN PLAINS — fast rolling hills (y: ~18 -> ~12)
      const t = (localS - s * 2) / s;
      const base = lerp(18, 12, t);
      const hills = Math.sin(t * Math.PI * 6) * 7.5 * Math.sin(t * Math.PI);
      return base + hills;
    }
    if (localS < s * 4) {
      // 4. DESERT SAND DUNES — dramatic steep dune waves for big air!
      const t = (localS - s * 3) / s;
      const env = smoothstep(clamp(Math.min(t, 1 - t) * 4.8, 0, 1));
      const base = lerp(12, 16, t);
      const dunes = (Math.sin(t * Math.PI * 7.5) * 14.5 + Math.sin(t * Math.PI * 15) * 3.8) * env;
      return base + dunes;
    }
    // 5. AUTUMN CANYON — alternate woodland rollers returning smoothly to y=0 at loop seam!
    const t = (localS - s * 4) / s;
    const base = lerp(16, 0, smoothstep(t));
    const env = smoothstep(clamp(Math.min(t, 1 - t) * 4.2, 0, 1));
    const freq = 5 + (lap % 3);
    const rollers = Math.sin(t * Math.PI * freq + seed * 0.4) * 8.5 * env;
    return base + rollers;
  }

  _buildFeatures(lap) {
    const features = {
      puddles: [], // { s, lat, rx, rz }
      roots: [],   // { s, h }
      bridges: [], // { s1, s2, y1, y2, arch }
      ramps: []    // { s1, s2, lat, w, h }
    };
    const seed = lap * 17.3 + 2.1;

    // Rainy Forest puddles & wet roots
    for (let ls = SEGMENT_LEN + 55; ls < SEGMENT_LEN * 2 - 45; ls += 54 + hash(ls + seed) * 46) {
      const lat = (hash(ls * 0.7 + seed) - 0.5) * (TRAIL_HALF_WIDTH * 1.15);
      features.puddles.push({
        s: ls,
        lat,
        rx: 1.9 + hash(ls * 1.3 + seed) * 1.4,
        rz: 4.5 + hash(ls * 2.1 + seed) * 3.8
      });
      if (hash(ls * 0.9 + seed) > 0.48) {
        features.roots.push({ s: ls + 16, h: 0.45 });
      }
    }

    // Autumn Canyon — elevated arched wooden bridges + dirt jump ramps (layout changes per lap!)
    const autStart = SEGMENT_LEN * 4 + 75;
    const autEnd = SEGMENT_LEN * 5 - 95;
    const bridgeCount = lap % 2 === 0 ? 2 : 3;
    const step = (autEnd - autStart) / bridgeCount;
    for (let b = 0; b < bridgeCount; b++) {
      const s1 = autStart + b * step + 28 + hash(b * 3.1 + seed) * 26;
      const len = 58 + hash(b * 5.7 + seed) * 22;
      const s2 = s1 + len;
      features.bridges.push({
        s1,
        s2,
        y1: this._elevation(s1, lap),
        y2: this._elevation(s2, lap),
        arch: 4.2 + hash(b * 2.3 + seed) * 2.0
      });

      const rs1 = s2 + 34 + hash(b * 4.4 + seed) * 24;
      if (rs1 + 18 < autEnd) {
        features.ramps.push({
          s1: rs1,
          s2: rs1 + 16,
          lat: (hash(b * 7.1 + seed) - 0.5) * 3.0,
          w: 4.2,
          h: 2.3 + hash(b * 1.9 + seed) * 0.9
        });
      }
    }

    return features;
  }

  /** Returns centerline position + frame vectors at global distance s */
  sampleFrame(s) {
    const { lap, localS } = this._lapAndLocal(s);
    const eps = 1.0;
    const cx = this._centerX(localS, lap);
    const cy = this._elevation(localS, lap);
    const cz = -s;

    const lNext = Math.min(LAP_LEN, localS + eps);
    const lPrev = Math.max(0, localS - eps);
    const dx = this._centerX(lNext, lap) - this._centerX(lPrev, lap);
    const dy = this._elevation(lNext, lap) - this._elevation(lPrev, lap);
    const ds = Math.max(0.01, lNext - lPrev);

    const fwd = new THREE.Vector3(dx / ds, dy / ds, -1).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, this.tmpUp).normalize();
    // Yaw heading around Y axis (0 = facing -Z)
    const yaw = Math.atan2(dx / ds, 1); // note: dx/-dz -> since forward z is -1, yaw for lookAt
    const slope = Math.atan2(dy, ds);

    return { x: cx, y: cy, z: cz, fwd, right, slope, yaw: Math.atan2(-fwd.x, -fwd.z) };
  }

  getWorldPos(s, lat, heightOffset = 0) {
    const f = this.sampleFrame(s);
    return new THREE.Vector3(
      f.x + f.right.x * lat,
      f.y + heightOffset,
      f.z + f.right.z * lat
    );
  }

  /** Rideable surface height considering elevated wooden bridges & jump ramps */
  getRideSurface(s, lat, prevY) {
    const { lap, localS } = this._lapAndLocal(s);
    const chunk = this.ensureLap(lap);
    const groundY = this._elevation(localS, lap);
    let y = groundY;
    let surface = 'ground';

    // Check bridges (ride high on deck when approaching on center lane; drop below to ride clay ravine!)
    for (let i = 0; i < chunk.features.bridges.length; i++) {
      const b = chunk.features.bridges[i];
      if (localS >= b.s1 && localS <= b.s2 && Math.abs(lat) <= TRAIL_HALF_WIDTH * 0.72) {
        const u = (localS - b.s1) / (b.s2 - b.s1);
        const by = lerp(b.y1, b.y2, u) + Math.sin(u * Math.PI) * b.arch;
        if (prevY === undefined || prevY >= by - 1.5) {
          y = by;
          surface = 'wood';
        }
      }
    }

    // Check jump ramps
    for (let i = 0; i < chunk.features.ramps.length; i++) {
      const r = chunk.features.ramps[i];
      if (localS >= r.s1 && localS <= r.s2 && Math.abs(lat - r.lat) <= r.w * 0.55) {
        const u = (localS - r.s1) / (r.s2 - r.s1);
        const ry = groundY + Math.pow(u, 1.35) * r.h;
        if (ry > y) {
          y = ry;
          surface = 'wood';
        }
      }
    }

    return { y, groundY, surface };
  }

  getSlopeAngle(s) {
    const { lap, localS } = this._lapAndLocal(s);
    const eps = 2.0;
    const l1 = Math.max(0, localS - eps);
    const l2 = Math.min(LAP_LEN, localS + eps);
    return Math.atan2(this._elevation(l2, lap) - this._elevation(l1, lap), Math.max(0.1, l2 - l1));
  }

  isInPuddle(s, lat) {
    const { lap, localS } = this._lapAndLocal(s);
    const chunk = this.ensureLap(lap);
    for (let i = 0; i < chunk.features.puddles.length; i++) {
      const p = chunk.features.puddles[i];
      const ds = (localS - p.s) / p.rz;
      const dl = (lat - p.lat) / p.rx;
      if (ds * ds + dl * dl <= 1.0) return true;
    }
    return false;
  }

  hitRoot(s) {
    const { lap, localS } = this._lapAndLocal(s);
    const chunk = this.ensureLap(lap);
    for (let i = 0; i < chunk.features.roots.length; i++) {
      if (Math.abs(localS - chunk.features.roots[i].s) < 1.15) return chunk.features.roots[i];
    }
    return null;
  }

  updateStream(playerS) {
    const curLap = this.mode === 'infinite' ? Math.max(0, Math.floor(playerS / LAP_LEN)) : 0;
    this.ensureLap(curLap);
    if (this.mode === 'infinite') {
      this.ensureLap(curLap + 1);
      // Cleanup old laps far behind
      for (const lap of this.chunks.keys()) {
        if (lap < curLap - 1) {
          const ch = this.chunks.get(lap);
          this._disposeGroup(ch.group);
          this.scene.remove(ch.group);
          this.chunks.delete(lap);
        }
      }
    }
  }

  ensureLap(lap) {
    if (this.chunks.has(lap)) return this.chunks.get(lap);
    if (this.mode === 'normal' && lap > 0) return this.chunks.get(0);

    const group = new THREE.Group();
    const features = this._buildFeatures(lap);
    const chunk = { group, features };
    this.chunks.set(lap, chunk);

    this._buildTerrainMesh(group, lap, features);
    this._buildProps(group, lap, features);
    this._buildArches(group, lap);

    this.scene.add(group);
    return chunk;
  }

  _buildTerrainMesh(group, lap, features) {
    const sStep = 5;
    const rows = Math.floor(LAP_LEN / sStep) + 1;
    // Cross-section profile offsets (left outer mountain -> left cliff -> trail -> right cliff -> right drop)
    const cols = [
      { lat: -92, yOff: 26, zone: 'cliff' },
      { lat: -44, yOff: 13, zone: 'cliff' },
      { lat: -18, yOff: 3.4, zone: 'shoulder' },
      { lat: -7.5, yOff: 0.7, zone: 'shoulder' },
      { lat: -TRAIL_HALF_WIDTH, yOff: 0.0, zone: 'trail' },
      { lat: -2.0, yOff: -0.08, zone: 'trail' },
      { lat: 2.0, yOff: -0.08, zone: 'trail' },
      { lat: TRAIL_HALF_WIDTH, yOff: 0.0, zone: 'trail' },
      { lat: 7.5, yOff: 0.5, zone: 'shoulder' },
      { lat: 18, yOff: -2.8, zone: 'cliff' },
      { lat: 46, yOff: -12, zone: 'cliff' },
      { lat: 96, yOff: -26, zone: 'cliff' }
    ];
    const nc = cols.length;

    const positions = new Float32Array(rows * nc * 3);
    const colors = new Float32Array(rows * nc * 3);
    const uvs = new Float32Array(rows * nc * 2);
    const indices = [];

    for (let r = 0; r < rows; r++) {
      const localS = Math.min(LAP_LEN, r * sStep);
      const globalS = lap * LAP_LEN + localS;
      const cx = this._centerX(localS, lap);
      const cy = this._elevation(localS, lap);
      const cz = -globalS;

      const lN = Math.min(LAP_LEN, localS + 1);
      const lP = Math.max(0, localS - 1);
      const dx = this._centerX(lN, lap) - this._centerX(lP, lap);
      const fx = dx / Math.max(0.01, lN - lP);
      const len = Math.hypot(fx, 1);
      // Right vector perpendicular to (fx, 0, -1)
      const rx = 1 / len;
      const rz = fx / len;

      const b = getBiomeState(localS, this.mode);
      const bA = BIOMES[b.idx];
      const bB = BIOMES[b.nextIdx];
      const trailCol = lerp3(bA.trailColor, bB.trailColor, b.t);
      const shCol = lerp3(bA.shoulderColor, bB.shoulderColor, b.t);
      const clCol = lerp3(bA.cliffColor, bB.cliffColor, b.t);

      // Carve ravine dips under autumn wooden bridges so players see the creek below!
      let bridgeDip = 0;
      for (let i = 0; i < features.bridges.length; i++) {
        const br = features.bridges[i];
        if (localS >= br.s1 && localS <= br.s2) {
          const u = (localS - br.s1) / (br.s2 - br.s1);
          bridgeDip = Math.max(bridgeDip, Math.sin(u * Math.PI) * 3.8);
        }
      }

      for (let c = 0; c < nc; c++) {
        const col = cols[c];
        const idx = r * nc + c;
        let yExtra = col.yOff;

        // Sculpt organic procedural FBM terrain per biome (ridged peaks, gullies, dune waves & canyon walls!)
        if (Math.abs(col.lat) > 8.5) {
          const distRatio = clamp((Math.abs(col.lat) - 8.5) / 86.0, 0, 1);
          const nx = globalS * 0.018;
          const nz = col.lat * 0.032;
          const fbmVal = terrainFBM(nx, nz, 4);
          const ridgeVal = ridgedFBM(nx * 0.85, nz * 1.15);

          if (b.idx === 0 || (b.idx === 4 && b.t > 0.5)) {
            // Knife-edge Snowy Cliff ridge — sheer jagged alpine drop-off on both sides!
            yExtra = -distRatio * 44.0 + ridgeVal * 18.0 * distRatio + (fbmVal - 0.5) * 9.0 * distRatio;
          } else if (b.idx === 3) {
            // Sweeping domain-warped desert sand dune ridges
            const warp = fbmVal * 2.8;
            yExtra = Math.sin(nx * 5.2 + warp + col.lat * 0.08) * 14.0 * distRatio + (fbmVal - 0.45) * 8.0;
          } else if (b.idx === 2) {
            // Vast gently undulating Open Plains meadows
            yExtra = (fbmVal - 0.48) * 14.0 * distRatio;
          } else if (b.idx === 1) {
            // Deep Rainy Forest steep enclosed valley banks
            yExtra = col.yOff * 0.65 + (fbmVal - 0.42) * 16.0 * distRatio + (distRatio * distRatio) * 14.0;
          } else {
            // Autumn Canyon terraced cliff ledges
            const terrace = Math.round(fbmVal * 4.0) / 4.0;
            yExtra = col.yOff * 0.8 + terrace * 24.0 * distRatio + ridgeVal * 8.0 * distRatio;
          }
        } else if (col.zone === 'trail') {
          yExtra -= bridgeDip;
        }

        positions[idx * 3 + 0] = cx + rx * col.lat;
        positions[idx * 3 + 1] = cy + yExtra;
        positions[idx * 3 + 2] = cz + rz * col.lat;

        const baseC = col.zone === 'trail' ? trailCol : col.zone === 'shoulder' ? shCol : clCol;
        colors[idx * 3 + 0] = baseC[0];
        colors[idx * 3 + 1] = baseC[1];
        colors[idx * 3 + 2] = baseC[2];

        uvs[idx * 2 + 0] = (col.lat + TRAIL_HALF_WIDTH) / (TRAIL_HALF_WIDTH * 2);
        uvs[idx * 2 + 1] = localS * 0.08;
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < nc - 1; c++) {
        const a = r * nc + c;
        const b = a + 1;
        const d = (r + 1) * nc + c;
        const e = d + 1;
        // Upward-facing winding (+Y normal)
        indices.push(a, b, d);
        indices.push(b, e, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.textures.trailAO.channel = 1;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.trailMap,
      normalMap: this.textures.trailNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: this.textures.trailRoughness,
      aoMap: this.textures.trailAO,
      aoMapIntensity: 0.78,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    const chunk = this.chunks.get(lap);
    if (chunk) chunk.terrainMat = mat;
    group.add(mesh);
  }

  _buildProps(group, lap, features) {
    this.textures.woodAO.channel = 0;
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodMap,
      normalMap: this.textures.woodNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.textures.woodRoughness,
      aoMap: this.textures.woodAO,
      aoMapIntensity: 0.72,
      roughness: 0.85,
      metalness: 0.05
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6f4b30, roughness: 0.9 });
    const redMarkMat = new THREE.MeshStandardMaterial({ color: 0xef5350, roughness: 0.5 });
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x26383e,
      roughness: 0.06,
      metalness: 0.55,
      transparent: true,
      opacity: 0.84
    });
    const rootMat = new THREE.MeshStandardMaterial({ color: 0x3b2819, roughness: 0.42 });

    // 1. Snow trail marker posts
    const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 3.4, 6);
    const markGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.45, 6);
    for (let ls = 24; ls < SEGMENT_LEN - 20; ls += 42) {
      const pL = this._pointAt(lap, ls, -TRAIL_HALF_WIDTH - 0.8, 1.5);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.copy(pL);
      post.castShadow = true;
      const cap = new THREE.Mesh(markGeo, redMarkMat);
      cap.position.y = 1.05;
      post.add(cap);
      group.add(post);

      const pR = this._pointAt(lap, ls + 20, TRAIL_HALF_WIDTH + 0.8, 1.5);
      const postR = post.clone();
      postR.position.copy(pR);
      group.add(postR);
    }

    // 2. Rainy forest reflective puddles & wet roots
    const pudGeo = new THREE.CircleGeometry(1, 14);
    pudGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < features.puddles.length; i++) {
      const p = features.puddles[i];
      const pos = this._pointAt(lap, p.s, p.lat, 0.06);
      const mesh = new THREE.Mesh(pudGeo, puddleMat);
      mesh.position.copy(pos);
      mesh.scale.set(p.rx, 1, p.rz);
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    const rootGeo = new THREE.CylinderGeometry(0.24, 0.30, TRAIL_HALF_WIDTH * 1.9, 6);
    rootGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < features.roots.length; i++) {
      const r = features.roots[i];
      const pos = this._pointAt(lap, r.s, 0, 0.1);
      const mesh = new THREE.Mesh(rootGeo, rootMat);
      mesh.position.copy(pos);
      mesh.rotation.y = (hash(r.s) - 0.5) * 0.25;
      mesh.castShadow = true;
      group.add(mesh);
    }

    // 3. Elevated rustic wooden plank bridges & stream glow (Autumn Canyon!)
    const streamMat = new THREE.MeshStandardMaterial({
      color: 0x5aa6c4,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.82
    });
    for (let i = 0; i < features.bridges.length; i++) {
      const br = features.bridges[i];
      const segs = 18;
      const bw = TRAIL_HALF_WIDTH * 1.38;
      for (let k = 0; k < segs; k++) {
        const u0 = k / segs;
        const u1 = (k + 1) / segs;
        const sm = lerp(br.s1, br.s2, (u0 + u1) * 0.5);
        const um = (u0 + u1) * 0.5;
        const by = lerp(br.y1, br.y2, um) + Math.sin(um * Math.PI) * br.arch;
        const frame = this._frameAt(lap, sm);

        const deckLen = (br.s2 - br.s1) / segs + 0.35;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.42, deckLen), woodMat);
        deck.position.set(frame.x, by - 0.18, frame.z);
        deck.rotation.order = 'YXZ';
        deck.rotation.y = Math.atan2(-frame.fwd.x, -frame.fwd.z);
        const dy = (lerp(br.y1, br.y2, u1) + Math.sin(u1 * Math.PI) * br.arch) - (lerp(br.y1, br.y2, u0) + Math.sin(u0 * Math.PI) * br.arch);
        deck.rotation.x = Math.atan2(dy, deckLen);
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);

        // Side wooden rails every few planks
        if (k % 2 === 0) {
          [-bw * 0.48, bw * 0.48].forEach((side) => {
            const railPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.3, 0.24), postMat);
            railPost.position.set(frame.x + frame.right.x * side, by + 0.6, frame.z + frame.right.z * side);
            group.add(railPost);
          });
        }
      }

      // Sparkling canyon stream beneath the bridge
      const midF = this._frameAt(lap, (br.s1 + br.s2) * 0.5);
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), streamMat);
      stream.rotation.x = -Math.PI / 2;
      stream.position.set(midF.x, Math.min(br.y1, br.y2) - 3.0, midF.z);
      group.add(stream);
    }

    // 4. Autumn wooden jump ramps
    for (let i = 0; i < features.ramps.length; i++) {
      const r = features.ramps[i];
      const steps = 6;
      const segL = (r.s2 - r.s1) / steps;
      for (let k = 0; k < steps; k++) {
        const u = (k + 0.5) / steps;
        const sm = lerp(r.s1, r.s2, u);
        const f = this._frameAt(lap, sm);
        const h = Math.pow(u, 1.35) * r.h;
        const box = new THREE.Mesh(new THREE.BoxGeometry(r.w, h + 0.4, segL + 0.2), woodMat);
        box.position.set(f.x + f.right.x * r.lat, f.y + h * 0.5 - 0.1, f.z + f.right.z * r.lat);
        box.rotation.y = Math.atan2(-f.fwd.x, -f.fwd.z);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);
      }
    }

    // 5. Biome Trees (Snowy pines, misty dark evergreens, golden autumn birches & cedars!)
    this._buildTrees(group, lap);

    // 6. Distant Open Plains Wind Turbines
    this._buildWindmills(group, lap);

    // 7. Exposed cliff rocks on Snowy Cliff & Rainy Forest shoulders
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const snowRockMat = new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.65 });
    const mossRockMat = new THREE.MeshStandardMaterial({ color: 0x2f3b32, roughness: 0.48 });
    for (let ls = 25; ls < SEGMENT_LEN * 2; ls += 30) {
      const inRain = ls > SEGMENT_LEN;
      const side = hash(ls * 1.1 + lap) > 0.5 ? -1 : 1;
      const lat = side * (TRAIL_HALF_WIDTH + 3.5 + hash(ls * 2.3) * 14);
      const pos = this._pointAt(lap, ls, lat, side < 0 ? 1.8 : -0.6);
      const rMesh = new THREE.Mesh(rockGeo, inRain ? mossRockMat : snowRockMat);
      rMesh.position.copy(pos);
      const sc = 1.2 + hash(ls * 3.7) * 2.6;
      rMesh.scale.set(sc * 1.3, sc * 0.85, sc);
      rMesh.rotation.set(hash(ls), hash(ls * 2), 0);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      group.add(rMesh);
    }

    // 8. Open Plains grass tufts & golden wildflowers
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x7ca63d, roughness: 0.9 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf4cf58, roughness: 0.85 });
    const tuftGeo = new THREE.ConeGeometry(0.45, 1.35, 5);
    for (let ls = SEGMENT_LEN * 2 + 12; ls < SEGMENT_LEN * 3 - 12; ls += 10) {
      const side = hash(ls * 2.1 + lap) > 0.5 ? 1 : -1;
      const lat = side * (TRAIL_HALF_WIDTH + 1.2 + hash(ls * 3.3 + lap) * 14);
      const pos = this._pointAt(lap, ls, lat, 0.45);
      const tuft = new THREE.Mesh(tuftGeo, hash(ls * 5.7) > 0.72 ? flowerMat : grassMat);
      tuft.position.copy(pos);
      const sc = 0.65 + hash(ls * 1.4) * 0.95;
      tuft.scale.set(sc, sc, sc);
      tuft.rotation.z = (hash(ls) - 0.5) * 0.25;
      group.add(tuft);
    }

    // 9. Autumn Canyon towering rim rock walls (distinct canyon corridor framing!)
    const canyonMat = new THREE.MeshStandardMaterial({ color: 0x8d5232, roughness: 0.88 });
    const blockGeo = new THREE.BoxGeometry(10, 22, 16);
    for (let ls = SEGMENT_LEN * 4 + 30; ls < SEGMENT_LEN * 5 - 30; ls += 44) {
      [-1, 1].forEach((side) => {
        const lat = side * (TRAIL_HALF_WIDTH + 22 + hash(ls + side * 7 + lap) * 16);
        const pos = this._pointAt(lap, ls, lat, 6 + hash(ls * 1.7 + side) * 8);
        const cliff = new THREE.Mesh(blockGeo, canyonMat);
        cliff.position.copy(pos);
        cliff.scale.set(1 + hash(ls) * 0.9, 0.8 + hash(ls * 2) * 1.1, 1 + hash(ls * 3) * 0.7);
        cliff.rotation.y = (hash(ls) - 0.5) * 0.5;
        group.add(cliff);
      });
    }

    // 10. Rainy Forest mossy fallen logs & Desert sandstone mesas
    const logMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.65 });
    const logGeo = new THREE.CylinderGeometry(0.45, 0.55, 7.5, 7);
    logGeo.rotateZ(Math.PI / 2);
    for (let ls = SEGMENT_LEN + 40; ls < SEGMENT_LEN * 2 - 40; ls += 68) {
      const side = hash(ls + lap * 3) > 0.5 ? -1 : 1;
      const pos = this._pointAt(lap, ls, side * (TRAIL_HALF_WIDTH + 5.2), 0.55);
      const log = new THREE.Mesh(logGeo, logMat);
      log.position.copy(pos);
      log.rotation.y = (hash(ls * 2) - 0.5) * 0.8;
      group.add(log);
    }

    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb86d36, roughness: 0.92 });
    const mesaGeo = new THREE.CylinderGeometry(18, 28, 34, 8);
    for (let ls = SEGMENT_LEN * 3 + 45; ls < SEGMENT_LEN * 4 - 45; ls += 110) {
      const side = hash(ls * 1.3 + lap) > 0.5 ? -1 : 1;
      const pos = this._pointAt(lap, ls, side * 56, 8);
      const mesa = new THREE.Mesh(mesaGeo, mesaMat);
      mesa.position.copy(pos);
      mesa.scale.set(1.2, 0.7 + hash(ls) * 0.8, 1.0);
      group.add(mesa);
    }

    // 11. Snowy Knife-Edge Ridge Slate Boulders & Valley Cloud-Sea Mist Banks (matches reference screenshots!)
    const ridgeRockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const ridgeRockMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.78 });
    for (let ls = 16; ls < SEGMENT_LEN - 10; ls += 14) {
      [-1, 1].forEach((side) => {
        const lat = side * (TRAIL_HALF_WIDTH + 1.0 + hash(ls * 2.1 + side + lap) * 4.5);
        const pos = this._pointAt(lap, ls, lat, -0.5 + hash(ls * 3.1 + side) * 1.4);
        const rk = new THREE.Mesh(ridgeRockGeo, ridgeRockMat);
        rk.position.copy(pos);
        const sc = 0.7 + hash(ls * 1.7 + side) * 1.8;
        rk.scale.set(sc * 1.2, sc * 0.85, sc * 1.3);
        rk.rotation.set(hash(ls), hash(ls * 2), hash(ls * 3));
        rk.castShadow = true;
        rk.receiveShadow = true;
        group.add(rk);
      });
    }

    const mistMat = new THREE.SpriteMaterial({
      map: this.textures.cloudPuff,
      color: 0xeef3f7,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    });
    for (let ls = 40; ls < SEGMENT_LEN - 20; ls += 38) {
      [-1, 1].forEach((side) => {
        const pos = this._pointAt(lap, ls, side * (26 + hash(ls + side) * 28), -12 - hash(ls * 2.4) * 14);
        const sp = new THREE.Sprite(mistMat);
        sp.position.copy(pos);
        const w = 52 + hash(ls * 1.9) * 34;
        sp.scale.set(w, w * 0.42, 1);
        group.add(sp);
      });
    }

    // 12. Rainy Forest Dense Lush Ferns lining both trail banks (matches screenshots 2 & 4!)
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.84, side: THREE.DoubleSide });
    const fernGeo = new THREE.ConeGeometry(0.65, 1.8, 4);
    for (let ls = SEGMENT_LEN + 8; ls < SEGMENT_LEN * 2 - 8; ls += 7) {
      [-1, 1].forEach((side) => {
        if (hash(ls * 1.5 + side + lap) < 0.28) return;
        const lat = side * (TRAIL_HALF_WIDTH - 0.3 + hash(ls * 2.8 + side) * 4.2);
        const pos = this._pointAt(lap, ls, lat, 0.35);
        for (let b = 0; b < 3; b++) {
          const fr = new THREE.Mesh(fernGeo, fernMat);
          fr.position.copy(pos);
          fr.rotation.x = Math.PI * 0.34;
          fr.rotation.z = side * 0.4 + (b - 1) * 0.9;
          fr.scale.set(0.7, 0.85 + hash(ls + b) * 0.5, 0.22);
          group.add(fr);
        }
      });
    }
  }

  _buildTrees(group, lap) {
    const trunkPineMat = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.92 });
    const trunkBirchMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.8 });
    const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0x355358, roughness: 0.85 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xeef6fc, roughness: 0.72 });
    const pineRainMat = new THREE.MeshStandardMaterial({ color: 0x1b3c31, roughness: 0.56 });
    const birchGoldMat = new THREE.MeshStandardMaterial({ color: 0xebb034, roughness: 0.78 });
    const birchRedMat = new THREE.MeshStandardMaterial({ color: 0xd45a2a, roughness: 0.78 });

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 5.2, 6);
    const cone1Geo = new THREE.ConeGeometry(2.8, 5.8, 7);
    const cone2Geo = new THREE.ConeGeometry(2.1, 5.0, 7);
    const capGeo = new THREE.ConeGeometry(1.55, 2.5, 7);
    const birchCrownGeo = new THREE.DodecahedronGeometry(2.8, 1);

    for (let ls = 20; ls < LAP_LEN - 20; ls += 16) {
      const seg = Math.floor(ls / SEGMENT_LEN);
      if (seg === 3) continue; // desert has no trees
      if (seg === 2 && hash(ls + lap) < 0.74) continue; // open plains sparse trees
      if (seg === 0 && hash(ls + lap) < 0.35) continue;

      const count = seg === 1 || seg === 4 ? 2 : 1;
      for (let t = 0; t < count; t++) {
        const side = (t === 0 ? -1 : 1) * (hash(ls * 1.9 + t) > 0.15 ? 1 : -1);
        const lat = side * (TRAIL_HALF_WIDTH + 4.8 + hash(ls * 3.1 + t * 7 + lap) * 26);
        const yOff = lat < -10 ? 3.0 + Math.abs(lat) * 0.14 : -Math.abs(lat) * 0.08;
        const pos = this._pointAt(lap, ls + hash(ls + t) * 10, lat, yOff);
        const sc = 0.85 + hash(ls * 2.7 + t * 5 + lap) * 1.35;

        const tree = new THREE.Group();
        tree.position.copy(pos);
        tree.scale.setScalar(sc);

        if (seg === 4 && hash(ls + t * 3 + lap) > 0.38) {
          // Golden / crimson autumn birch!
          const trk = new THREE.Mesh(trunkGeo, trunkBirchMat);
          trk.position.y = 2.6;
          tree.add(trk);
          const crown = new THREE.Mesh(birchCrownGeo, hash(ls * 4.1 + t) > 0.45 ? birchGoldMat : birchRedMat);
          crown.position.y = 6.8;
          crown.scale.set(1.15, 1.35, 1.0);
          crown.castShadow = true;
          tree.add(crown);
        } else {
          // Tall pine (snow-dusted on cliff, dark emerald in rainy forest, cedar in autumn)
          const trk = new THREE.Mesh(trunkGeo, trunkPineMat);
          trk.position.y = 2.4;
          tree.add(trk);
          const mat = seg === 0 ? pineSnowMat : seg === 4 ? birchRedMat : pineRainMat;
          const c1 = new THREE.Mesh(cone1Geo, mat);
          c1.position.y = 5.4;
          c1.castShadow = true;
          tree.add(c1);
          const c2 = new THREE.Mesh(cone2Geo, mat);
          c2.position.y = 8.4;
          c2.castShadow = true;
          tree.add(c2);
          if (seg === 0) {
            const cap = new THREE.Mesh(capGeo, snowCapMat);
            cap.position.y = 9.9;
            tree.add(cap);
          }
        }
        group.add(tree);
      }
    }
  }

  _buildWindmills(group, lap) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.45 });
    for (let i = 0; i < 6; i++) {
      const ls = SEGMENT_LEN * 2 + 80 + i * 90;
      const side = i % 2 === 0 ? -1 : 1;
      const pos = this._pointAt(lap, ls, side * 42, -2);
      const mill = new THREE.Group();
      mill.position.copy(pos);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 28, 6), poleMat);
      pole.position.y = 14;
      mill.add(pole);

      const hub = new THREE.Group();
      hub.position.set(0, 28, 0.9);
      hub.userData.isWindmillHub = true;
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.7, 11.5, 0.2), poleMat);
        blade.position.y = 5.75;
        const holder = new THREE.Group();
        holder.rotation.z = (b * Math.PI * 2) / 3;
        holder.add(blade);
        hub.add(holder);
      }
      mill.add(hub);
      group.add(mill);
    }
  }

  _buildArches(group, lap) {
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodMap, roughness: 0.8 });

    if (lap === 0) {
      // Trailhead Start Arch right in front of the starting lineup!
      const sf = this._frameAt(0, 14);
      const arch = this._makeTimberArch(woodMat, 'CRESTLINE', false);
      arch.position.set(sf.x, sf.y, sf.z);
      arch.rotation.y = Math.atan2(-sf.fwd.x, -sf.fwd.z);
      group.add(arch);
    }

    if (this.mode === 'normal' && lap === 0) {
      // Normal Mode Finish Line Arch with Checkered Banner!
      const ff = this._frameAt(0, LAP_LEN - 45);
      const arch = this._makeTimberArch(woodMat, 'FINISH', true);
      arch.position.set(ff.x, ff.y, ff.z);
      arch.rotation.y = Math.atan2(-ff.fwd.x, -ff.fwd.z);
      group.add(arch);
    }

    if (this.mode === 'infinite' && lap >= 1) {
      // Infinite Mode Glowing Cyan LAP Checkpoint Arch!
      const lf = this._frameAt(lap, 0);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x5ce1e6, transparent: true, opacity: 0.85 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(TRAIL_HALF_WIDTH + 1.2, 0.34, 10, 32, Math.PI), ringMat);
      ring.position.set(lf.x, lf.y + 0.1, lf.z);
      ring.rotation.y = Math.atan2(-lf.fwd.x, -lf.fwd.z);
      group.add(ring);

      // Subtle glowing vertical label sprite
      const labelTex = this._makeLabelTexture(`LAP ${lap + 1}`, '#5ce1e6');
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthWrite: false }));
      sp.position.set(lf.x, lf.y + 8.6, lf.z);
      sp.scale.set(6.5, 2.2, 1);
      group.add(sp);
    }
  }

  _makeTimberArch(woodMat, label, checkered) {
    const g = new THREE.Group();
    const span = TRAIL_HALF_WIDTH + 1.4;
    [-span, span].forEach((x) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7.6, 8), woodMat);
      post.position.set(x, 3.8, 0);
      post.castShadow = true;
      g.add(post);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.4, 0.65, 0.6), woodMat);
    beam.position.set(0, 7.2, 0);
    beam.castShadow = true;
    g.add(beam);

    const bannerMat = checkered
      ? new THREE.MeshStandardMaterial({ map: this.textures.checkerMap, roughness: 0.6 })
      : new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.75 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 1.65, 1.3, 0.14), bannerMat);
    banner.position.set(0, 6.2, 0.1);
    g.add(banner);

    const lTex = this._makeLabelTexture(label, checkered ? '#fbbf24' : '#ffffff');
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lTex, transparent: true }));
    sp.position.set(0, 8.3, 0);
    sp.scale.set(5.8, 1.8, 1);
    g.add(sp);

    return g;
  }

  _makeLabelTexture(text, color) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 80;
    const ctx = c.getContext('2d');
    ctx.font = '900 44px Inter, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 42);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _frameAt(lap, localS) {
    return this.sampleFrame(lap * LAP_LEN + localS);
  }

  _pointAt(lap, localS, lat, yOff = 0) {
    return this.getWorldPos(lap * LAP_LEN + localS, lat, yOff);
  }

  animateWindmills(dt, biomeRoughness) {
    for (const chunk of this.chunks.values()) {
      if (chunk.terrainMat && biomeRoughness !== undefined) {
        chunk.terrainMat.roughness = biomeRoughness;
      }
      chunk.group.traverse((obj) => {
        if (obj.userData && obj.userData.isWindmillHub) {
          obj.rotation.z -= dt * 0.9;
        }
      });
    }
  }
}
