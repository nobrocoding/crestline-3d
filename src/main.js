// Crestline 3D — Main Game Loop, Physics, AI Pack, Gamepad/Touch Controls & HUD
import * as THREE from '../vendor/three.module.min.js';
import {
  BIOMES,
  LAP_LEN,
  TRAIL_HALF_WIDTH,
  UNITS_TO_METERS,
  clamp,
  lerp,
  getBiomeState
} from './biomes.js';
import { createTextures } from './textures.js';
import { TrackSystem } from './track.js';
import { RIDER_CONFIGS, createCyclistMesh, createGhostMesh } from './models.js';
import { createHelmetCockpit } from './cockpit.js';
import { Atmosphere } from './atmosphere.js';
import { ChaseCamera } from './camera.js';
import { SoundEngine } from './audio.js';

// DOM Elements
const canvas = document.getElementById('gameCanvas');
const elevCanvas = document.getElementById('elevCanvas');
const elevCtx = elevCanvas.getContext('2d');
const rainLensEl = document.getElementById('rainLens');
const mudLensEl = document.getElementById('mudLens');
const speedVignetteEl = document.getElementById('speedVignette');

const titleOverlay = document.getElementById('titleOverlay');
const hud = document.getElementById('hud');
const touchControls = document.getElementById('touchControls');
const pauseOverlay = document.getElementById('pauseOverlay');
const resultOverlay = document.getElementById('resultOverlay');

const timerValueEl = document.getElementById('timerValue');
const ghostDeltaEl = document.getElementById('ghostDelta');
const posRankEl = document.getElementById('posRank');
const compassStripEl = document.getElementById('compassStrip');
const biomeChipEl = document.getElementById('biomeChip');
const lapChipEl = document.getElementById('lapChip');
const flowToastEl = document.getElementById('flowToast');
const draftToastEl = document.getElementById('draftToast');
const distPillEl = document.getElementById('distPill');
const speedValueEl = document.getElementById('speedValue');
const hrValueEl = document.getElementById('hrValue');
const staminaFillEl = document.getElementById('staminaFill');
const hudHintEl = document.getElementById('hudHint');

const btnNormal = document.getElementById('btnNormal');
const btnInfinite = document.getElementById('btnInfinite');
const bestRecordsEl = document.getElementById('bestRecords');
const countdownOverlayEl = document.getElementById('countdownOverlay');
const countdownTextEl = document.getElementById('countdownText');
const btnCam = document.getElementById('btnCam');
const btnQuality = document.getElementById('btnQuality');
const btnMusic = document.getElementById('btnMusic');
const btnMute = document.getElementById('btnMute');
const volSlider = document.getElementById('volSlider');
const volPct = document.getElementById('volPct');
const btnPause = document.getElementById('btnPause');
const btnResume = document.getElementById('btnResume');
const btnRestartPause = document.getElementById('btnRestartPause');
const btnMenuPause = document.getElementById('btnMenuPause');
const btnPlayAgain = document.getElementById('btnPlayAgain');
const btnSwitchMode = document.getElementById('btnSwitchMode');
const btnMenuResult = document.getElementById('btnMenuResult');

// Three.js Setup (ACES Filmic console tone mapping + mobile-adaptive pixel ratio & safe fallback)
const isMobile = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
} catch (err) {
  document.body.innerHTML = `<div style="padding:32px;color:#fff;font-family:sans-serif;background:#101820;height:100vh"><h2>WebGL Unavailable</h2><p>${String(err)}</p></div>`;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const fog = new THREE.FogExp2(0xc8dce8, 0.0036);
scene.fog = fog;

const threeCam = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.08, 620);
const chaseCam = new ChaseCamera(threeCam);
const helmetCockpit = createHelmetCockpit();
threeCam.add(helmetCockpit.root);
scene.add(threeCam);

// Lighting
const hemiLight = new THREE.HemisphereLight(0xc2dcf8, 0x5c6e80, 1.05);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff2de, 2.3);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 180;
dirLight.shadow.camera.left = -46;
dirLight.shadow.camera.right = 46;
dirLight.shadow.camera.top = 46;
dirLight.shadow.camera.bottom = -46;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);
scene.add(dirLight.target);

// Core Systems
const textures = createTextures();
const track = new TrackSystem(scene, textures, 'normal');
const atmosphere = new Atmosphere(scene, textures);
const audio = new SoundEngine();

// Real-time PMREM Environment Reflection Map (safe try/catch so older WebGL/Android GPUs never fail!)
let pmrem = null;
try { pmrem = new THREE.PMREMGenerator(renderer); } catch (_) { pmrem = null; }
let envRT = null;
let lastEnvBiome = '';
function refreshEnvReflections(biome) {
  if (!pmrem || (biome.id === lastEnvBiome && envRT)) return;
  try {
    lastEnvBiome = biome.id;
    const envScene = new THREE.Scene();
    const top = new THREE.Color(...biome.skyTop);
    const bot = new THREE.Color(...biome.skyBot);
    envScene.background = bot.clone().lerp(top, 0.45);
    const sunBall = new THREE.Mesh(
      new THREE.SphereGeometry(2.5, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...biome.sunColor).multiplyScalar(biome.id === 'rain' ? 1.4 : 4.2) })
    );
    sunBall.position.set(14, 12, -24);
    envScene.add(sunBall);
    const nextRT = pmrem.fromScene(envScene, 0.04);
    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = envRT.texture;
  } catch (_) {
    pmrem = null;
  }
}
refreshEnvReflections(getBiomeState(0, 'normal'));

// Glowing Pink/Red Target Ghost Rider (races ahead along the exact mountain line!)
const ghostMesh = createGhostMesh();
scene.add(ghostMesh.root);
let ghostS = 14;
let ghostLat = 0;
let mudOnLens = 0;
let heartRate = 128;

// Input State
const input = { pedal: false, brake: false, left: false, right: false, hop: false };
let hopQueued = false;

// Game State
let phase = 'title'; // 'title' | 'playing' | 'paused' | 'finished' | 'crashed'
let mode = 'normal';
let riders = [];
let simTime = 0;
let raceTime = 0;
let currentLap = 1;
let topSpeedKmh = 0;
let flowCount = 0;
let flowToastTimer = 0;
let hintTimer = 0;
let countdownTimer = 0;
let lastCountShown = '';
let highQuality = !isMobile;
let lastTs = 0;

// Build 4 Riders
function initRiders() {
  riders.forEach((r) => scene.remove(r.mesh.root));
  riders = RIDER_CONFIGS.map((cfg, i) => {
    const mesh = createCyclistMesh(cfg);
    scene.add(mesh.root);
    const startS = cfg.isPlayer ? 4 : 4 + (i % 2 === 0 ? 0.5 : 0.2);
    const startLat = cfg.isPlayer ? 0 : i === 1 ? -2.8 : i === 2 ? 2.4 : 4.1;
    const surf = track.getRideSurface(startS, startLat);
    return {
      cfg,
      mesh,
      s: startS,
      lat: startLat,
      y: surf.y,
      speed: 0,
      vy: 0,
      latVel: 0,
      grounded: true,
      surface: surf.surface,
      stamina: 100,
      flowTimer: 0,
      drafting: false,
      crashed: false,
      celebrating: false,
      airLean: 0,
      airTime: 0,
      suspDip: 0,
      wheelSpin: 0,
      pedalPhase: i * 1.1,
      hopCd: 0,
      rootCd: 0,
      lastLap: 0,
      pos: new THREE.Vector3(),
      yaw: 0,
      slope: 0
    };
  });
  syncRiderTransforms(0.016, 0, true);
}

function refreshBestRecords() {
  const bestTime = localStorage.getItem('crestline3d_best_time');
  const bestDist = localStorage.getItem('crestline3d_best_dist');
  const parts = [];
  if (bestTime) parts.push(`Best Race: ${formatTime(Number(bestTime))}`);
  if (bestDist) parts.push(`Best Infinite: ${bestDist} m`);
  if (parts.length > 0) {
    bestRecordsEl.textContent = parts.join('   ·   ');
    bestRecordsEl.classList.remove('hidden');
  } else {
    bestRecordsEl.classList.add('hidden');
  }
}

function showTitle() {
  phase = 'title';
  mode = 'normal';
  track.setMode('normal');
  initRiders();
  const p = riders[0];
  chaseCam.snap(p.pos, p.yaw);
  refreshBestRecords();

  titleOverlay.classList.remove('hidden');
  hud.classList.add('hidden');
  countdownOverlayEl.classList.add('hidden');
  touchControls.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  rainLensEl.style.opacity = '0';
  mudLensEl.style.opacity = '0';
  helmetCockpit.root.visible = false;
  ghostMesh.root.visible = false;
}

function startGame(selectedMode) {
  audio.unlock();
  mode = selectedMode;
  phase = 'countdown';
  countdownTimer = 2.6;
  lastCountShown = '';
  raceTime = 0;
  currentLap = 1;
  topSpeedKmh = 0;
  flowCount = 0;
  flowToastTimer = 0;
  hintTimer = 7.5;
  ghostS = 12;
  ghostLat = 0;
  mudOnLens = 0;
  heartRate = 128;
  track.setMode(mode);
  initRiders();
  ghostMesh.root.visible = true;

  const p = riders[0];
  chaseCam.snap(p.pos, p.yaw);

  titleOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  countdownOverlayEl.classList.remove('hidden');
  hud.classList.remove('hidden');
  hudHintEl.classList.remove('fade-out');
  lapChipEl.classList.toggle('hidden', mode !== 'infinite');
  lapChipEl.textContent = 'LAP 1';
  touchControls.classList.toggle('hidden', !isMobile);
}

function togglePause() {
  if (phase === 'playing') {
    phase = 'paused';
    pauseOverlay.classList.remove('hidden');
  } else if (phase === 'paused') {
    phase = 'playing';
    pauseOverlay.classList.add('hidden');
    lastTs = performance.now();
  }
}

function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && pads[0];
  if (!gp) return null;
  const dead = (v) => (Math.abs(v) > 0.14 ? v : 0);
  return {
    steer: dead(gp.axes[0] || 0),
    pedal: gp.buttons[7]?.value > 0.2 || gp.buttons[0]?.pressed, // RT or A
    brake: gp.buttons[6]?.value > 0.2 || gp.buttons[1]?.pressed, // LT or B
    hop: gp.buttons[2]?.pressed || gp.buttons[0]?.pressed // X or A
  };
}

function getRank(target) {
  let rank = 1;
  for (let i = 0; i < riders.length; i++) {
    if (riders[i] !== target && riders[i].s > target.s) rank++;
  }
  return rank;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function finishRun(outcome) {
  phase = outcome;
  const p = riders[0];
  const rank = getRank(p);
  const distM = Math.max(0, Math.round((p.s - 4) * UNITS_TO_METERS));

  const badge = document.getElementById('resultBadge');
  const title = document.getElementById('resultTitle');
  const sub = document.getElementById('resultSub');
  const extraLabel = document.getElementById('statExtraLabel');
  const extraVal = document.getElementById('statExtra');

  document.getElementById('statPos').textContent = `${rank}/4`;
  document.getElementById('statTime').textContent = formatTime(raceTime);
  document.getElementById('statDist').textContent = `${distM} m`;
  document.getElementById('statTop').textContent = `${Math.round(topSpeedKmh)} km/h`;
  document.getElementById('statFlow').textContent = `${flowCount}`;

  if (outcome === 'finished') {
    const prevTime = Number(localStorage.getItem('crestline3d_best_time') || 0);
    if (!prevTime || raceTime < prevTime) localStorage.setItem('crestline3d_best_time', String(Math.round(raceTime)));
    const ord = rank === 1 ? '1st' : rank === 2 ? '2nd' : rank === 3 ? '3rd' : '4th';
    badge.textContent = 'FINISH LINE';
    badge.className = 'result-badge win';
    title.textContent = `${ord} Place!`;
    sub.textContent = rank === 1
      ? 'You conquered every biome from snowy peak to autumn canyon!'
      : 'Clean ride with zero crashes across all 5 biomes!';
    extraLabel.textContent = 'MODE';
    extraVal.textContent = 'Normal';
    btnPlayAgain.textContent = 'RACE AGAIN';
    btnSwitchMode.textContent = 'TRY INFINITE LOOP';
    audio.playWin();
  } else {
    badge.textContent = 'CRASHED';
    badge.className = 'result-badge crash';
    if (mode === 'infinite') {
      const prevBest = Number(localStorage.getItem('crestline3d_best_dist') || 0);
      const best = Math.max(prevBest, distM);
      localStorage.setItem('crestline3d_best_dist', String(best));
      title.textContent = `Lap ${currentLap} Wipeout`;
      sub.textContent = `Best Infinite run: ${best} m. Keep your bike upright on big landings!`;
      extraLabel.textContent = 'LAPS';
      extraVal.textContent = `${currentLap}`;
      btnSwitchMode.textContent = 'TRY NORMAL RACE';
    } else {
      title.textContent = 'Hard Landing!';
      sub.textContent = 'Balance mid-air with A/D (or ←/→) before touching down.';
      extraLabel.textContent = 'PROGRESS';
      extraVal.textContent = `${clamp(Math.round((p.s / LAP_LEN) * 100), 0, 99)}%`;
      btnSwitchMode.textContent = 'TRY INFINITE LOOP';
    }
    btnPlayAgain.textContent = 'RETRY';
  }
  resultOverlay.classList.remove('hidden');
}

function updateRider(r, dt, gp) {
  const biome = getBiomeState(r.s, mode);
  const GRAVITY = 28;
  const prevY = r.y;

  r.flowTimer = Math.max(0, r.flowTimer - dt);
  r.hopCd = Math.max(0, r.hopCd - dt);
  r.rootCd = Math.max(0, r.rootCd - dt);

  let pedal = false;
  let brake = false;
  let steer = 0;
  let wantHop = false;

  if (r.cfg.isPlayer && !r.crashed) {
    pedal = input.pedal || (gp ? gp.pedal : false);
    brake = input.brake || (gp ? gp.brake : false);
    steer = (input.right ? 1 : 0) - (input.left ? 1 : 0) + (gp ? gp.steer : 0);
    steer = clamp(steer, -1, 1);
    wantHop = hopQueued || (gp ? gp.hop : false);
    hopQueued = false;
  } else if (!r.cfg.isPlayer && !r.crashed) {
    // AI rival steering & biome strengths
    const player = riders[0];
    const diff = player.s - r.s;
    const rubber = clamp(diff / 95, -0.18, 0.24);
    const slope = track.getSlopeAngle(r.s);
    pedal = r.stamina > 12 || slope < -0.06;
    if (slope < -0.16 && r.speed > 26) pedal = false;
    const targetLat = Math.sin(simTime * 0.55 + r.cfg.jersey) * 2.3;
    steer = clamp((targetLat - r.lat) * 0.55, -0.65, 0.65);
    if (r.grounded && track.hitRoot(r.s + 4) && Math.random() < 0.04) wantHop = true;
    r._aiMul = (slope < 0 ? r.cfg.speedBias : r.cfg.climbSkill) + rubber;
  }

  const aiMul = r.cfg.isPlayer ? 1.0 : (r._aiMul || 1.0);
  const slope = track.getSlopeAngle(r.s);
  r.slope = slope;

  // Drafting check (behind another cyclist boosts speed & refills stamina!)
  r.drafting = false;
  if (r.grounded && r.speed > 9) {
    for (let i = 0; i < riders.length; i++) {
      const o = riders[i];
      if (o !== r && o.s > r.s + 1.8 && o.s < r.s + 14 && Math.abs(o.lat - r.lat) < 1.8) {
        r.drafting = true;
        break;
      }
    }
  }

  const surf = track.getRideSurface(r.s, r.lat, prevY);

  if (r.grounded) {
    // Hop / Bunny hop over roots & puddles!
    if (wantHop && r.hopCd <= 0 && !r.crashed) {
      r.vy = 10.6;
      r.grounded = false;
      r.hopCd = 0.42;
      r.airLean = 0;
      if (r.cfg.isPlayer) audio.playHop();
    }

    // Slope gravity: steep Snowy Cliff climbs naturally drop speed dramatically (~12-18 km/h)!
    let accel = -GRAVITY * Math.sin(slope) * 0.72;

    if (pedal && !r.crashed) {
      const stamMul = r.stamina > 6 ? 1.0 : 0.48;
      const sandPenalty = 1 - biome.sandDrag * (r.speed < 12 ? 0.55 : 0.22);
      const climbCost = slope > 0.06 ? slope * 28 : biome.sandDrag * 11;
      const thrust = (r.speed < 10 ? 15.5 : r.speed < 20 ? 11.8 : 7.8) * aiMul * stamMul * biome.grip * sandPenalty;
      accel += thrust;
      r.stamina = Math.max(0, r.stamina - (3.5 + climbCost) * dt);
    } else {
      const rec = 14 + (r.drafting ? 18 : 0) + (slope < -0.06 ? 12 : 0);
      r.stamina = Math.min(100, r.stamina + rec * dt);
    }

    if (r.drafting) {
      accel += 3.8;
      r.stamina = Math.min(100, r.stamina + 10 * dt);
    }

    accel += biome.tailWind;
    if (r.flowTimer > 0) accel += 11.5;
    if (brake) accel -= 21 * biome.grip;

    // Puddle splash & drag in Rainy Forest
    if (surf.surface === 'ground' && track.isInPuddle(r.s, r.lat)) {
      r.speed *= 1 - 1.15 * dt;
      if (r.speed > 6 && Math.random() < 0.65) {
        atmosphere.emitBurst(r.pos.x, r.pos.y + 0.15, r.pos.z + 0.6, 0x9ac8d8, 2, 3.8, 2.4);
        if (r.cfg.isPlayer) {
          mudOnLens = Math.min(0.95, mudOnLens + dt * 1.4);
          if (Math.random() < 0.14) audio.playSplash();
        }
      }
    }

    // Wet root bump
    if (surf.surface === 'ground' && r.rootCd <= 0 && track.hitRoot(r.s) && r.speed > 8) {
      r.vy = 5.4;
      r.speed *= 0.86;
      r.grounded = false;
      r.rootCd = 0.6;
      if (r.cfg.isPlayer) chaseCam.addShake(0.45);
    }

    // Aero & sand drag
    r.speed += accel * dt;
    r.speed -= r.speed * Math.abs(r.speed) * 0.011 * dt;
    if (r.crashed) r.speed *= 1 - 3.0 * dt;
    const maxSpd = r.flowTimer > 0 ? 35 : surf.surface === 'wood' ? 32 : 30;
    r.speed = clamp(r.speed, 0, maxSpd);

    // Steering with forgiving banked trail edges
    const steerPower = 7.4 * clamp(r.speed / 8, 0.25, 1.15);
    r.latVel = lerp(r.latVel, steer * steerPower, clamp(dt * 9, 0, 1));
    r.lat += r.latVel * dt;
    const maxLat = TRAIL_HALF_WIDTH - 0.55;
    if (Math.abs(r.lat) > maxLat) {
      r.lat = Math.sign(r.lat) * maxLat;
      r.latVel *= -0.25;
      r.speed *= 0.96;
      if (r.cfg.isPlayer) chaseCam.addShake(0.18);
    }

    // Advance along spline
    r.s += r.speed * Math.cos(slope) * dt;
    const nextSurf = track.getRideSurface(r.s, r.lat, prevY);
    const nextSlope = track.getSlopeAngle(r.s);

    // Launch airborne smoothly off steep dune lips & wooden jump ramps!
    if (r.speed > 12 && nextSurf.y < r.y - 0.45 && (slope - nextSlope > 0.09 || (r.surface === 'wood' && nextSurf.surface === 'ground'))) {
      r.grounded = false;
      r.vy = Math.max(1.5, r.speed * Math.sin(slope) + (r.surface === 'wood' ? 4.8 : 1.6));
      r.airLean = 0;
    } else {
      r.y = nextSurf.y;
      r.surface = nextSurf.surface;
      r.vy = 0;
    }

    // Tire spray plumes!
    if (r.speed > 5 && Math.random() < clamp(r.speed / 24, 0.14, 0.68)) {
      const col =
        biome.id === 'snow' ? 0xf4f9ff :
        biome.id === 'rain' ? 0x6e5b48 :
        biome.id === 'desert' ? 0xf2be68 :
        biome.id === 'autumn' ? 0xc27b42 :
        0xbba372;
      atmosphere.emitBurst(r.pos.x, r.pos.y + 0.1, r.pos.z + 0.7, col, 1, 2.2, 1.8);
    }
  } else {
    // AIRBORNE
    r.airTime += dt;
    r.vy -= GRAVITY * dt;
    r.s += r.speed * dt;
    r.y += r.vy * dt;
    r.lat += steer * 4.5 * dt;
    r.lat = clamp(r.lat, -TRAIL_HALF_WIDTH + 0.6, TRAIL_HALF_WIDTH - 0.6);
    if (!r.crashed) {
      r.airLean = clamp(r.airLean + steer * 2.2 * dt, -1.5, 1.5);
      // Slight gentle self-level when player lets go
      if (Math.abs(steer) < 0.05) r.airLean = lerp(r.airLean, 0, dt * 1.4);
    }

    const landSurf = track.getRideSurface(r.s, r.lat, prevY);
    if (r.y <= landSurf.y && r.vy <= 0) {
      const impact = -r.vy;
      const badLean = Math.abs(r.airLean) > 1.05 && r.airTime > 0.35;
      r.y = landSurf.y;
      r.surface = landSurf.surface;
      r.grounded = true;
      r.vy = 0;
      r.suspDip = Math.min(0.28, impact * 0.018);

      if (r.cfg.isPlayer && !r.crashed && badLean && impact > 9) {
        // Dramatic wipeout on heavily sideways hard landing!
        r.crashed = true;
        r.speed *= 0.35;
        chaseCam.addShake(1.1);
        audio.playCrash();
        atmosphere.emitBurst(r.pos.x, r.pos.y + 0.4, r.pos.z, biome.id === 'snow' ? 0xffffff : 0xf0b868, 28, 9, 6);
        setTimeout(() => { if (phase === 'playing') finishRun('crashed'); }, 900);
      } else if (!r.crashed && r.airTime > 0.38 && Math.abs(r.airLean) < 0.42) {
        // Clean landing triggers GOLDEN FLOW BOOST!
        r.flowTimer = 1.9;
        r.speed = Math.min(35, r.speed * 1.18 + 3.2);
        r.stamina = Math.min(100, r.stamina + 26);
        if (r.cfg.isPlayer) {
          flowCount++;
          flowToastTimer = 1.5;
          chaseCam.addShake(0.28);
          audio.playFlow();
          atmosphere.emitBurst(r.pos.x, r.pos.y + 0.25, r.pos.z, 0xfde047, 16, 6.5, 4.2);
        }
      } else if (impact > 9 && r.cfg.isPlayer) {
        chaseCam.addShake(0.4);
      }
      r.airLean = 0;
      r.airTime = 0;
    }
  }

  // Wheel & pedal cadence
  r.wheelSpin += (r.speed / 0.38) * dt;
  if (pedal && r.speed > 0.5) r.pedalPhase += (6.5 + r.speed * 0.35) * dt;

  // Lap & Finish checks
  if (mode === 'infinite' && r.cfg.isPlayer && !r.crashed) {
    const lapIdx = Math.floor(r.s / LAP_LEN);
    if (lapIdx > r.lastLap) {
      r.lastLap = lapIdx;
      currentLap = lapIdx + 1;
      lapChipEl.textContent = `LAP ${currentLap}`;
      audio.playLap();
    }
  }
  if (mode === 'normal' && r.cfg.isPlayer && !r.crashed && phase === 'playing' && r.s >= LAP_LEN - 45) {
    r.celebrating = true;
    const cols = [0xef5350, 0xfbbf24, 0x5ce1e6, 0xffffff, 0x26a69a];
    for (let i = 0; i < 6; i++) {
      atmosphere.emitBurst(r.pos.x, r.pos.y + 4.5, r.pos.z - 2, cols[i % cols.length], 10, 8, 5);
    }
    finishRun('finished');
  }

  if (r.cfg.isPlayer) {
    const kmh = r.speed * 2.15;
    if (kmh > topSpeedKmh) topSpeedKmh = kmh;
  }
}

function syncRiderTransforms(dt, steerPlayer, isTitle) {
  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    const f = track.sampleFrame(r.s);
    const biome = getBiomeState(r.s, mode);

    r.pos.set(f.x + f.right.x * r.lat, r.y, f.z + f.right.z * r.lat);
    r.yaw = f.yaw;
    r.mesh.root.position.copy(r.pos);
    r.mesh.root.rotation.set(0, f.yaw, 0);

    // Bike pitch (matches uphill climb / downhill dive) & banking lean
    const targetPitch = r.grounded ? r.slope : clamp(r.vy * 0.045, -0.5, 0.55);
    const steerVisual = r.cfg.isPlayer ? steerPlayer : clamp(r.latVel * 0.14, -0.6, 0.6);
    const targetRoll = r.crashed ? 1.35 : r.grounded ? -steerVisual * 0.34 : -r.airLean * 0.45;
    r.mesh.bodyTilt.rotation.x = lerp(r.mesh.bodyTilt.rotation.x, targetPitch, clamp(dt * 12, 0, 1));
    r.mesh.bodyTilt.rotation.z = lerp(r.mesh.bodyTilt.rotation.z, targetRoll, clamp(dt * 12, 0, 1));
    r.suspDip = lerp(r.suspDip, 0, clamp(dt * 10, 0, 1));
    r.mesh.bodyTilt.position.y = -r.suspDip;
    r.mesh.frontPivot.rotation.y = lerp(r.mesh.frontPivot.rotation.y, -steerVisual * 0.28, clamp(dt * 14, 0, 1));

    // Wheel spin & Golden Flow glow halos
    r.mesh.rearW.spinGroup.rotation.x = -r.wheelSpin;
    r.mesh.frontW.spinGroup.rotation.x = -r.wheelSpin;
    r.mesh.setFlowGlow(r.flowTimer > 0);

    // Tail-light point light glows brightly in Rainy Forest wet mud!
    r.mesh.tailLight.intensity = biome.tailLightGlow > 0.4 ? 2.4 : 0.25;

    // Rider pose: standing grind uphill vs low aero tuck downhill vs victory fist pump!
    const steepUp = r.grounded && r.slope > 0.11 && r.speed > 1;
    const tucked = r.grounded && r.slope < -0.06 && r.speed > 12;
    const torsoTilt = isTitle ? 0.32 : steepUp ? 0.52 : tucked ? 0.78 : 0.44;
    r.mesh.torsoPivot.rotation.x = lerp(r.mesh.torsoPivot.rotation.x, -torsoTilt, clamp(dt * 8, 0, 1));
    r.mesh.rider.position.y = lerp(r.mesh.rider.position.y, steepUp ? 1.24 : tucked ? 0.98 : 1.08, clamp(dt * 8, 0, 1));

    // Pedaling legs animation
    const amp = r.speed > 0.5 ? 0.42 : 0.0;
    r.mesh.legL.rotation.x = Math.sin(r.pedalPhase) * amp;
    r.mesh.legR.rotation.x = Math.sin(r.pedalPhase + Math.PI) * amp;

    // Celebratory fist pump (+X tilts forward-reaching arm up overhead!)
    r.mesh.armR.rotation.x = r.celebrating ? 2.05 + Math.sin(simTime * 8) * 0.2 : 0;

    // Ground contact shadow stays anchored directly below airborne rider
    const surf = track.getRideSurface(r.s, r.lat, r.y);
    const heightAbove = Math.max(0, r.y - surf.y);
    r.mesh.shadow.position.y = -heightAbove + 0.04;
    const shScale = clamp(1 - heightAbove / 14, 0.25, 1);
    r.mesh.shadow.scale.set(0.75 * shScale, 1.35 * shScale, 1);
  }
}

function drawElevationBar() {
  const cw = elevCanvas.width;
  const ch = elevCanvas.height;
  elevCtx.clearRect(0, 0, cw, ch);

  const p = riders[0];
  const lapBase = Math.max(0, Math.floor(p.s / LAP_LEN)) * LAP_LEN;

  // Minimal wavy white mountain profile line (matches GoPro reference top-right!)
  elevCtx.beginPath();
  for (let px = 6; px <= cw - 6; px += 4) {
    const u = (px - 6) / (cw - 12);
    const s = lapBase + u * LAP_LEN;
    const y = track.getRideSurface(s, 0).groundY;
    const py = clamp(0.86 - y / 180, 0.14, 0.88) * (ch - 8) + 4;
    if (px === 6) elevCtx.moveTo(px, py);
    else elevCtx.lineTo(px, py);
  }
  elevCtx.strokeStyle = 'rgba(0,0,0,0.55)';
  elevCtx.lineWidth = 4.2;
  elevCtx.stroke();
  elevCtx.strokeStyle = 'rgba(255,255,255,0.9)';
  elevCtx.lineWidth = 2.0;
  elevCtx.stroke();

  // Ghost pink dot
  const gLoc = ((ghostS - lapBase) % LAP_LEN + LAP_LEN) % LAP_LEN;
  const gx = 6 + clamp(ghostS < lapBase ? 0 : ghostS >= lapBase + LAP_LEN ? 1 : gLoc / LAP_LEN, 0, 1) * (cw - 12);
  const gy = clamp(0.86 - track.getRideSurface(ghostS, 0).groundY / 180, 0.14, 0.88) * (ch - 8) + 4;
  elevCtx.fillStyle = '#ff2e63';
  elevCtx.beginPath();
  elevCtx.arc(gx, gy, 4.4, 0, Math.PI * 2);
  elevCtx.fill();

  // Player white dot
  const pLoc = ((p.s - lapBase) % LAP_LEN + LAP_LEN) % LAP_LEN;
  const rx = 6 + clamp(p.s < lapBase ? 0 : p.s >= lapBase + LAP_LEN ? 1 : pLoc / LAP_LEN, 0, 1) * (cw - 12);
  const ry = clamp(0.86 - p.y / 180, 0.14, 0.88) * (ch - 8) + 4;
  elevCtx.fillStyle = '#ffffff';
  elevCtx.beginPath();
  elevCtx.arc(rx, ry, 4.6, 0, Math.PI * 2);
  elevCtx.fill();
}

function formatTimerPrecise(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, '0');
  return `${m}:${s}`;
}

function updateHUD(biome, dt = 0.016) {
  const p = riders[0];
  const kmh = Math.max(0, Math.round(p.speed * 2.15));
  posRankEl.textContent = String(getRank(p));
  speedValueEl.textContent = String(kmh);
  timerValueEl.textContent = formatTimerPrecise(raceTime);
  biomeChipEl.textContent = biome.name;
  distPillEl.textContent = `${Math.max(0, Math.round((p.s - 4) * UNITS_TO_METERS))} m`;

  // Live Ghost Delta (+s pink if behind ghost, -s mint if ahead!)
  const deltaSec = (ghostS - p.s) / Math.max(10, p.speed > 8 ? p.speed : 18);
  const ahead = deltaSec <= 0;
  ghostDeltaEl.textContent = `${ahead ? '' : '+'}${deltaSec.toFixed(2)} s`;
  ghostDeltaEl.classList.toggle('ahead', ahead);

  // Heart rate rises with effort, cliff exposure, steep climbs & speed
  const targetHR = clamp(118 + kmh * 0.85 + (100 - p.stamina) * 0.4 + (biome.id === 'snow' ? 14 : 0), 115, 192);
  heartRate = lerp(heartRate, targetHR, clamp(dt * 1.8, 0, 1));
  hrValueEl.textContent = String(Math.round(heartRate));
  hrValueEl.classList.toggle('high', heartRate > 168);

  staminaFillEl.style.width = `${clamp(p.stamina, 0, 100)}%`;
  staminaFillEl.style.background =
    p.flowTimer > 0 ? '#fde047' : p.stamina < 25 ? '#ff4f7e' : '#5ef2b6';

  flowToastEl.classList.toggle('hidden', flowToastTimer <= 0);
  draftToastEl.classList.toggle('hidden', !(p.drafting && flowToastTimer <= 0));

  // Rain droplets & mud splatter lens overlays (mud rinses off slowly in rain!)
  mudOnLens = Math.max(0, mudOnLens - dt * (biome.id === 'rain' ? 0.08 : 0.22));
  rainLensEl.style.opacity = String(biome.rainLens * 0.85);
  mudLensEl.style.opacity = String(mudOnLens);
  speedVignetteEl.style.opacity = String(clamp(0.56 + (p.speed / 34) * 0.42 + (heartRate > 168 ? 0.12 : 0), 0.56, 0.98));

  drawElevationBar();
}

function animate(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min((ts - lastTs) / 1000, 0.045);
  lastTs = ts;

  const gp = pollGamepad();
  const p = riders[0];
  const steerPlayer = clamp((input.right ? 1 : 0) - (input.left ? 1 : 0) + (gp ? gp.steer : 0), -1, 1);

  if (phase === 'playing') {
    simTime += dt;
    raceTime += dt;
    flowToastTimer = Math.max(0, flowToastTimer - dt);
    if (hintTimer > 0) {
      hintTimer -= dt;
      if (hintTimer <= 0) hudHintEl.classList.add('fade-out');
    }

    for (let i = 0; i < riders.length; i++) updateRider(riders[i], dt, gp);
    // Rider-to-rider bump collisions in tight packs!
    for (let i = 0; i < riders.length; i++) {
      for (let j = i + 1; j < riders.length; j++) {
        const a = riders[i];
        const b = riders[j];
        const ds = Math.abs(a.s - b.s);
        const dl = b.lat - a.lat;
        if (ds < 1.9 && Math.abs(dl) < 1.05 && Math.abs(a.y - b.y) < 1.5) {
          const push = (1.05 - Math.abs(dl)) * 0.55;
          const sign = dl >= 0 ? 1 : -1;
          a.lat = clamp(a.lat - sign * push, -TRAIL_HALF_WIDTH + 0.6, TRAIL_HALF_WIDTH - 0.6);
          b.lat = clamp(b.lat + sign * push, -TRAIL_HALF_WIDTH + 0.6, TRAIL_HALF_WIDTH - 0.6);
          a.latVel -= sign * 2.2;
          b.latVel += sign * 2.2;
          if (a.cfg.isPlayer || b.cfg.isPlayer) {
            chaseCam.addShake(0.22);
            audio.playBump();
          }
        }
      }
    }
    track.updateStream(p.s);
    const biome = getBiomeState(p.s, mode);
    refreshEnvReflections(biome);
    track.animateWindmills(dt, biome.roughness);
    syncRiderTransforms(dt, steerPlayer, false);

    // Update Translucent Pink Target Ghost Rider pacing down the mountain line ahead!
    const gSlope = track.getSlopeAngle(ghostS);
    const gSpeed = clamp(18 - gSlope * 18, 10, 29);
    ghostS += gSpeed * dt;
    if (mode === 'normal' && ghostS > LAP_LEN - 45) ghostS = LAP_LEN - 45;
    ghostLat = Math.sin(simTime * 0.65) * 1.4;
    const gf = track.sampleFrame(ghostS);
    const gs = track.getRideSurface(ghostS, ghostLat);
    ghostMesh.root.position.set(gf.x + gf.right.x * ghostLat, gs.y, gf.z + gf.right.z * ghostLat);
    ghostMesh.root.rotation.set(0, gf.yaw, 0);
    ghostMesh.bodyTilt.rotation.x = gSlope;
    ghostMesh.bodyTilt.rotation.z = Math.cos(simTime * 0.65) * -0.18;
    ghostMesh.legL.rotation.x = Math.sin(simTime * 11) * 0.4;
    ghostMesh.legR.rotation.x = Math.sin(simTime * 11 + Math.PI) * 0.4;
    ghostMesh.root.visible = true;

    // Show GoPro Handlebars Cockpit ONLY in 1P mode, hide player's own 3D body in 1P!
    const is1P = chaseCam.isFirstPerson();
    helmetCockpit.root.visible = is1P;
    p.mesh.root.visible = !is1P;
    if (is1P) {
      helmetCockpit.update(dt, simTime, {
        steer: steerPlayer,
        speed: p.speed,
        slope: p.slope,
        grounded: p.grounded,
        suspDip: p.suspDip,
        pedal: input.pedal,
        brake: input.brake
      });
    }

    chaseCam.update(dt, simTime, {
      playerPos: p.pos,
      playerYaw: p.yaw,
      slope: p.slope,
      speed: p.speed,
      steerInput: steerPlayer,
      grounded: p.grounded,
      surface: p.surface,
      biomeId: biome.id,
      isTitle: false,
      crashed: p.crashed
    });

    // Keep shadow frustum anchored on player for crisp shadows everywhere!
    dirLight.position.set(p.pos.x + 36, p.pos.y + 52, p.pos.z + 24);
    dirLight.target.position.copy(p.pos);

    atmosphere.update(dt, simTime, p.pos, biome, dirLight, hemiLight, fog, p.speed);
    audio.update(p.speed, p.grounded, biome.id, p.surface, !p.crashed, dt);
    updateHUD(biome, dt);
  } else if (phase === 'countdown') {
    simTime += dt;
    countdownTimer -= dt;
    const label = countdownTimer > 1.8 ? '3' : countdownTimer > 1.0 ? '2' : countdownTimer > 0.25 ? '1' : 'GO!';
    if (label !== lastCountShown) {
      lastCountShown = label;
      countdownTextEl.textContent = label;
      countdownTextEl.style.animation = 'none';
      void countdownTextEl.offsetWidth;
      countdownTextEl.style.animation = 'countPop 0.65s ease';
      audio.playCount(label === 'GO!');
    }
    if (countdownTimer <= 0) {
      countdownOverlayEl.classList.add('hidden');
      phase = 'playing';
    }
    const biome = getBiomeState(p.s, mode);
    syncRiderTransforms(dt, 0, false);
    const is1P = chaseCam.isFirstPerson();
    helmetCockpit.root.visible = is1P;
    p.mesh.root.visible = !is1P;
    if (is1P) helmetCockpit.update(dt, simTime, { steer: 0, speed: 0, slope: 0, grounded: true, suspDip: 0, pedal: false, brake: false });
    chaseCam.update(dt, simTime, {
      playerPos: p.pos, playerYaw: p.yaw, slope: 0, speed: 0, steerInput: 0,
      grounded: true, surface: 'ground', biomeId: biome.id, isTitle: false, crashed: false
    });
    dirLight.position.set(p.pos.x + 36, p.pos.y + 52, p.pos.z + 24);
    dirLight.target.position.copy(p.pos);
    atmosphere.update(dt, simTime, p.pos, biome, dirLight, hemiLight, fog, 0);
    updateHUD(biome);
  } else {
    simTime += dt;
    const biome = getBiomeState(phase === 'title' ? 0 : p.s, mode);
    if (phase === 'title') {
      helmetCockpit.root.visible = false;
      p.mesh.root.visible = true;
      syncRiderTransforms(dt, 0, true);
      chaseCam.update(dt, simTime, {
        playerPos: p.pos,
        playerYaw: p.yaw,
        slope: 0,
        speed: 0,
        steerInput: 0,
        grounded: true,
        surface: 'ground',
        biomeId: 'snow',
        isTitle: true,
        crashed: false
      });
    }
    dirLight.position.set(p.pos.x + 36, p.pos.y + 52, p.pos.z + 24);
    dirLight.target.position.copy(p.pos);
    atmosphere.update(dt, simTime, p.pos, biome, dirLight, hemiLight, fog, 0);
    audio.update(0, false, biome.id, 'ground', false);
  }

  renderer.render(scene, threeCam);
  requestAnimationFrame(animate);
}

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.pedal = true;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = true;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
  if (e.code === 'Space' && !e.repeat) hopQueued = true;
  if (e.code === 'KeyC' && !e.repeat) btnCam.click();
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) togglePause();
  if (e.code === 'KeyR' && !e.repeat && phase !== 'title') startGame(mode);
}, { passive: false });

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.pedal = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = false;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
});

// Touch Controls
function bindTouch(id, key, isHop = false) {
  const el = document.getElementById(id);
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    el.classList.add('active');
    if (isHop) hopQueued = true;
    else input[key] = true;
  };
  const up = (e) => {
    e.preventDefault();
    el.classList.remove('active');
    if (!isHop) input[key] = false;
  };
  el.addEventListener('touchstart', down, { passive: false });
  el.addEventListener('touchend', up, { passive: false });
  el.addEventListener('touchcancel', up, { passive: false });
  el.addEventListener('mousedown', down);
  el.addEventListener('mouseup', up);
  el.addEventListener('mouseleave', up);
}
bindTouch('tLeft', 'left');
bindTouch('tRight', 'right');
bindTouch('tBrake', 'brake');
bindTouch('tPedal', 'pedal');
bindTouch('tHop', 'hop', true);

// UI Buttons
btnNormal.addEventListener('click', () => startGame('normal'));
btnInfinite.addEventListener('click', () => startGame('infinite'));
btnPause.addEventListener('click', togglePause);
btnResume.addEventListener('click', togglePause);
btnRestartPause.addEventListener('click', () => startGame(mode));
btnMenuPause.addEventListener('click', showTitle);
btnPlayAgain.addEventListener('click', () => startGame(mode));
btnSwitchMode.addEventListener('click', () => startGame(mode === 'normal' ? 'infinite' : 'normal'));
btnMenuResult.addEventListener('click', showTitle);
btnCam.addEventListener('click', () => {
  btnCam.textContent = chaseCam.cycleMode();
});
btnQuality.textContent = highQuality ? 'HI' : 'LOW';
btnQuality.addEventListener('click', () => {
  highQuality = !highQuality;
  btnQuality.textContent = highQuality ? 'HI' : 'LOW';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, highQuality ? 2 : 1));
  renderer.shadowMap.enabled = highQuality;
  renderer.setSize(window.innerWidth, window.innerHeight);
});
btnMusic.addEventListener('click', () => {
  audio.unlock();
  const next = !audio.musicEnabled;
  audio.setMusicEnabled(next);
  btnMusic.style.opacity = next ? '1' : '0.45';
});
volSlider.addEventListener('input', () => {
  audio.unlock();
  const v = Number(volSlider.value);
  volPct.textContent = `${v}%`;
  audio.setVolume(v / 100);
});
btnMute.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  btnMute.textContent = audio.muted ? '🔇' : '🔊';
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  threeCam.aspect = w / h;
  threeCam.updateProjectionMatrix();
  renderer.setSize(w, h);
});

// Graceful runtime error handler so users never see a silent blank screen
window.addEventListener('error', (ev) => {
  console.error('Crestline error:', ev.message, ev.filename, ev.lineno);
});

showTitle();
requestAnimationFrame(animate);
