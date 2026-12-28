// Crestline 3D — Seamless Multi-Octave FBM Procedural Noise, Tangent-Space Normal Maps & Roughness Maps
import * as THREE from '../vendor/three.module.min.js';

function hash2(ix, iy, period) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Seamless tileable 2D value noise over [0, period) */
function tileNoise(u, v, period) {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);

  const n00 = hash2(x0, y0, period);
  const n10 = hash2(x0 + 1, y0, period);
  const n01 = hash2(x0, y0 + 1, period);
  const n11 = hash2(x0 + 1, y0 + 1, period);

  const nx0 = n00 + (n10 - n00) * fx;
  const nx1 = n01 + (n11 - n01) * fx;
  return nx0 + (nx1 - nx0) * fy;
}

/** Seamless multi-octave Fractional Brownian Motion (FBM) noise in [0, 1] */
function fbm(u, v, basePeriod = 4, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, p) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/** Converts a seamless float heightfield [size*size] into a crisp OpenGL tangent-space Normal Map canvas */
function heightToNormalCanvas(height, size, strength = 2.8) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel gradient (seamless wrap around edges!)
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y),                        mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      d[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Multi-radius seamless crevice Ambient Occlusion map derived from float heightfield */
function heightToAOCanvas(height, size, strength = 2.5) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  const radii = [2, 6, 14];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = at(x, y);
      let ao = 1.0;
      for (let i = 0; i < radii.length; i++) {
        const r = radii[i];
        const avg = (
          at(x + r, y) + at(x - r, y) +
          at(x, y + r) + at(x, y - r) +
          at(x + r, y + r) + at(x - r, y - r) +
          at(x + r, y - r) + at(x - r, y + r)
        ) * 0.125;
        const occ = Math.max(0, Math.min(1, (avg - h) * strength));
        ao -= occ * 0.30;
      }
      const v = Math.round(Math.max(0.28, Math.min(1.0, ao)) * 255);
      const idx = (y * size + x) * 4;
      d[idx + 0] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createTextures() {
  const SIZE = 256;

  // 1. Multi-Octave FBM Heightfield for Trail (sculpted ruts + wind ripples + gravel/mud breakup!)
  const trailH = new Float32Array(SIZE * SIZE);
  const tc = document.createElement('canvas');
  tc.width = SIZE; tc.height = SIZE;
  const tctx = tc.getContext('2d');
  const tImg = tctx.createImageData(SIZE, SIZE);

  const rc = document.createElement('canvas');
  rc.width = SIZE; rc.height = SIZE;
  const rctx = rc.getContext('2d');
  const rImg = rctx.createImageData(SIZE, SIZE);

  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      // Domain-warped FBM for organic natural rock, snow drift & mud flow!
      const warpU = u + (fbm(u, v, 4, 3) - 0.5) * 0.08;
      const warpV = v + (fbm(u + 0.37, v + 0.61, 4, 3) - 0.5) * 0.08;
      const nBase = fbm(warpU, warpV, 4, 5);
      const nFine = fbm(u, v, 16, 3);
      const ripples = Math.sin((v * 10 + nBase * 2.4) * Math.PI * 2) * 0.06;

      // Sculpted bicycle tire ruts running down the trail!
      const rut1 = Math.exp(-Math.pow((u - 0.36) / 0.055, 2)) * 0.22;
      const rut2 = Math.exp(-Math.pow((u - 0.64) / 0.055, 2)) * 0.20;
      const shoulder = Math.pow(Math.max(0, Math.abs(u - 0.5) - 0.28) / 0.22, 1.5) * 0.16;

      const h = nBase * 0.65 + nFine * 0.28 + ripples - rut1 - rut2 + shoulder;
      trailH[y * SIZE + x] = h;

      // Neutral Albedo modulated cleanly with vertex biome colors (crevice AO inside ruts!)
      const ao = Math.max(0.56, Math.min(1.0, 0.72 + h * 0.38 - (rut1 + rut2) * 0.45));
      const shade = Math.round(ao * 245);
      const idx = (y * SIZE + x) * 4;
      tImg.data[idx + 0] = shade;
      tImg.data[idx + 1] = shade;
      tImg.data[idx + 2] = shade;
      tImg.data[idx + 3] = 255;

      // Roughness Map (darker = glossier inside carved ruts/wet troughs!)
      const rough = Math.round(Math.max(0.18, Math.min(0.98, 0.78 - (rut1 + rut2) * 1.45 + (nFine - 0.5) * 0.22)) * 255);
      rImg.data[idx + 0] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  tctx.putImageData(tImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  const trailNormalCanvas = heightToNormalCanvas(trailH, SIZE, 3.4);
  const trailAOCanvas = heightToAOCanvas(trailH, SIZE, 2.8);

  // 2. Weathered Wooden Plank Albedo + FBM Grain Normal Map
  const woodH = new Float32Array(SIZE * SIZE);
  const wc = document.createElement('canvas');
  wc.width = SIZE; wc.height = SIZE;
  const wctx = wc.getContext('2d');
  const wImg = wctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE;
    const plankIdx = Math.floor(v * 8);
    const plankLocal = (v * 8) - plankIdx;
    const seam = plankLocal < 0.08 || plankLocal > 0.94 ? 0.0 : 1.0;
    const plankTone = 0.84 + hash2(plankIdx, 3, 16) * 0.28;
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const grain = fbm(u * 1.0, v * 4.0, 6, 4);
      const h = (grain * 0.55 + 0.35) * seam;
      woodH[y * SIZE + x] = h;
      const idx = (y * SIZE + x) * 4;
      const base = seam ? plankTone * (0.72 + grain * 0.42) : 0.28;
      wImg.data[idx + 0] = Math.round(Math.min(255, 168 * base));
      wImg.data[idx + 1] = Math.round(Math.min(255, 112 * base));
      wImg.data[idx + 2] = Math.round(Math.min(255, 68 * base));
      wImg.data[idx + 3] = 255;
    }
  }
  wctx.putImageData(wImg, 0, 0);
  const woodNormalCanvas = heightToNormalCanvas(woodH, SIZE, 3.0);
  const woodAOCanvas = heightToAOCanvas(woodH, SIZE, 2.6);
  const woodRoughCanvas = document.createElement('canvas');
  woodRoughCanvas.width = SIZE; woodRoughCanvas.height = SIZE;
  const wrCtx = woodRoughCanvas.getContext('2d');
  const wrImg = wrCtx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const rv = Math.round(Math.max(0.48, Math.min(0.96, 0.90 - woodH[i] * 0.28)) * 255);
    wrImg.data[i * 4 + 0] = rv;
    wrImg.data[i * 4 + 1] = rv;
    wrImg.data[i * 4 + 2] = rv;
    wrImg.data[i * 4 + 3] = 255;
  }
  wrCtx.putImageData(wrImg, 0, 0);

  // 3. Soft FBM-Shaped Volumetric Cloud Puff Sprite
  const cc = document.createElement('canvas');
  cc.width = 256; cc.height = 256;
  const cctx = cc.getContext('2d');
  const cImg = cctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (x - 128) / 112;
      const dy = (y - 128) / 92;
      const dist = Math.hypot(dx, dy);
      const n = fbm(x / 256, y / 256, 5, 4);
      const alpha = Math.max(0, Math.min(1, (1.0 - dist + (n - 0.45) * 0.65) * 1.25));
      const lit = Math.max(0.62, Math.min(1.0, 1.0 - (y / 256) * 0.34 + n * 0.16));
      const idx = (y * 256 + x) * 4;
      const c = Math.round(lit * 255);
      cImg.data[idx + 0] = c;
      cImg.data[idx + 1] = c;
      cImg.data[idx + 2] = c;
      cImg.data[idx + 3] = Math.round(alpha * alpha * 230);
    }
  }
  cctx.putImageData(cImg, 0, 0);

  // 4. Checkered Finish Banner
  const fc = document.createElement('canvas');
  fc.width = 256; fc.height = 256;
  const fctx = fc.getContext('2d');
  const cell = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      fctx.fillStyle = (x + y) % 2 === 0 ? '#f7f9fc' : '#1b2229';
      fctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  return {
    trailMap: finalizeTexture(tc, 1, 1, true),
    trailNormal: finalizeTexture(trailNormalCanvas, 1, 1, false),
    trailRoughness: finalizeTexture(rc, 1, 1, false),
    trailAO: finalizeTexture(trailAOCanvas, 1, 1, false),
    woodMap: finalizeTexture(wc, 1, 6, true),
    woodNormal: finalizeTexture(woodNormalCanvas, 1, 6, false),
    woodRoughness: finalizeTexture(woodRoughCanvas, 1, 6, false),
    woodAO: finalizeTexture(woodAOCanvas, 1, 6, false),
    cloudPuff: new THREE.CanvasTexture(cc),
    checkerMap: finalizeTexture(fc, 3, 1, true)
  };
}
