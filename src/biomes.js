// Crestline 3D — 5-Biome Definitions & Smooth Interpolation

export const SEGMENT_LEN = 600; // world units per biome
export const LAP_LEN = SEGMENT_LEN * 5; // 3000 world units per lap (~1500m)
export const TRAIL_HALF_WIDTH = 5.4;
export const UNITS_TO_METERS = 0.5;

export const BIOMES = [
  {
    id: 'snow',
    name: 'SNOWY CLIFF',
    barColor: '#d9ebf7',
    skyTop: [0.34, 0.55, 0.78],
    skyMid: [0.68, 0.82, 0.93],
    skyBot: [0.95, 0.92, 0.89],
    fogColor: [0.78, 0.86, 0.93],
    fogDensity: 0.0036,
    sunColor: [1.0, 0.95, 0.88],
    sunIntensity: 2.35,
    hemiSky: [0.74, 0.86, 0.98],
    hemiGround: [0.35, 0.42, 0.52],
    cloudLit: [1.0, 0.98, 0.94],
    cloudShadow: [0.62, 0.72, 0.84],
    trailColor: [0.91, 0.95, 0.99],
    shoulderColor: [0.78, 0.86, 0.94],
    cliffColor: [0.27, 0.33, 0.40],
    roughness: 0.72,
    grip: 0.82,
    sandDrag: 0.0,
    tailWind: -1.6,
    tailLightGlow: 0.15,
    rainLens: 0.0
  },
  {
    id: 'rain',
    name: 'RAINY FOREST',
    barColor: '#3ca37c',
    skyTop: [0.14, 0.24, 0.28],
    skyMid: [0.26, 0.39, 0.42],
    skyBot: [0.42, 0.55, 0.55],
    fogColor: [0.25, 0.36, 0.37],
    fogDensity: 0.0072,
    sunColor: [0.72, 0.86, 0.90],
    sunIntensity: 1.05,
    hemiSky: [0.36, 0.52, 0.54],
    hemiGround: [0.14, 0.16, 0.13],
    cloudLit: [0.58, 0.67, 0.70],
    cloudShadow: [0.20, 0.28, 0.31],
    trailColor: [0.31, 0.23, 0.16],
    shoulderColor: [0.20, 0.29, 0.19],
    cliffColor: [0.16, 0.22, 0.19],
    roughness: 0.26, // glossy wet mud sheen!
    grip: 0.84,
    sandDrag: 0.0,
    tailWind: 0.4,
    tailLightGlow: 1.0,
    rainLens: 0.95
  },
  {
    id: 'plains',
    name: 'OPEN PLAINS',
    barColor: '#b7d452',
    skyTop: [0.24, 0.55, 0.84],
    skyMid: [0.64, 0.82, 0.88],
    skyBot: [0.97, 0.92, 0.75],
    fogColor: [0.76, 0.85, 0.80],
    fogDensity: 0.0022,
    sunColor: [1.0, 0.94, 0.78],
    sunIntensity: 2.5,
    hemiSky: [0.68, 0.84, 0.96],
    hemiGround: [0.38, 0.44, 0.20],
    cloudLit: [1.0, 0.99, 0.96],
    cloudShadow: [0.62, 0.71, 0.80],
    trailColor: [0.70, 0.58, 0.38],
    shoulderColor: [0.43, 0.60, 0.24],
    cliffColor: [0.44, 0.52, 0.28],
    roughness: 0.84,
    grip: 1.0,
    sandDrag: 0.0,
    tailWind: 5.5,
    tailLightGlow: 0.08,
    rainLens: 0.0
  },
  {
    id: 'desert',
    name: 'SAND DUNES',
    barColor: '#f0a642',
    skyTop: [0.16, 0.35, 0.68],
    skyMid: [0.86, 0.58, 0.36],
    skyBot: [0.99, 0.80, 0.52],
    fogColor: [0.92, 0.68, 0.42],
    fogDensity: 0.0031,
    sunColor: [1.0, 0.84, 0.56],
    sunIntensity: 2.75,
    hemiSky: [0.94, 0.76, 0.54],
    hemiGround: [0.58, 0.32, 0.14],
    cloudLit: [1.0, 0.86, 0.66],
    cloudShadow: [0.66, 0.44, 0.34],
    trailColor: [0.93, 0.71, 0.40],
    shoulderColor: [0.86, 0.58, 0.28],
    cliffColor: [0.68, 0.40, 0.18],
    roughness: 0.88,
    grip: 0.88,
    sandDrag: 0.32,
    tailWind: 1.4,
    tailLightGlow: 0.1,
    rainLens: 0.0
  },
  {
    id: 'autumn',
    name: 'AUTUMN CANYON',
    barColor: '#e87a38',
    skyTop: [0.52, 0.44, 0.38],
    skyMid: [0.92, 0.68, 0.40],
    skyBot: [0.99, 0.88, 0.64],
    fogColor: [0.86, 0.64, 0.42],
    fogDensity: 0.0038,
    sunColor: [1.0, 0.86, 0.62],
    sunIntensity: 2.45,
    hemiSky: [0.94, 0.78, 0.58],
    hemiGround: [0.42, 0.26, 0.14],
    cloudLit: [1.0, 0.88, 0.72],
    cloudShadow: [0.64, 0.46, 0.36],
    trailColor: [0.64, 0.44, 0.28],
    shoulderColor: [0.68, 0.36, 0.16],
    cliffColor: [0.42, 0.26, 0.17],
    roughness: 0.78,
    grip: 0.98,
    sandDrag: 0.0,
    tailWind: 1.8,
    tailLightGlow: 0.12,
    rainLens: 0.0
  }
];

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function getBiomeState(s, mode = 'normal') {
  const cs = mode === 'normal' ? clamp(s, 0, LAP_LEN - 0.01) : ((s % LAP_LEN) + LAP_LEN) % LAP_LEN;
  const pos = cs / SEGMENT_LEN;
  const idx = Math.floor(pos) % 5;
  const frac = pos - Math.floor(pos);
  const blendStart = 0.76;
  let nextIdx = (idx + 1) % 5;
  if (mode === 'normal' && idx === 4) nextIdx = 4;
  const t = frac > blendStart ? smoothstep((frac - blendStart) / (1 - blendStart)) : 0;

  const a = BIOMES[idx];
  const b = BIOMES[nextIdx];
  const weights = [0, 0, 0, 0, 0];
  weights[idx] += 1 - t;
  weights[nextIdx] += t;

  return {
    idx,
    nextIdx,
    t,
    weights,
    id: t > 0.5 ? b.id : a.id,
    name: t > 0.5 ? b.name : a.name,
    skyTop: lerp3(a.skyTop, b.skyTop, t),
    skyMid: lerp3(a.skyMid, b.skyMid, t),
    skyBot: lerp3(a.skyBot, b.skyBot, t),
    fogColor: lerp3(a.fogColor, b.fogColor, t),
    fogDensity: lerp(a.fogDensity, b.fogDensity, t),
    sunColor: lerp3(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    hemiSky: lerp3(a.hemiSky, b.hemiSky, t),
    hemiGround: lerp3(a.hemiGround, b.hemiGround, t),
    cloudLit: lerp3(a.cloudLit, b.cloudLit, t),
    cloudShadow: lerp3(a.cloudShadow, b.cloudShadow, t),
    roughness: lerp(a.roughness, b.roughness, t),
    grip: lerp(a.grip, b.grip, t),
    sandDrag: lerp(a.sandDrag, b.sandDrag, t),
    tailWind: lerp(a.tailWind, b.tailWind, t),
    tailLightGlow: lerp(a.tailLightGlow, b.tailLightGlow, t),
    rainLens: lerp(a.rainLens, b.rainLens, t)
  };
}
