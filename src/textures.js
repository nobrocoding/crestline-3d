// Crestline 3D — Procedural PBR Canvas Textures (no external image downloads needed)
import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { c, ctx: c.getContext('2d') };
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
  // 1. Neutral multi-surface trail detail map (multiplies cleanly with vertex biome colors!)
  // Features sculpted dual tire ruts, rocky speckles, and shoulder roughness breakup
  const { c: tc, ctx: tctx } = makeCanvas(512);
  tctx.fillStyle = '#dcdcdc';
  tctx.fillRect(0, 0, 512, 512);

  // Subtle shoulder darkening
  const shGrad = tctx.createLinearGradient(0, 0, 512, 0);
  shGrad.addColorStop(0.0, 'rgba(90,90,90,0.45)');
  shGrad.addColorStop(0.16, 'rgba(255,255,255,0.0)');
  shGrad.addColorStop(0.84, 'rgba(255,255,255,0.0)');
  shGrad.addColorStop(1.0, 'rgba(90,90,90,0.45)');
  tctx.fillStyle = shGrad;
  tctx.fillRect(0, 0, 512, 512);

  // Dual bike tire rut tracks running down the trail center
  [185, 256, 326].forEach((rx, idx) => {
    const rw = idx === 1 ? 26 : 18;
    const g = tctx.createLinearGradient(rx - rw, 0, rx + rw, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, idx === 1 ? 'rgba(130,130,130,0.28)' : 'rgba(110,110,110,0.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = g;
    tctx.fillRect(rx - rw, 0, rw * 2, 512);
  });

  // Gravel / snow / sand micro speckles
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 165 + Math.floor(Math.random() * 88);
    const sz = 1 + Math.random() * 2.6;
    tctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    tctx.fillRect(x, y, sz, sz * (1 + Math.random() * 1.4));
  }

  // 2. Trail bump map (gives ruts & surface grain crisp sunlit shadows!)
  const { c: bc, ctx: bctx } = makeCanvas(512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    // Wind ripples / micro ridges
    bctx.fillStyle = `rgba(210,210,210,${0.05 + Math.random() * 0.08})`;
    bctx.fillRect(0, y, 512, 3);
  }
  [185, 256, 326].forEach((rx) => {
    bctx.fillStyle = 'rgba(40,40,40,0.4)';
    bctx.fillRect(rx - 12, 0, 24, 512);
  });
  for (let i = 0; i < 3600; i++) {
    const v = Math.floor(Math.random() * 255);
    bctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    bctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  // 3. Weathered wooden plank texture for Autumn Canyon bridge & ramps
  const { c: wc, ctx: wctx } = makeCanvas(256);
  wctx.fillStyle = '#8f5f39';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shade = 128 + Math.floor(Math.random() * 34);
    wctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.67)}, ${Math.floor(shade * 0.42)})`;
    wctx.fillRect(0, y + 2, 256, 28);
    wctx.fillStyle = '#3d2515';
    wctx.fillRect(0, y, 256, 3);
    for (let g = 0; g < 18; g++) {
      wctx.fillStyle = `rgba(50,30,14,${0.08 + Math.random() * 0.14})`;
      wctx.fillRect(0, y + 3 + Math.random() * 25, 256, 1.5);
    }
  }

  // 4. Soft Volumetric Cloud Puff Sprite
  const { c: cc, ctx: cctx } = makeCanvas(256);
  cctx.clearRect(0, 0, 256, 256);
  const blobs = [
    [128, 128, 86],
    [82, 140, 62],
    [176, 142, 64],
    [106, 98, 56],
    [154, 102, 54],
    [56, 154, 42],
    [200, 156, 40]
  ];
  blobs.forEach(([bx, by, br]) => {
    const gr = cctx.createRadialGradient(bx, by - br * 0.18, br * 0.08, bx, by, br);
    gr.addColorStop(0, 'rgba(255,255,255,0.72)');
    gr.addColorStop(0.55, 'rgba(240,244,248,0.34)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    cctx.fillStyle = gr;
    cctx.beginPath();
    cctx.arc(bx, by, br, 0, Math.PI * 2);
    cctx.fill();
  });

  // 5. Checkered Finish Banner
  const { c: fc, ctx: fctx } = makeCanvas(256);
  const cell = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      fctx.fillStyle = (x + y) % 2 === 0 ? '#f7f9fc' : '#1b2229';
      fctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  return {
    trailMap: finalizeTexture(tc, 1, 1, true),
    trailBump: finalizeTexture(bc, 1, 1, false),
    woodMap: finalizeTexture(wc, 1, 6, true),
    cloudPuff: new THREE.CanvasTexture(cc),
    checkerMap: finalizeTexture(fc, 3, 1, true)
  };
}
