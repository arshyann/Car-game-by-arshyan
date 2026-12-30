/**
 * APEX TIMBERLINE — Ultra-Realistic 3D Multiplayer Forest Racing Game
 * Modular ES-Module Architecture:
 *   1. Configuration, Vehicle Catalog & Graphics Presets
 *   2. SettingsManager (hardware detection, WebGPU check, persistence)
 *   3. AudioEngine (Web Audio engine synth, drift, wind, forest birds, soundtrack)
 *   4. ProceduralPBR (canvas asphalt, normal/roughness, bark, grass, checkered maps)
 *   5. VehicleAssetManager (GLTFLoader + DRACOLoader + sculpted coachbuilt fallback)
 *   6. TrackBuilder (curved forest highway spline, elevation, curbs, guardrails, signs, wind forest, Sky)
 *   7. ParticleAndSkidSystem (smoke, dust, sparks, exhaust backfire, asphalt skid marks)
 *   8. VehiclePhysicsEngine (weight transfer, 6-speed gearbox, slip-angle drifting, OBB/sphere car collisions)
 *   9. CameraSystem (4 smooth dynamic cameras + cinematic menu & victory orbits)
 *  10. RoomRegistryClient & MultiplayerManager (PeerJS WebRTC + 6-digit directory)
 *  11. InputManager (keyboard, gamepad, multitouch steering wheel & pedals)
 *  12. RacingGame Orchestrator (state machine, authoritative race rules, HUD, mini-map)
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ============================================================================
 * 1. CONFIGURATION, CATALOG & GRAPHICS PRESETS
 * ========================================================================== */

const APP_CONFIG = {
  roomApiBase: '/api/rooms',
  // Optional: set your own Firebase Realtime Database URL (e.g. "https://your-project-default-rtdb.firebaseio.com")
  // Never put private admin keys in browser code.
  firebaseDbUrl: '',
  peerOptions: {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
      ],
    },
  },
  dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
  maxPlayers: 4,
  minPlayersToStart: 2,
  checkpointCount: 12,
  roadWidth: 13.4,
  shoulderWidth: 2.8,
};

const PAINT_SWATCHES = [
  { id: 'ember', name: 'Ember Orange', hex: '#d94d14' },
  { id: 'alpine', name: 'Alpine White', hex: '#e8edf2' },
  { id: 'obsidian', name: 'Obsidian Black', hex: '#171b20' },
  { id: 'cobalt', name: 'Cobalt Metallic', hex: '#1554c7' },
  { id: 'british', name: 'Forest Green', hex: '#134e3a' },
  { id: 'crimson', name: 'Monza Crimson', hex: '#b51424' },
  { id: 'titanium', name: 'Liquid Titanium', hex: '#7b8794' },
  { id: 'sunburst', name: 'Signal Yellow', hex: '#e0a800' },
];

const RIM_SWATCHES = [
  { id: 'silver', hex: '#c8d0d8' },
  { id: 'gunmetal', hex: '#3e4650' },
  { id: 'gold', hex: '#c29b48' },
  { id: 'black', hex: '#14171b' },
  { id: 'bronze', hex: '#8b6343' },
];

const INTERIOR_SWATCHES = [
  { id: 'charcoal', hex: '#1d2126' },
  { id: 'saddle', hex: '#6f3e24' },
  { id: 'ivory', hex: '#cfc8be' },
  { id: 'crimson_trim', hex: '#5f1920' },
];

const WHEEL_STYLES = ['MULTI', 'TWIN-5', 'AERO'];
const HEADLIGHT_STYLES = ['LED', 'XENON', 'YELLOW'];

const VEHICLE_CATALOG = [
  {
    id: 'valkyrie-rs',
    name: 'Valkyrie RS',
    category: 'Exotic Supercar',
    modelUrl: './assets/cars/valkyrie-rs.glb',
    defaultPaint: '#d94d14',
    stats: { topSpeed: 94, acceleration: 92, handling: 90, braking: 91, drift: 82 },
    body: { length: 4.55, width: 2.02, height: 1.15, cabinStart: -0.7, cabinLen: 1.95, wing: 0.22, noseSlope: 0.34, wheelbase: 2.68, wheelRadius: 0.35, rideHeight: 0.14 },
    physics: { mass: 1380, engineForce: 15800, maxSpeedMs: 88, brakeForce: 18500, gripLat: 11.4, driftGrip: 4.3, steerMax: 0.56, dragCoeff: 0.34, gearRatios: [3.4, 2.35, 1.72, 1.32, 1.04, 0.85], redline: 8600, basePitch: 74, cylinders: 10 },
  },
  {
    id: 'apex-gtr',
    name: 'Apex GT-R',
    category: 'Modern Sports Coupe',
    modelUrl: './assets/cars/apex-gtr.glb',
    defaultPaint: '#1554c7',
    stats: { topSpeed: 84, acceleration: 83, handling: 88, braking: 85, drift: 86 },
    body: { length: 4.48, width: 1.90, height: 1.28, cabinStart: -0.85, cabinLen: 2.1, wing: 0.14, noseSlope: 0.25, wheelbase: 2.62, wheelRadius: 0.34, rideHeight: 0.16 },
    physics: { mass: 1450, engineForce: 13900, maxSpeedMs: 79, brakeForce: 17000, gripLat: 10.8, driftGrip: 4.0, steerMax: 0.60, dragCoeff: 0.36, gearRatios: [3.5, 2.4, 1.75, 1.34, 1.06, 0.88], redline: 7800, basePitch: 64, cylinders: 6 },
  },
  {
    id: 'ironbark-v8',
    name: 'Ironbark V8',
    category: 'High-Perf Muscle Car',
    modelUrl: './assets/cars/ironbark-v8.glb',
    defaultPaint: '#b51424',
    stats: { topSpeed: 86, acceleration: 88, handling: 72, braking: 78, drift: 94 },
    body: { length: 4.78, width: 1.98, height: 1.34, cabinStart: -0.95, cabinLen: 2.05, wing: 0.10, noseSlope: 0.16, wheelbase: 2.78, wheelRadius: 0.36, rideHeight: 0.17 },
    physics: { mass: 1720, engineForce: 17100, maxSpeedMs: 81, brakeForce: 15800, gripLat: 9.2, driftGrip: 3.3, steerMax: 0.54, dragCoeff: 0.42, gearRatios: [3.2, 2.15, 1.55, 1.2, 0.96, 0.78], redline: 6700, basePitch: 46, cylinders: 8 },
  },
  {
    id: 'sovereign-s9',
    name: 'Sovereign S9',
    category: 'Luxury Perf Sedan',
    modelUrl: './assets/cars/sovereign-s9.glb',
    defaultPaint: '#7b8794',
    stats: { topSpeed: 82, acceleration: 79, handling: 82, braking: 84, drift: 76 },
    body: { length: 4.92, width: 1.94, height: 1.40, cabinStart: -1.05, cabinLen: 2.65, wing: 0.04, noseSlope: 0.18, wheelbase: 2.94, wheelRadius: 0.35, rideHeight: 0.17 },
    physics: { mass: 1840, engineForce: 15500, maxSpeedMs: 77, brakeForce: 17600, gripLat: 10.2, driftGrip: 4.2, steerMax: 0.54, dragCoeff: 0.35, gearRatios: [3.6, 2.45, 1.76, 1.32, 1.02, 0.82], redline: 7000, basePitch: 52, cylinders: 8 },
  },
  {
    id: 'stradale-gt3',
    name: 'Stradale GT3',
    category: 'Track Racing Car',
    modelUrl: './assets/cars/stradale-gt3.glb',
    defaultPaint: '#e8edf2',
    stats: { topSpeed: 91, acceleration: 90, handling: 98, braking: 97, drift: 80 },
    body: { length: 4.62, width: 2.08, height: 1.18, cabinStart: -0.78, cabinLen: 2.02, wing: 0.34, noseSlope: 0.30, wheelbase: 2.70, wheelRadius: 0.35, rideHeight: 0.12 },
    physics: { mass: 1290, engineForce: 14900, maxSpeedMs: 85, brakeForce: 20500, gripLat: 13.0, driftGrip: 4.8, steerMax: 0.62, dragCoeff: 0.38, gearRatios: [3.55, 2.45, 1.82, 1.40, 1.12, 0.92], redline: 9000, basePitch: 80, cylinders: 6 },
  },
  {
    id: 'kurogane-z',
    name: 'Kurogane Z',
    category: 'Japanese Performance',
    modelUrl: './assets/cars/kurogane-z.glb',
    defaultPaint: '#e0a800',
    stats: { topSpeed: 83, acceleration: 85, handling: 91, braking: 86, drift: 96 },
    body: { length: 4.38, width: 1.88, height: 1.26, cabinStart: -0.82, cabinLen: 1.98, wing: 0.24, noseSlope: 0.24, wheelbase: 2.55, wheelRadius: 0.33, rideHeight: 0.15 },
    physics: { mass: 1360, engineForce: 13700, maxSpeedMs: 78, brakeForce: 17000, gripLat: 10.6, driftGrip: 3.45, steerMax: 0.66, dragCoeff: 0.35, gearRatios: [3.7, 2.5, 1.82, 1.38, 1.08, 0.89], redline: 8200, basePitch: 68, cylinders: 6 },
  },
  {
    id: 'hyperion-x',
    name: 'Hyperion X',
    category: 'Hypercar',
    modelUrl: './assets/cars/hyperion-x.glb',
    defaultPaint: '#171b20',
    stats: { topSpeed: 100, acceleration: 98, handling: 94, braking: 95, drift: 84 },
    body: { length: 4.68, width: 2.10, height: 1.10, cabinStart: -0.65, cabinLen: 1.90, wing: 0.28, noseSlope: 0.36, wheelbase: 2.74, wheelRadius: 0.36, rideHeight: 0.11 },
    physics: { mass: 1320, engineForce: 18600, maxSpeedMs: 96, brakeForce: 21500, gripLat: 12.6, driftGrip: 4.5, steerMax: 0.56, dragCoeff: 0.30, gearRatios: [3.3, 2.25, 1.65, 1.26, 0.99, 0.80], redline: 9200, basePitch: 86, cylinders: 12 },
  },
  {
    id: 'timberwolf-wrc',
    name: 'Timberwolf WRC',
    category: 'Rally Performance',
    modelUrl: './assets/cars/timberwolf-wrc.glb',
    defaultPaint: '#134e3a',
    stats: { topSpeed: 79, acceleration: 91, handling: 95, braking: 90, drift: 98 },
    body: { length: 4.22, width: 1.92, height: 1.44, cabinStart: -0.95, cabinLen: 2.28, wing: 0.32, noseSlope: 0.20, wheelbase: 2.52, wheelRadius: 0.35, rideHeight: 0.21 },
    physics: { mass: 1260, engineForce: 14600, maxSpeedMs: 74, brakeForce: 18000, gripLat: 11.2, driftGrip: 3.1, steerMax: 0.68, dragCoeff: 0.40, gearRatios: [3.8, 2.65, 1.94, 1.48, 1.16, 0.94], redline: 7600, basePitch: 58, cylinders: 4 },
  },
];

const GRAPHICS_PRESETS = {
  LOW:    { label: 'LOW',    pixelRatioCap: 0.9,  shadowMapSize: 512,  shadows: true,  bloom: false, bloomStrength: 0,    trees: 240, bushes: 180, grass: 0,    rocks: 80,  leaves: 40,  fogDensity: 0.0026, drawDist: 650,  envSize: 128, anisotropy: 1,  maxParticles: 120, roadSegments: 260 },
  MEDIUM: { label: 'MEDIUM', pixelRatioCap: 1.15, shadowMapSize: 1024, shadows: true,  bloom: false, bloomStrength: 0,    trees: 420, bushes: 320, grass: 450,  rocks: 120, leaves: 90,  fogDensity: 0.0020, drawDist: 850,  envSize: 256, anisotropy: 4,  maxParticles: 240, roadSegments: 320 },
  HIGH:   { label: 'HIGH',   pixelRatioCap: 1.5,  shadowMapSize: 2048, shadows: true,  bloom: true,  bloomStrength: 0.22, trees: 680, bushes: 520, grass: 1100, rocks: 180, leaves: 160, fogDensity: 0.0016, drawDist: 1050, envSize: 256, anisotropy: 8,  maxParticles: 400, roadSegments: 380 },
  ULTRA:  { label: 'ULTRA',  pixelRatioCap: 1.75, shadowMapSize: 4096, shadows: true,  bloom: true,  bloomStrength: 0.30, trees: 920, bushes: 760, grass: 1800, rocks: 260, leaves: 260, fogDensity: 0.0013, drawDist: 1300, envSize: 512, anisotropy: 16, maxParticles: 600, roadSegments: 440 },
  MAX:    { label: 'MAX',    pixelRatioCap: 2.0,  shadowMapSize: 4096, shadows: true,  bloom: true,  bloomStrength: 0.36, trees: 1200,bushes: 1050,grass: 2600, rocks: 340, leaves: 380, fogDensity: 0.0011, drawDist: 1600, envSize: 512, anisotropy: 16, maxParticles: 850, roadSegments: 500 },
};

/* ============================================================================
 * UTILITIES
 * ========================================================================== */

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches;

function formatTime(ms) {
  const safe = Math.max(0, ms);
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const millis = Math.floor(safe % 1000);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function showToast(msg, type = 'info') {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 260ms ease';
    setTimeout(() => el.remove(), 280);
  }, 3200);
}

/* ============================================================================
 * 2. SETTINGS MANAGER
 * ========================================================================== */

class SettingsManager {
  constructor() {
    this.storageKey = 'apex_timberline_settings_v1';
    this.gpuRenderer = 'Unknown WebGL GPU';
    this.webGpuSupported = Boolean(navigator.gpu);
    this.recommendedPreset = isMobileDevice() ? 'MEDIUM' : 'HIGH';
    this.data = {
      preset: this.recommendedPreset,
      volMaster: 0.8,
      volMusic: 0.45,
      volEngine: 0.8,
      volEnv: 0.55,
      volSfx: 0.8,
      muteMusic: false,
      steerSens: 1.0,
      steerAssist: 0.35,
      touchSize: 1.0,
      forceTouch: false,
      vibration: true,
      resScale: 1.0,
      showFps: false,
      hudVisible: true,
      defaultCam: 0,
    };
    this.load();
  }

  detectHardware(renderer) {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      this.gpuRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER);
    } else {
      this.gpuRenderer = gl.getParameter(gl.RENDERER) || 'WebGL2 Renderer';
    }
    const lower = String(this.gpuRenderer).toLowerCase();
    const cores = navigator.hardwareConcurrency || 4;
    if (isMobileDevice()) {
      this.recommendedPreset = /adreno\s*(7|6[5-9])|apple gpu/.test(lower) ? 'HIGH' : 'MEDIUM';
    } else if (/rtx\s*(40|30|50)|rx\s*(7[89]|6[89])|apple m[2-4]/.test(lower) && cores >= 8) {
      this.recommendedPreset = 'ULTRA';
    } else if (/intel.*(uhd|hd graphics)|swiftshader|llvmpipe/.test(lower)) {
      this.recommendedPreset = 'LOW';
    } else {
      this.recommendedPreset = 'HIGH';
    }
    if (!localStorage.getItem(this.storageKey)) {
      this.data.preset = this.recommendedPreset;
    }
  }

  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || 'null');
      if (saved && typeof saved === 'object') Object.assign(this.data, saved);
    } catch {
      /* ignore corrupt storage */
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch {
      /* ignore quota errors */
    }
  }

  getPreset() {
    return GRAPHICS_PRESETS[this.data.preset] || GRAPHICS_PRESETS.HIGH;
  }
}

/* ============================================================================
 * 3. PROCEDURAL WEB AUDIO ENGINE
 * ========================================================================== */

class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.started = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.birdTimer = null;
    this.musicMode = 'menu'; // menu | race | victory
    this.engineNodes = null;
    this.tireNodes = null;
    this.windNode = null;
  }

  unlock() {
    if (this.started) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.started = true;

    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.engineGain = this.ctx.createGain();
    this.envGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.engineGain.connect(this.masterGain);
    this.envGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolumes();
    this.buildNoiseBuffers();
    this.setupEngineSynth();
    this.setupTireAndWind();
    this.startEnvironmentAmbience();
    this.startMusicLoop();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const d = this.settings.data;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(d.volMaster, t, 0.04);
    this.musicGain.gain.setTargetAtTime(d.muteMusic ? 0 : d.volMusic * (this.musicMode === 'race' ? 0.55 : 0.35), t, 0.08);
    this.engineGain.gain.setTargetAtTime(d.volEngine * 0.42, t, 0.04);
    this.envGain.gain.setTargetAtTime(d.volEnv * 0.35, t, 0.08);
    this.sfxGain.gain.setTargetAtTime(d.volSfx * 0.7, t, 0.04);
  }

  setMusicMode(mode) {
    this.musicMode = mode;
    this.applyVolumes();
  }

  buildNoiseBuffers() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  setupEngineSynth() {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    sub.type = 'sine';

    const shaper = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    osc1.connect(filter);
    osc2.connect(filter);
    sub.connect(filter);
    filter.connect(shaper);
    shaper.connect(gain);
    gain.connect(this.engineGain);

    osc1.start();
    osc2.start();
    sub.start();

    this.engineNodes = { osc1, osc2, sub, filter, gain };
  }

  setupTireAndWind() {
    // Tire screech
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuffer;
    tireSrc.loop = true;
    const tireFilter = this.ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1280;
    tireFilter.Q.value = 5.2;
    const tireGain = this.ctx.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter).connect(tireGain).connect(this.sfxGain);
    tireSrc.start();
    this.tireNodes = { gain: tireGain, filter: tireFilter };

    // Road/Wind rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 360;
    windFilter.Q.value = 0.8;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.08;
    windSrc.connect(windFilter).connect(windGain).connect(this.envGain);
    windSrc.start();
    this.windNode = { gain: windGain, filter: windFilter };
  }

  updateVehicle(rpm, redline, throttle, speedMs, slipIntensity, vehiclePhysics, active) {
    if (!this.ctx || !this.engineNodes) return;
    const t = this.ctx.currentTime;
    if (!active) {
      this.engineNodes.gain.gain.setTargetAtTime(0.0001, t, 0.12);
      this.tireNodes.gain.gain.setTargetAtTime(0, t, 0.08);
      this.windNode.gain.gain.setTargetAtTime(0.09, t, 0.2);
      return;
    }

    const ratio = clamp(rpm / redline, 0.08, 1.08);
    const base = vehiclePhysics ? vehiclePhysics.basePitch : 60;
    const cylMod = vehiclePhysics ? 1 + (vehiclePhysics.cylinders - 6) * 0.045 : 1;
    const f1 = base * (0.85 + ratio * 3.15) * cylMod;
    this.engineNodes.osc1.frequency.setTargetAtTime(f1, t, 0.03);
    this.engineNodes.osc2.frequency.setTargetAtTime(f1 * 1.995, t, 0.03);
    this.engineNodes.sub.frequency.setTargetAtTime(f1 * 0.5, t, 0.03);
    this.engineNodes.filter.frequency.setTargetAtTime(280 + ratio * 1500 + throttle * 520, t, 0.04);
    this.engineNodes.gain.gain.setTargetAtTime(0.12 + throttle * 0.26 + ratio * 0.16, t, 0.04);

    // Tire drift screech
    const screech = clamp((slipIntensity - 0.18) * 1.25, 0, 1) * clamp(speedMs / 10, 0, 1);
    this.tireNodes.gain.gain.setTargetAtTime(screech * 0.16, t, 0.05);
    this.tireNodes.filter.frequency.setTargetAtTime(1100 + screech * 520, t, 0.05);

    // Wind & forest breeze
    const speedNorm = clamp(speedMs / 85, 0, 1);
    this.windNode.gain.gain.setTargetAtTime(0.09 + speedNorm * 0.34, t, 0.08);
    this.windNode.filter.frequency.setTargetAtTime(240 + speedNorm * 780, t, 0.08);
  }

  startEnvironmentAmbience() {
    this.birdTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (Math.random() > 0.45) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 2100 + Math.random() * 1400;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain).connect(this.envGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }, 2600);
  }

  startMusicLoop() {
    const bassNotes = [55, 55, 65.41, 55, 73.42, 73.42, 65.41, 49];
    const arpNotes = [220, 261.63, 329.63, 392, 440, 392, 329.63, 293.66];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.settings.data.muteMusic) return;
      const now = this.ctx.currentTime;
      const step = this.musicStep++ % 16;

      if (this.musicMode === 'race') {
        // Driving kick on quarters
        if (step % 4 === 0) {
          const kick = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          kick.frequency.setValueAtTime(128, now);
          kick.frequency.exponentialRampToValueAtTime(42, now + 0.12);
          g.gain.setValueAtTime(0.32, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          kick.connect(g).connect(this.musicGain);
          kick.start(now);
          kick.stop(now + 0.2);
        }
        // Hi-hat on eighths
        if (step % 2 === 1) {
          const hat = this.ctx.createBufferSource();
          hat.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6800;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.06, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
          hat.connect(hp).connect(g).connect(this.musicGain);
          hat.start(now);
          hat.stop(now + 0.05);
        }
        // Synth bassline
        const bass = this.ctx.createOscillator();
        const bf = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.value = bassNotes[Math.floor(step / 2) % bassNotes.length];
        bf.type = 'lowpass';
        bf.frequency.value = 420;
        bg.gain.setValueAtTime(0.11, now);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        bass.connect(bf).connect(bg).connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.15);
      }

      // Melodic arpeggio (softer on menu, energetic in race)
      if (step % 2 === 0 || this.musicMode === 'race') {
        const arp = this.ctx.createOscillator();
        const ag = this.ctx.createGain();
        arp.type = this.musicMode === 'menu' ? 'sine' : 'triangle';
        arp.frequency.value = arpNotes[step % arpNotes.length] * (this.musicMode === 'victory' ? 1.25 : 1);
        ag.gain.setValueAtTime(this.musicMode === 'menu' ? 0.04 : 0.075, now);
        ag.gain.exponentialRampToValueAtTime(0.0001, now + (this.musicMode === 'menu' ? 0.34 : 0.16));
        arp.connect(ag).connect(this.musicGain);
        arp.start(now);
        arp.stop(now + 0.38);
      }
    }, 125);
  }

  playShiftPop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    src.connect(lp).connect(g).connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  playCollision(intensity = 0.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const amp = clamp(intensity, 0.15, 1);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + amp * 40, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);
    g.gain.setValueAtTime(0.45 * amp, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.28 * amp, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    crunch.connect(bp).connect(cg).connect(this.sfxGain);
    crunch.start(now);
    crunch.stop(now + 0.18);
  }

  playCountdownBeep(isGo = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isGo ? 0.55 : 0.22));
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playVictoryFanfare() {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const now = this.ctx.currentTime + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.68);
    });
  }

  playUiTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 620;
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

/* ============================================================================
 * 4. PROCEDURAL PBR TEXTURES
 * ========================================================================== */

const ProceduralPBR = {
  createAsphaltMaps(anisotropy = 8) {
    const size = 1024;
    const colorCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    colorCanvas.width = roughCanvas.width = bumpCanvas.width = size;
    colorCanvas.height = roughCanvas.height = bumpCanvas.height = size;

    const cc = colorCanvas.getContext('2d');
    const rc = roughCanvas.getContext('2d');
    const bc = bumpCanvas.getContext('2d');

    cc.fillStyle = '#24272b';
    cc.fillRect(0, 0, size, size);
    rc.fillStyle = '#c8c8c8';
    rc.fillRect(0, 0, size, size);
    bc.fillStyle = '#808080';
    bc.fillRect(0, 0, size, size);

    // Asphalt grain aggregate & micro cracks
    for (let i = 0; i < 65000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const g = 26 + Math.floor(Math.random() * 44);
      const r = 1 + Math.random() * 1.8;
      cc.fillStyle = `rgb(${g},${g + 1},${g + 2})`;
      cc.fillRect(x, y, r, r);
      const bv = 90 + Math.floor(Math.random() * 90);
      bc.fillStyle = `rgb(${bv},${bv},${bv})`;
      bc.fillRect(x, y, r, r);
    }

    // Subtle dark rubber racing-line wear
    const gradL = cc.createLinearGradient(size * 0.16, 0, size * 0.42, 0);
    gradL.addColorStop(0, 'rgba(10,11,13,0)');
    gradL.addColorStop(0.5, 'rgba(10,11,13,0.34)');
    gradL.addColorStop(1, 'rgba(10,11,13,0)');
    cc.fillStyle = gradL;
    cc.fillRect(0, 0, size, size);

    const gradR = cc.createLinearGradient(size * 0.58, 0, size * 0.84, 0);
    gradR.addColorStop(0, 'rgba(10,11,13,0)');
    gradR.addColorStop(0.5, 'rgba(10,11,13,0.34)');
    gradR.addColorStop(1, 'rgba(10,11,13,0)');
    cc.fillStyle = gradR;
    cc.fillRect(0, 0, size, size);

    // Shinier worn tracks in roughness map
    rc.fillStyle = 'rgba(120,120,120,0.45)';
    rc.fillRect(size * 0.24, 0, size * 0.10, size);
    rc.fillRect(size * 0.66, 0, size * 0.10, size);

    // Solid white shoulder edge lines
    cc.fillStyle = 'rgba(235,238,242,0.88)';
    cc.fillRect(size * 0.045, 0, size * 0.022, size);
    cc.fillRect(size * 0.933, 0, size * 0.022, size);

    // Dashed amber highway center line
    cc.fillStyle = 'rgba(238,184,56,0.92)';
    for (let y = 24; y < size; y += 256) {
      cc.fillRect(size * 0.486, y, size * 0.028, 128);
    }

    const setup = (canvas, isColor) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 56);
      tex.anisotropy = anisotropy;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    return {
      map: setup(colorCanvas, true),
      roughnessMap: setup(roughCanvas, false),
      bumpMap: setup(bumpCanvas, false),
    };
  },

  createForestFloorMap(anisotropy = 8) {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2d4726';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 24000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const pick = Math.random();
      if (pick < 0.7) ctx.fillStyle = `rgb(${32 + Math.random() * 28},${62 + Math.random() * 38},${24 + Math.random() * 18})`;
      else if (pick < 0.92) ctx.fillStyle = `rgb(${68 + Math.random() * 24},${52 + Math.random() * 18},${30 + Math.random() * 14})`;
      else ctx.fillStyle = `rgb(${112 + Math.random() * 28},${78 + Math.random() * 22},${34 + Math.random() * 16})`;
      ctx.fillRect(x, y, 2.5, 2.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(42, 42);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createCheckeredMap() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    const step = 32;
    for (let y = 0; y < c.height; y += step) {
      for (let x = 0; x < c.width; x += step) {
        ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? '#f4f6f8' : '#101418';
        ctx.fillRect(x, y, step, step);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createCurbMap() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? '#c92a2a' : '#ebeff2';
      ctx.fillRect(0, y, 64, 32);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 24);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createTireTreadMap() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#181a1d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#0c0d0f';
    ctx.lineWidth = 6;
    for (let y = 0; y < 256; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y + 12);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },
};

/* ============================================================================
 * 5. VEHICLE ASSET MANAGER (GLTF/Draco + Sculpted Coachbuilt Fallback)
 * ========================================================================== */

class VehicleAssetManager {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(APP_CONFIG.dracoDecoderPath);
    this.gltfLoader.setDRACOLoader(draco);
    this.cache = new Map();
    this.tireMap = ProceduralPBR.createTireTreadMap();
  }

  async loadVehicle(spec, custom = {}) {
    let baseRoot = null;
    if (!this.cache.has(spec.id)) {
      try {
        const gltf = await this.gltfLoader.loadAsync(spec.modelUrl);
        this.cache.set(spec.id, gltf.scene);
      } catch {
        // Fallback: sculpted multi-station coachbuilt mesh (replace by adding assets/cars/<id>.glb)
        this.cache.set(spec.id, null);
      }
    }
    const cached = this.cache.get(spec.id);
    if (cached) {
      baseRoot = this.prepareExternalGltf(cached.clone(true), spec);
    } else {
      baseRoot = this.buildCoachbuiltVehicle(spec);
    }
    this.applyCustomization(baseRoot, custom, spec);
    return baseRoot;
  }

  prepareExternalGltf(scene, spec) {
    const group = new THREE.Group();
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const targetLen = spec.body.length;
    const scale = targetLen / Math.max(size.z, size.x, 1);
    scene.scale.setScalar(scale);
    const scaledBox = new THREE.Box3().setFromObject(scene);
    scene.position.y -= scaledBox.min.y;
    group.add(scene);

    const paintMats = [];
    const rimMats = [];
    const brakeMats = [];
    const interiorMats = [];
    const headlightMats = [];
    const wheels = [];
    const frontPivots = [];

    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const n = obj.name.toLowerCase();
      if (obj.material && obj.material.isMeshStandardMaterial) {
        const mat = obj.material.clone();
        obj.material = mat;
        if (/body|paint|chassis|hood|door|fender/.test(n)) {
          mat.metalness = 0.72;
          mat.roughness = 0.18;
          paintMats.push(mat);
        } else if (/rim|wheel_alloy|spoke/.test(n)) rimMats.push(mat);
        else if (/brake_light|taillight/.test(n)) brakeMats.push(mat);
        else if (/interior|seat|dash/.test(n)) interiorMats.push(mat);
        else if (/headlight/.test(n)) headlightMats.push(mat);
      }
      if (/wheel_fl|wheel_fr|wheel_rl|wheel_rr/.test(n)) {
        wheels.push(obj);
        if (/fl|fr/.test(n)) frontPivots.push(obj);
      }
    });

    group.userData = { paintMats, rimMats, brakeMats, interiorMats, headlightMats, wheels, frontPivots, wheelStyleMeshes: {}, isExternalGltf: true, exhaustTips: [] };
    return group;
  }

  buildCoachbuiltVehicle(spec) {
    const b = spec.body;
    const root = new THREE.Group();
    const paintMats = [];
    const rimMats = [];
    const brakeMats = [];
    const interiorMats = [];
    const headlightMats = [];
    const wheels = [];
    const frontPivots = [];
    const wheelStyleMeshes = { MULTI: [], 'TWIN-5': [], AERO: [] };

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: spec.defaultPaint,
      metalness: 0.78,
      roughness: 0.19,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });
    paintMats.push(paintMat);

    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x16191d, metalness: 0.35, roughness: 0.42 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b141a, metalness: 0.1, roughness: 0.06, transmission: 0.42, transparent: true, opacity: 0.78, ior: 1.5 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.78, metalness: 0.08 });
    interiorMats.push(interiorMat);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.9, roughness: 0.2 });
    rimMats.push(rimMat);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, map: this.tireMap, roughness: 0.88, metalness: 0.04 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xf6fbff, emissive: 0xdff2ff, emissiveIntensity: 1.8 });
    headlightMats.push(headlightMat);
    const brakeMat = new THREE.MeshStandardMaterial({ color: 0x6b0b12, emissive: 0xff1a24, emissiveIntensity: 0.55 });
    brakeMats.push(brakeMat);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x8e969f, metalness: 0.86, roughness: 0.3 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd94d14, metalness: 0.45, roughness: 0.35 });

    const hw = b.width * 0.5;
    const hl = b.length * 0.5;

    // Sculpted side-profile extruded chassis (curved hood, fender haunches, fastback roofline)
    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-hl, b.rideHeight);
    sideProfile.lineTo(hl - 0.15, b.rideHeight);
    sideProfile.quadraticCurveTo(hl + 0.08, b.rideHeight + 0.06, hl + 0.02, b.rideHeight + 0.34);
    sideProfile.quadraticCurveTo(hl - 0.42, b.rideHeight + 0.58, b.cabinStart + b.cabinLen * 0.52, b.rideHeight + 0.62);
    sideProfile.lineTo(b.cabinStart + 0.3, b.rideHeight + 0.66);
    sideProfile.quadraticCurveTo(-hl + 0.28, b.rideHeight + 0.68, -hl - 0.04, b.rideHeight + 0.56);
    sideProfile.lineTo(-hl, b.rideHeight);

    const chassisGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: b.width - 0.14,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.065,
      bevelSegments: 5,
      curveSegments: 16,
    });
    chassisGeo.translate(0, 0, -(b.width - 0.14) / 2);
    chassisGeo.rotateY(-Math.PI / 2); // Align +Z as front
    const chassis = new THREE.Mesh(chassisGeo, paintMat);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    root.add(chassis);

    // Sculpted cabin greenhouse
    const cabProfile = new THREE.Shape();
    const cabBack = -hl + 0.62;
    const cabFront = b.cabinStart + b.cabinLen * 0.58;
    const roofY = b.height;
    const beltY = b.rideHeight + 0.58;
    cabProfile.moveTo(cabBack, beltY);
    cabProfile.quadraticCurveTo(cabBack + 0.48, roofY, b.cabinStart + 0.25, roofY);
    cabProfile.lineTo(cabFront - 0.62, roofY - 0.04);
    cabProfile.quadraticCurveTo(cabFront - 0.1, beltY + 0.18, cabFront, beltY);
    cabProfile.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(cabProfile, {
      depth: b.width * 0.72,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    cabGeo.translate(0, 0, -(b.width * 0.72) / 2);
    cabGeo.rotateY(-Math.PI / 2);
    const cabin = new THREE.Mesh(cabGeo, glassMat);
    cabin.castShadow = true;
    root.add(cabin);

    // Painted roof shell
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.68, 0.06, b.cabinLen * 0.54), paintMat);
    roofCap.position.set(0, roofY - 0.01, -0.18);
    roofCap.castShadow = true;
    root.add(roofCap);

    // Interior tub, dashboard, bucket seats & steering wheel (visible through glass + cockpit camera)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.66, 0.24, 0.36), interiorMat);
    dash.position.set(0, beltY + 0.08, 0.48);
    root.add(dash);

    const steeringRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 20), carbonMat);
    steeringRim.position.set(-0.32, beltY + 0.14, 0.26);
    steeringRim.rotation.x = -0.3;
    root.add(steeringRim);

    [-0.32, 0.32].forEach((sx) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.14), interiorMat);
      seat.position.set(sx, beltY + 0.04, -0.38);
      seat.rotation.x = -0.22;
      root.add(seat);
    });

    // Carbon front splitter, rear diffuser & side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.96, 0.06, 0.38), carbonMat);
    splitter.position.set(0, b.rideHeight + 0.02, hl - 0.08);
    root.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.88, 0.14, 0.32), carbonMat);
    diffuser.position.set(0, b.rideHeight + 0.08, -hl + 0.08);
    root.add(diffuser);

    [-hw + 0.06, hw - 0.06].forEach((x) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, b.wheelbase * 0.72), carbonMat);
      skirt.position.set(x, b.rideHeight + 0.06, 0);
      root.add(skirt);
    });

    // Rear aerodynamic wing
    if (b.wing > 0.08) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.92, 0.05, 0.28), carbonMat);
      blade.position.set(0, beltY + b.wing + 0.08, -hl + 0.2);
      blade.rotation.x = 0.12;
      blade.castShadow = true;
      root.add(blade);
      [-0.48, 0.48].forEach((x) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, b.wing + 0.12, 0.18), carbonMat);
        pylon.position.set(x, beltY + b.wing * 0.5, -hl + 0.2);
        root.add(pylon);
      });
    }

    // Side mirrors
    [-1, 1].forEach((side) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), paintMat);
      mirror.position.set(side * (hw - 0.03), beltY + 0.08, 0.48);
      mirror.castShadow = true;
      root.add(mirror);
    });

    // Headlight DRL blades & rear full-width taillight bar
    [-0.64, 0.64].forEach((x) => {
      const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), headlightMat);
      hlMesh.position.set(x, b.rideHeight + 0.42, hl - 0.04);
      root.add(hlMesh);
    });

    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.80, 0.07, 0.08), brakeMat);
    tailBar.position.set(0, b.rideHeight + 0.48, -hl + 0.02);
    root.add(tailBar);

    // Exhaust tips
    const exhaustTips = [];
    [-0.46, 0.46].forEach((x) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.18, 12), rimMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(x, b.rideHeight + 0.10, -hl - 0.03);
      root.add(tip);
      exhaustTips.push(tip.position.clone());
    });

    // Soft ambient contact shadow quad underneath car
    const shadowGeo = new THREE.PlaneGeometry(b.width * 1.16, b.length * 1.1);
    const shadowTexCanvas = document.createElement('canvas');
    shadowTexCanvas.width = 128; shadowTexCanvas.height = 128;
    const sctx = shadowTexCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 16, 64, 64, 62);
    sg.addColorStop(0, 'rgba(0,0,0,0.68)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowTexCanvas), transparent: true, depthWrite: false });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    root.add(shadowPlane);

    // 4 Independent Wheels with Steering Pivots, Brake Discs, Calipers & 3 Interchangeable Rim Styles
    const wheelPositions = [
      { x: -hw + 0.08, z: b.wheelbase * 0.5, front: true },
      { x: hw - 0.08, z: b.wheelbase * 0.5, front: true },
      { x: -hw + 0.08, z: -b.wheelbase * 0.5, front: false },
      { x: hw - 0.08, z: -b.wheelbase * 0.5, front: false },
    ];

    wheelPositions.forEach((wp) => {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, b.wheelRadius, wp.z);
      root.add(pivot);
      if (wp.front) frontPivots.push(pivot);

      const spinner = new THREE.Group();
      pivot.add(spinner);
      wheels.push(spinner);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(b.wheelRadius, b.wheelRadius, 0.27, 28), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      spinner.add(tire);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(b.wheelRadius * 0.62, b.wheelRadius * 0.62, 0.04, 20), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = wp.x > 0 ? -0.04 : 0.04;
      spinner.add(disc);

      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.10), caliperMat);
      cal.position.set(wp.x > 0 ? 0.02 : -0.02, 0.10, -0.06);
      pivot.add(cal);

      // Barrel
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(b.wheelRadius * 0.72, b.wheelRadius * 0.72, 0.28, 22), rimMat);
      barrel.rotation.z = Math.PI / 2;
      spinner.add(barrel);

      // Style 0: Multi-spoke
      const multiGroup = new THREE.Group();
      for (let s = 0; s < 10; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, b.wheelRadius * 1.28, 0.032), rimMat);
        sp.rotation.x = (s / 10) * Math.PI;
        sp.position.x = wp.x > 0 ? 0.125 : -0.125;
        multiGroup.add(sp);
      }
      spinner.add(multiGroup);
      wheelStyleMeshes.MULTI.push(multiGroup);

      // Style 1: Twin-5
      const twinGroup = new THREE.Group();
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2;
        [-0.08, 0.08].forEach((off) => {
          const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, b.wheelRadius * 0.65, 0.028), rimMat);
          sp.position.set(wp.x > 0 ? 0.125 : -0.125, Math.sin(a + off) * b.wheelRadius * 0.34, Math.cos(a + off) * b.wheelRadius * 0.34);
          sp.rotation.x = -a - off + Math.PI / 2;
          twinGroup.add(sp);
        });
      }
      twinGroup.visible = false;
      spinner.add(twinGroup);
      wheelStyleMeshes['TWIN-5'].push(twinGroup);

      // Style 2: Aero turbine
      const aeroGroup = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(b.wheelRadius * 0.68, b.wheelRadius * 0.68, 0.03, 18), carbonMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = wp.x > 0 ? 0.128 : -0.128;
      aeroGroup.add(plate);
      aeroGroup.visible = false;
      spinner.add(aeroGroup);
      wheelStyleMeshes.AERO.push(aeroGroup);
    });

    root.userData = {
      paintMats, rimMats, brakeMats, interiorMats, headlightMats,
      wheels, frontPivots, wheelStyleMeshes, exhaustTips, isExternalGltf: false,
    };
    return root;
  }

  applyCustomization(root, custom = {}, spec) {
    const ud = root.userData;
    if (!ud) return;
    if (custom.paint) ud.paintMats.forEach((m) => m.color.set(custom.paint));
    else if (spec) ud.paintMats.forEach((m) => m.color.set(spec.defaultPaint));
    if (custom.rim) ud.rimMats.forEach((m) => m.color.set(custom.rim));
    if (custom.interior) ud.interiorMats.forEach((m) => m.color.set(custom.interior));
    if (custom.headlight) {
      const col = custom.headlight === 'YELLOW' ? 0xffe48a : custom.headlight === 'XENON' ? 0xbbe2ff : 0xffffff;
      ud.headlightMats.forEach((m) => { m.color.setHex(col); m.emissive.setHex(col); });
    }
    const wStyle = custom.wheelStyle || 'MULTI';
    Object.entries(ud.wheelStyleMeshes || {}).forEach(([key, arr]) => {
      arr.forEach((m) => { m.visible = key === wStyle; });
    });
  }
}

/* ============================================================================
 * 6. TRACK BUILDER — CURVED FOREST HIGHWAY, SKY & WIND VEGETATION
 * ========================================================================== */

class TrackBuilder {
  constructor(scene, preset) {
    this.scene = scene;
    this.preset = preset;
    this.windUniforms = [];
    this.checkpoints = [];
    this.leaves = null;
    this.startLights = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.buildCurve();
    this.buildSkyAndLighting();
    this.buildTerrain();
    this.buildRoadSurface();
    this.buildStartAndFinish();
    this.buildForest();
    this.buildDriftingLeaves();
  }

  buildCurve() {
    // 1.85 km sweeping mountain forest highway with straights, tight curves, double hairpin & elevation changes
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.5, 110),
      new THREE.Vector3(18, 2.2, 220),
      new THREE.Vector3(82, 5.0, 310),
      new THREE.Vector3(175, 8.2, 345),
      new THREE.Vector3(260, 10.5, 310),
      new THREE.Vector3(310, 9.0, 225),
      new THREE.Vector3(270, 5.5, 145),
      new THREE.Vector3(215, 3.0, 90),
      new THREE.Vector3(250, 2.0, -10),
      new THREE.Vector3(340, 4.5, -90),
      new THREE.Vector3(365, 7.2, -205),
      new THREE.Vector3(295, 9.5, -310),
      new THREE.Vector3(175, 7.0, -345),
      new THREE.Vector3(65, 4.0, -290),
      new THREE.Vector3(-45, 2.2, -230),
      new THREE.Vector3(-140, 3.8, -310),
      new THREE.Vector3(-230, 5.5, -245),
      new THREE.Vector3(-220, 2.8, -110),
      new THREE.Vector3(-140, 1.0, -25),
    ];
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.45);
    this.length = this.curve.getLength();
    this.samples = [];
    const N = 420;
    for (let i = 0; i < N; i++) {
      const t = i / N;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
      this.samples.push({ t, point, tangent, right });
    }

    // Sequential checkpoints along the route (strict anti-shortcut validation)
    this.checkpoints = [];
    for (let i = 1; i <= APP_CONFIG.checkpointCount; i++) {
      const t = i / (APP_CONFIG.checkpointCount + 1);
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      this.checkpoints.push({ index: i, t, point, tangent, radius: APP_CONFIG.roadWidth * 0.92 });
    }
  }

  sampleTrackAt(x, z) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < this.samples.length; i++) {
      const p = this.samples[i].point;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const s = this.samples[bestIdx];
    const rel = new THREE.Vector3(x - s.point.x, 0, z - s.point.z);
    const lateral = rel.dot(s.right);
    return {
      t: s.t,
      point: s.point,
      tangent: s.tangent,
      right: s.right,
      lateral,
      dist: Math.sqrt(bestD2),
      groundY: s.point.y,
    };
  }

  getGridTransform(slotIndex) {
    // 2x2 staggered grid just behind start line (t ≈ 0.985 .. 0.992)
    const row = Math.floor(slotIndex / 2);
    const col = slotIndex % 2;
    const t = (1 - 0.008 - row * 0.006 + 1) % 1;
    const point = this.curve.getPointAt(t);
    const tangent = this.curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
    const latOffset = col === 0 ? -2.9 : 2.9;
    const pos = point.clone().addScaledVector(right, latOffset);
    pos.y = point.y;
    const yaw = Math.atan2(tangent.x, tangent.z);
    return { position: pos, yaw, tangent };
  }

  buildSkyAndLighting() {
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    const su = this.sky.material.uniforms;
    su.turbidity.value = 4.2;
    su.rayleigh.value = 1.65;
    su.mieCoefficient.value = 0.004;
    su.mieDirectionalG.value = 0.82;
    this.sunDir = new THREE.Vector3(0.55, 0.44, 0.65).normalize();
    su.sunPosition.value.copy(this.sunDir);
    this.scene.add(this.sky);

    // Distance atmospheric haze
    this.scene.fog = new THREE.FogExp2(0xbcd6e6, this.preset.fogDensity);

    // Key sun light with real PCF shadow mapping
    this.sunLight = new THREE.DirectionalLight(0xfff4df, 2.75);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(180);
    this.sunLight.castShadow = this.preset.shadows;
    this.sunLight.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky/forest hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0xaad4f5, 0x38522d, 0.95);
    this.scene.add(this.hemiLight);

    // Soft drifting cloud layer
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 512; cloudCanvas.height = 512;
    const ctx = cloudCanvas.getContext('2d');
    for (let i = 0; i < 42; i++) {
      const cx = Math.random() * 512;
      const cy = Math.random() * 512;
      const rad = 28 + Math.random() * 68;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.42)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
    }
    const cloudTex = new THREE.CanvasTexture(cloudCanvas);
    cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
    cloudTex.repeat.set(3, 3);
    this.cloudDome = new THREE.Mesh(
      new THREE.PlaneGeometry(3400, 3400),
      new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    this.cloudDome.rotation.x = Math.PI / 2;
    this.cloudDome.position.y = 260;
    this.cloudTex = cloudTex;
    this.group.add(this.cloudDome);
  }

  buildTerrain() {
    const floorMap = ProceduralPBR.createForestFloorMap(this.preset.anisotropy);
    const geo = new THREE.PlaneGeometry(1600, 1600, 128, 128);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const s = this.sampleTrackAt(x, z);
      const blend = clamp((s.dist - (APP_CONFIG.roadWidth * 0.55 + APP_CONFIG.shoulderWidth)) / 24, 0, 1);
      const hill = (Math.sin(x * 0.011) * Math.cos(z * 0.012) * 14 + Math.sin((x + z) * 0.005) * 20) * blend;
      const distRise = Math.max(0, (s.dist - 120) * 0.11);
      pos.setY(i, s.groundY - 0.12 + hill + distRise);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.96, metalness: 0.02 });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
  }

  buildRoadSurface() {
    const segs = this.preset.roadSegments;
    const hw = APP_CONFIG.roadWidth * 0.5;
    const shoulder = APP_CONFIG.shoulderWidth;
    const maps = ProceduralPBR.createAsphaltMaps(this.preset.anisotropy);

    const buildRibbon = (innerW, outerW, yOffset, mat, vRepeat = 1) => {
      const verts = [];
      const uvs = [];
      const idxs = [];
      for (let i = 0; i <= segs; i++) {
        const t = (i % segs) / segs;
        const p = this.curve.getPointAt(t);
        const tan = this.curve.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const l = p.clone().addScaledVector(right, innerW);
        const r = p.clone().addScaledVector(right, outerW);
        verts.push(l.x, l.y + yOffset, l.z, r.x, r.y + yOffset, r.z);
        const v = (i / segs) * vRepeat;
        uvs.push(0, v, 1, v);
        if (i < segs) {
          const b = i * 2;
          idxs.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idxs);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      return m;
    };

    // Main PBR asphalt
    const roadMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      bumpMap: maps.bumpMap,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.group.add(buildRibbon(-hw, hw, 0.02, roadMat, 1));

    // Dirt/gravel road shoulders
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x5c5346, roughness: 0.96 });
    this.group.add(buildRibbon(-hw - shoulder, -hw + 0.08, -0.02, shoulderMat, 1));
    this.group.add(buildRibbon(hw - 0.08, hw + shoulder, -0.02, shoulderMat, 1));

    // Red/white racing curbs
    const curbMat = new THREE.MeshStandardMaterial({ map: ProceduralPBR.createCurbMap(), roughness: 0.72 });
    this.group.add(buildRibbon(-hw - 0.55, -hw + 0.05, 0.05, curbMat, 4));
    this.group.add(buildRibbon(hw - 0.05, hw + 0.55, 0.05, curbMat, 4));

    // Steel roadside guardrails & reflective chevron signs on curves
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.75, roughness: 0.36 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x454d55, metalness: 0.6, roughness: 0.5 });
    const postCount = segs;
    const postGeo = new THREE.BoxGeometry(0.16, 0.85, 0.16);
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
    const railGeo = new THREE.BoxGeometry(0.10, 0.26, 6.2);
    const rails = new THREE.InstancedMesh(railGeo, railMat, postCount);
    const dummy = new THREE.Object3D();

    let pIdx = 0;
    const signMat = new THREE.MeshStandardMaterial({ color: 0xffc824, emissive: 0x553d00, roughness: 0.4 });
    const signGeo = new THREE.BoxGeometry(0.85, 0.65, 0.06);

    for (let i = 0; i < segs; i += 2) {
      const t = i / segs;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      const nextTan = this.curve.getTangentAt((t + 0.015) % 1).normalize();
      const curvature = tan.clone().cross(nextTan).y;

      [-1, 1].forEach((side) => {
        if (pIdx >= postCount) return;
        const rp = p.clone().addScaledVector(right, side * (hw + shoulder - 0.2));
        dummy.position.set(rp.x, rp.y + 0.42, rp.z);
        dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(pIdx, dummy.matrix);

        dummy.position.y = rp.y + 0.62;
        rails.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      });

      // Add reflective curve warning signs on tight corners
      if (Math.abs(curvature) > 0.095 && i % 6 === 0) {
        const outside = curvature > 0 ? -1 : 1;
        const sp = p.clone().addScaledVector(right, outside * (hw + shoulder + 0.6));
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(sp.x, sp.y + 1.65, sp.z);
        sign.rotation.y = Math.atan2(-tan.x, -tan.z);
        sign.castShadow = true;
        this.group.add(sign);
      }
    }
    posts.count = rails.count = pIdx;
    this.group.add(posts, rails);
  }

  buildStartAndFinish() {
    const p0 = this.curve.getPointAt(0);
    const t0 = this.curve.getTangentAt(0).normalize();
    const yaw0 = Math.atan2(t0.x, t0.z);

    const gantryGroup = new THREE.Group();
    gantryGroup.position.copy(p0);
    gantryGroup.rotation.y = yaw0;

    // Checkered road finish strip
    const checker = new THREE.Mesh(
      new THREE.PlaneGeometry(APP_CONFIG.roadWidth, 3.2),
      new THREE.MeshStandardMaterial({ map: ProceduralPBR.createCheckeredMap(), roughness: 0.72 })
    );
    checker.rotation.x = -Math.PI / 2;
    checker.position.y = 0.05;
    checker.receiveShadow = true;
    gantryGroup.add(checker);

    // Overhead truss gantry
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, metalness: 0.78, roughness: 0.32 });
    const spanW = APP_CONFIG.roadWidth + 4.4;
    [-spanW * 0.5, spanW * 0.5].forEach((x) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 7.2, 0.65), steelMat);
      pillar.position.set(x, 3.6, 0);
      pillar.castShadow = true;
      gantryGroup.add(pillar);
    });
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(spanW + 0.6, 1.5, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x14181e, emissive: 0x200a03, roughness: 0.45 })
    );
    banner.position.set(0, 6.8, 0);
    banner.castShadow = true;
    gantryGroup.add(banner);

    // Checkered overhead strip
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(spanW, 0.6),
      new THREE.MeshBasicMaterial({ map: ProceduralPBR.createCheckeredMap() })
    );
    topStrip.position.set(0, 6.8, 0.29);
    gantryGroup.add(topStrip);

    // 5 Race start lights on gantry
    this.startLights = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x1c1f24, emissive: 0x000000, emissiveIntensity: 2 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), m);
      lamp.position.set((i - 2) * 1.15, 5.75, 0.26);
      gantryGroup.add(lamp);
      this.startLights.push(m);
    }

    // Roadside racing flags
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, roughness: 0.7, side: THREE.DoubleSide });
    for (let f = -3; f <= 3; f += 6) {
      [-spanW * 0.5 - 1.2, spanW * 0.5 + 1.2].forEach((x) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5.0, 8), steelMat);
        pole.position.set(x, 2.5, f);
        gantryGroup.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), flagMat);
        flag.position.set(x + 0.55, 3.8, f);
        gantryGroup.add(flag);
      });
    }

    this.group.add(gantryGroup);
  }

  injectWindShader(material, strength = 0.22) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.uniforms.uWind = { value: strength };
      this.windUniforms.push(shader.uniforms);
      shader.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hMask = clamp((transformed.y) * 0.16, 0.0, 1.0);
        vec4 wOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.45 + wOrigin.x * 0.08 + wOrigin.z * 0.07) * uWind * hMask;
        transformed.x += sway;
        transformed.z += cos(uTime * 1.15 + wOrigin.z * 0.09) * uWind * 0.65 * hMask;`
      );
    };
    return material;
  }

  buildForest() {
    const minClear = APP_CONFIG.roadWidth * 0.5 + APP_CONFIG.shoulderWidth + 3.2;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const pickSpot = (spread = 390, extraClear = 0) => {
      for (let attempt = 0; attempt < 24; attempt++) {
        const x = (Math.random() - 0.5) * spread * 2.15;
        const z = (Math.random() - 0.5) * spread * 2.05;
        const s = this.sampleTrackAt(x, z);
        if (s.dist > minClear + extraClear) {
          const blend = clamp((s.dist - (APP_CONFIG.roadWidth * 0.55 + APP_CONFIG.shoulderWidth)) / 24, 0, 1);
          const hill = (Math.sin(x * 0.011) * Math.cos(z * 0.012) * 14 + Math.sin((x + z) * 0.005) * 20) * blend;
          const distRise = Math.max(0, (s.dist - 120) * 0.11);
          return { x, z, y: s.groundY - 0.25 + hill + distRise, dist: s.dist };
        }
      }
      return null;
    };

    const pineCount = Math.floor(this.preset.trees * 0.62);
    const oakCount = this.preset.trees - pineCount;

    // 1. Tall pine trees (detailed trunk + 3 layered swaying foliage tiers)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.96 });
    const pineLeafMat = this.injectWindShader(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }), 0.22);
    const pineTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.42, 7.2, 7), trunkMat, pineCount);
    const pineC1 = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 6.2, 9), pineLeafMat, pineCount);
    const pineC2 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.5, 5.2, 9), pineLeafMat, pineCount);
    const pineC3 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 4.0, 8), pineLeafMat, pineCount);
    pineTrunk.castShadow = pineC1.castShadow = pineC2.castShadow = this.preset.shadows;

    let idx = 0;
    for (let i = 0; i < pineCount; i++) {
      const p = pickSpot(430, 1.5);
      if (!p) continue;
      const s = 0.85 + Math.random() * 1.35;
      const rot = Math.random() * Math.PI * 2;
      color.setHSL(0.30 + (Math.random() - 0.5) * 0.05, 0.42, 0.19 + Math.random() * 0.09);

      dummy.position.set(p.x, p.y + 3.4 * s, p.z); dummy.rotation.set(0, rot, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
      pineTrunk.setMatrixAt(idx, dummy.matrix);
      dummy.position.y = p.y + 6.4 * s; dummy.updateMatrix(); pineC1.setMatrixAt(idx, dummy.matrix); pineC1.setColorAt(idx, color);
      dummy.position.y = p.y + 9.4 * s; dummy.updateMatrix(); pineC2.setMatrixAt(idx, dummy.matrix); pineC2.setColorAt(idx, color);
      dummy.position.y = p.y + 12.1 * s; dummy.updateMatrix(); pineC3.setMatrixAt(idx, dummy.matrix); pineC3.setColorAt(idx, color);
      idx++;
    }
    pineTrunk.count = pineC1.count = pineC2.count = pineC3.count = idx;
    this.group.add(pineTrunk, pineC1, pineC2, pineC3);

    // 2. Broadleaf forest oaks
    const oakLeafMat = this.injectWindShader(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }), 0.28);
    const oakTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.54, 5.8, 8), trunkMat, oakCount);
    const oakCanopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.4, 1), oakLeafMat, oakCount);
    oakTrunk.castShadow = oakCanopy.castShadow = this.preset.shadows;

    let oIdx = 0;
    for (let i = 0; i < oakCount; i++) {
      const p = pickSpot(410, 2.0);
      if (!p) continue;
      const s = 0.8 + Math.random() * 1.15;
      color.setHSL(0.24 + (Math.random() - 0.5) * 0.08, 0.45, 0.24 + Math.random() * 0.11);
      dummy.position.set(p.x, p.y + 2.8 * s, p.z); dummy.rotation.set(0, Math.random() * 6.28, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
      oakTrunk.setMatrixAt(oIdx, dummy.matrix);
      dummy.position.y = p.y + 6.9 * s; dummy.scale.set(s * 1.12, s * 0.86, s * 1.12); dummy.updateMatrix();
      oakCanopy.setMatrixAt(oIdx, dummy.matrix); oakCanopy.setColorAt(oIdx, color);
      oIdx++;
    }
    oakTrunk.count = oakCanopy.count = oIdx;
    this.group.add(oakTrunk, oakCanopy);

    // 3. Roadside bushes, ferns & mossy boulders
    const bushMat = this.injectWindShader(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 0.14);
    const bushes = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.05, 0), bushMat, this.preset.bushes);
    let bIdx = 0;
    for (let i = 0; i < this.preset.bushes; i++) {
      const p = pickSpot(390, -1.2);
      if (!p) continue;
      const s = 0.55 + Math.random() * 1.15;
      dummy.position.set(p.x, p.y + s * 0.35, p.z); dummy.rotation.set(0, Math.random() * 6.28, 0); dummy.scale.set(s * 1.2, s * 0.72, s); dummy.updateMatrix();
      bushes.setMatrixAt(bIdx, dummy.matrix);
      color.setHSL(0.27 + (Math.random() - 0.5) * 0.06, 0.44, 0.22 + Math.random() * 0.1);
      bushes.setColorAt(bIdx, color);
      bIdx++;
    }
    bushes.count = bIdx;
    this.group.add(bushes);

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x676b69, roughness: 0.94, metalness: 0.04 });
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.15, 0), rockMat, this.preset.rocks);
    let rIdx = 0;
    for (let i = 0; i < this.preset.rocks; i++) {
      const p = pickSpot(380, -0.5);
      if (!p) continue;
      const s = 0.45 + Math.random() * 1.65;
      dummy.position.set(p.x, p.y + s * 0.28, p.z); dummy.rotation.set(Math.random(), Math.random() * 6.28, Math.random()); dummy.scale.set(s * 1.3, s * 0.65, s); dummy.updateMatrix();
      rocks.setMatrixAt(rIdx++, dummy.matrix);
    }
    rocks.count = rIdx;
    this.group.add(rocks);

    // 4. Swaying grass tufts (scaled by preset)
    if (this.preset.grass > 0) {
      const grassMat = this.injectWindShader(new THREE.MeshStandardMaterial({ color: 0x4b7433, roughness: 0.9, side: THREE.DoubleSide }), 0.3);
      const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.75, 3), grassMat, this.preset.grass);
      let gIdx = 0;
      for (let i = 0; i < this.preset.grass; i++) {
        const s = this.samples[Math.floor(Math.random() * this.samples.length)];
        const side = Math.random() < 0.5 ? -1 : 1;
        const lat = side * (APP_CONFIG.roadWidth * 0.5 + 1.4 + Math.random() * 16);
        dummy.position.set(s.point.x + s.right.x * lat, s.point.y + 0.28, s.point.z + s.right.z * lat);
        dummy.rotation.set(0, Math.random() * 6.28, 0);
        dummy.scale.setScalar(0.7 + Math.random() * 0.8);
        dummy.updateMatrix();
        grass.setMatrixAt(gIdx++, dummy.matrix);
      }
      grass.count = gIdx;
      this.group.add(grass);
    }
  }

  buildDriftingLeaves() {
    const count = this.preset.leaves;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 140;
      pos[i * 3 + 1] = 2 + Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xd4a346, size: 0.28, transparent: true, opacity: 0.78 });
    this.leaves = new THREE.Points(geo, mat);
    this.group.add(this.leaves);
  }

  setStartLights(countRed, isGreen) {
    this.startLights.forEach((m, i) => {
      if (isGreen) {
        m.color.setHex(0x10b981);
        m.emissive.setHex(0x10b981);
      } else if (i < countRed) {
        m.color.setHex(0xef4444);
        m.emissive.setHex(0xef4444);
      } else {
        m.color.setHex(0x1c1f24);
        m.emissive.setHex(0x000000);
      }
    });
  }

  update(time, dt, focusPos) {
    for (const u of this.windUniforms) u.uTime.value = time;
    this.cloudTex.offset.x += dt * 0.004;
    this.cloudTex.offset.y += dt * 0.002;

    if (focusPos) {
      this.sunLight.position.copy(focusPos).addScaledVector(this.sunDir, 120);
      this.sunLight.target.position.copy(focusPos);
      this.leaves.position.set(focusPos.x, 0, focusPos.z);
    }

    const pos = this.leaves.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) + dt * (1.8 + Math.sin(time + i) * 0.9);
      let y = pos.getY(i) - dt * 0.9;
      if (y < 0.2) y = 14 + Math.random() * 4;
      if (x > 70) x = -70;
      pos.setX(i, x);
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.sky, this.sunLight, this.sunLight.target, this.hemiLight, this.group);
  }
}

/* ============================================================================
 * 7. PARTICLE & SKID MARK SYSTEM
 * ========================================================================== */

class ParticleAndSkidSystem {
  constructor(scene, maxParticles = 400) {
    this.scene = scene;
    this.max = maxParticles;
    this.particles = [];
    const geo = new THREE.SphereGeometry(0.28, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xe6e8eb, transparent: true, opacity: 0.45, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.cursor = 0;
    this.dummy = new THREE.Object3D();

    // Persistent tire skid quads
    this.maxSkids = 340;
    this.skids = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.28, 0.95),
      new THREE.MeshBasicMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.48, depthWrite: false }),
      this.maxSkids
    );
    this.skidCursor = 0;
    this.scene.add(this.skids);
  }

  spawn(pos, vel, size = 1, life = 0.85, colorHex = 0xe8eaed) {
    const i = this.cursor++ % this.max;
    this.particles[i] = { pos: pos.clone(), vel: vel.clone(), life, maxLife: life, size };
    this.mesh.setColorAt(i, new THREE.Color(colorHex));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  addSkid(pos, yaw) {
    const i = this.skidCursor++ % this.maxSkids;
    this.dummy.position.set(pos.x, pos.y + 0.045, pos.z);
    this.dummy.rotation.set(-Math.PI / 2, 0, yaw);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.skids.setMatrixAt(i, this.dummy.matrix);
    this.skids.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (!p || p.life <= 0) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      p.vel.y += dt * 0.8;
      const frac = clamp(p.life / p.maxLife, 0, 1);
      this.dummy.position.copy(p.pos);
      this.dummy.scale.setScalar(p.size * (1.8 - frac * 0.9));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ============================================================================
 * 8. VEHICLE PHYSICS & COLLISION ENGINE
 * ========================================================================== */

class VehiclePhysicsEngine {
  static createState(spec, spawn) {
    return {
      spec,
      pos: spawn.position.clone(),
      vel: new THREE.Vector3(),
      yaw: spawn.yaw,
      yawRate: 0,
      steerAngle: 0,
      speed: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      gear: 1,
      rpm: 950,
      wheelSpin: 0,
      pitch: 0,
      roll: 0,
      drifting: false,
      slipIntensity: 0,
      braking: false,
      handbrake: false,
      throttle: 0,
      onShoulder: false,
      nextCheckpoint: 1,
      progressT: 0,
      totalProgress: 0,
      finished: false,
      finishTimeMs: null,
    };
  }

  static step(st, input, track, settings, dt, particles, audio) {
    const ph = st.spec.physics;
    const sens = settings.data.steerSens;
    const assist = settings.data.steerAssist;

    // 1. Speed-sensitive steering smoothing & return-to-center
    const speedFactor = clamp(1 - Math.abs(st.forwardSpeed) / (ph.maxSpeedMs * 1.18), 0.32, 1.0);
    const targetSteer = clamp(-input.steer * sens, -1, 1) * ph.steerMax * speedFactor;
    const steerLerp = Math.abs(input.steer) > 0.04 ? 9.5 : 7.5;
    st.steerAngle = damp(st.steerAngle, targetSteer, steerLerp, dt);

    const fwd = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    const right = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));

    st.forwardSpeed = st.vel.dot(fwd);
    st.lateralSpeed = st.vel.dot(right);
    st.throttle = input.throttle;
    st.handbrake = input.handbrake;
    st.braking = input.brake > 0.05 && st.forwardSpeed > 1.2;

    // 2. Engine force, braking, reverse & aerodynamic drag
    let driveForce = 0;
    if (input.reverse && st.forwardSpeed <= 2.5) {
      driveForce = -ph.engineForce * 0.48 * Math.max(input.brake, input.throttle, 0.7);
    } else if (input.throttle > 0.01) {
      const speedNorm = clamp(st.forwardSpeed / ph.maxSpeedMs, 0, 1);
      const torqueCurve = 1.12 - speedNorm * 0.56;
      driveForce = ph.engineForce * torqueCurve * input.throttle;
    }

    if (input.brake > 0.01 && !input.reverse) {
      if (st.forwardSpeed > 1.0) {
        driveForce -= ph.brakeForce * input.brake;
      } else {
        driveForce -= ph.engineForce * 0.42 * input.brake;
      }
    }

    if (input.handbrake) {
      driveForce -= Math.sign(st.forwardSpeed) * ph.brakeForce * 0.55;
    }

    const dragForce = ph.dragCoeff * st.forwardSpeed * Math.abs(st.forwardSpeed) * 0.5;
    const rollResist = st.forwardSpeed * (st.onShoulder ? 220 : 48);
    const accelLong = (driveForce - dragForce - rollResist) / ph.mass;
    st.forwardSpeed += accelLong * dt;
    st.forwardSpeed = clamp(st.forwardSpeed, -24, ph.maxSpeedMs);

    // 3. Yaw & real slip-angle drifting physics
    const turnDir = st.forwardSpeed >= -0.2 ? 1 : -1;
    const targetYawRate = st.steerAngle * clamp(Math.abs(st.forwardSpeed) / 9.5, 0, 1) * 2.75 * turnDir;
    const driftActive = (input.handbrake || Math.abs(st.lateralSpeed) > 3.6) && Math.abs(st.forwardSpeed) > 10;
    const grip = driftActive ? ph.driftGrip : ph.gripLat;
    const gripMult = st.onShoulder ? 0.68 : 1.0;

    st.yawRate = damp(st.yawRate, targetYawRate * (input.handbrake ? 1.38 : 1.0), driftActive ? 5.2 : 9.0, dt);
    if (assist > 0 && !input.handbrake) {
      st.yawRate *= 1 - assist * 0.14 * clamp(Math.abs(st.lateralSpeed) / 14, 0, 1);
    }
    st.yaw += st.yawRate * dt;

    // Lateral tire traction (produces real slide & counter-steer drift)
    st.lateralSpeed *= Math.exp(-grip * gripMult * dt);
    if (driftActive) {
      st.lateralSpeed -= st.steerAngle * Math.abs(st.forwardSpeed) * (input.handbrake ? 0.16 : 0.08) * dt * 6;
    }

    const newFwd = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    const newRight = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));
    st.vel.copy(newFwd).multiplyScalar(st.forwardSpeed).addScaledVector(newRight, st.lateralSpeed);
    st.speed = st.vel.length();

    // 4. Advance position & snap to highway elevation
    st.pos.addScaledVector(st.vel, dt);
    const road = track.sampleTrackAt(st.pos.x, st.pos.z);
    st.pos.y = damp(st.pos.y, road.groundY, 18, dt);

    const hw = APP_CONFIG.roadWidth * 0.5;
    st.onShoulder = Math.abs(road.lateral) > hw;

    // Guardrail barrier sliding restitution (keeps cars on the forest highway)
    const maxLat = hw + APP_CONFIG.shoulderWidth - 0.55;
    if (Math.abs(road.lateral) > maxLat) {
      const sign = Math.sign(road.lateral);
      const push = Math.abs(road.lateral) - maxLat;
      st.pos.addScaledVector(road.right, -sign * push);
      const normalVel = st.vel.dot(road.right) * sign;
      if (normalVel > 0) {
        st.vel.addScaledVector(road.right, -sign * normalVel * 1.28);
        st.vel.multiplyScalar(0.92);
        if (normalVel > 4.5 && audio) audio.playCollision(clamp(normalVel / 22, 0.2, 0.85));
        if (normalVel > 3.5 && particles) {
          particles.spawn(st.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(0, 2.5, 0), 1.0, 0.5, 0xffc066);
        }
      }
    }

    // 5. Gearbox & RPM simulation
    const absMs = Math.abs(st.forwardSpeed);
    const prevGear = st.gear;
    if (st.forwardSpeed < -0.5) {
      st.gear = -1;
      st.rpm = clamp(950 + absMs * 240, 950, ph.redline);
    } else {
      const ratioIdx = clamp(Math.floor((absMs / ph.maxSpeedMs) * ph.gearRatios.length), 0, ph.gearRatios.length - 1);
      st.gear = ratioIdx + 1;
      const gTop = ((ratioIdx + 1) / ph.gearRatios.length) * ph.maxSpeedMs;
      const gBot = (ratioIdx / ph.gearRatios.length) * ph.maxSpeedMs;
      const gFrac = clamp((absMs - gBot) / Math.max(gTop - gBot, 1), 0.14, 1.02);
      st.rpm = damp(st.rpm, 1000 + gFrac * (ph.redline - 1000) + input.throttle * 340, 12, dt);
      if (st.gear > prevGear && st.gear > 1 && audio) {
        audio.playShiftPop();
        if (particles) {
          particles.spawn(st.pos.clone().addScaledVector(newFwd, -2.2).add(new THREE.Vector3(0, 0.35, 0)), st.vel.clone().multiplyScalar(0.2), 0.55, 0.14, 0xff8c2b);
        }
      }
    }

    // 6. Body pitch (squat/dive), roll & wheel rotation
    const targetPitch = clamp(-accelLong * 0.0042, -0.055, 0.055);
    const targetRoll = clamp(st.lateralSpeed * 0.0085 + st.yawRate * 0.025, -0.085, 0.085);
    st.pitch = damp(st.pitch, targetPitch, 8, dt);
    st.roll = damp(st.roll, targetRoll, 8, dt);
    st.wheelSpin += (st.forwardSpeed / st.spec.body.wheelRadius) * dt;

    // 7. Drift slip intensity, smoke & skid marks
    st.slipIntensity = clamp(Math.abs(st.lateralSpeed) / 9.0 + (input.handbrake && absMs > 6 ? 0.5 : 0), 0, 1);
    st.drifting = st.slipIntensity > 0.28 && absMs > 8;
    if ((st.drifting || st.onShoulder && absMs > 12) && particles) {
      const rearL = st.pos.clone().addScaledVector(newFwd, -1.35).addScaledVector(newRight, -0.82);
      const rearR = st.pos.clone().addScaledVector(newFwd, -1.35).addScaledVector(newRight, 0.82);
      if (st.drifting) {
        particles.addSkid(rearL, -st.yaw);
        particles.addSkid(rearR, -st.yaw);
      }
      if (Math.random() < 0.72) {
        const col = st.onShoulder ? 0x9d8a6e : 0xe4e8ec;
        particles.spawn(rearL, new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.0, (Math.random() - 0.5) * 1.4), 1.15, 0.75, col);
        particles.spawn(rearR, new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.0, (Math.random() - 0.5) * 1.4), 1.15, 0.75, col);
      }
    }

    // 8. Sequential Checkpoint & Progress Tracking
    st.progressT = road.t;
    const cp = track.checkpoints[st.nextCheckpoint - 1];
    if (cp && st.pos.distanceTo(cp.point) < cp.radius + 3.5) {
      st.nextCheckpoint++;
    }
    st.totalProgress = Math.min(1, (st.nextCheckpoint - 1) / (APP_CONFIG.checkpointCount + 1) + road.t * 0.06);
  }

  static resolveCarCollision(a, b, audio, particles) {
    // Oriented bounding-radius impulse resolution with normal restitution & yaw response
    const minDist = (a.spec.body.width + b.spec.body.width) * 0.62;
    const delta = b.pos.clone().sub(a.pos);
    delta.y = 0;
    const dist = delta.length();
    if (dist <= 0.001 || dist >= minDist) return 0;

    const normal = delta.divideScalar(dist);
    const overlap = minDist - dist;
    const totalMass = a.spec.physics.mass + b.spec.physics.mass;
    const invA = b.spec.physics.mass / totalMass;
    const invB = a.spec.physics.mass / totalMass;

    // Separate cars without ghosting through each other
    a.pos.addScaledVector(normal, -overlap * invA * 1.02);
    b.pos.addScaledVector(normal, overlap * invB * 1.02);

    const relVel = b.vel.clone().sub(a.vel);
    const sepVel = relVel.dot(normal);
    if (sepVel > 0) return 0;

    const restitution = 0.34;
    const impulse = (-(1 + restitution) * sepVel) / (1 / a.spec.physics.mass + 1 / b.spec.physics.mass);
    const impulseVec = normal.clone().multiplyScalar(impulse);

    a.vel.addScaledVector(impulseVec, -1 / a.spec.physics.mass);
    b.vel.addScaledVector(impulseVec, 1 / b.spec.physics.mass);
    a.yawRate += normal.x * 0.22;
    b.yawRate -= normal.x * 0.22;

    const impactStrength = clamp(Math.abs(sepVel) / 18, 0.2, 1.0);
    if (audio) audio.playCollision(impactStrength);
    if (particles) {
      const hitPos = a.pos.clone().lerp(b.pos, 0.5).add(new THREE.Vector3(0, 0.65, 0));
      for (let i = 0; i < 6; i++) {
        particles.spawn(hitPos, new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6), 0.7, 0.45, 0xffd180);
      }
    }
    return impactStrength;
  }
}

/* ============================================================================
 * 9. CAMERA SYSTEM (4 DRIVING MODES + CINEMATIC ORBITS)
 * ========================================================================== */

class CameraSystem {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0; // 0: Chase, 1: Close Chase, 2: Hood, 3: Cockpit
    this.names = ['CHASE', 'CLOSE', 'HOOD', 'COCKPIT'];
    this.currentPos = new THREE.Vector3(0, 4, -8);
    this.currentLook = new THREE.Vector3();
    this.shake = 0;
  }

  addShake(amount) {
    this.shake = Math.min(1.0, this.shake + amount);
  }

  cycleMode() {
    this.mode = (this.mode + 1) % 4;
    return this.names[this.mode];
  }

  updateDriving(st, dt) {
    const fwd = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    const right = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));
    const speedRatio = clamp(st.speed / st.spec.physics.maxSpeedMs, 0, 1);

    let desiredPos, desiredLook, targetFov;
    if (this.mode === 0) {
      desiredPos = st.pos.clone().addScaledVector(fwd, -7.8 - speedRatio * 1.4).addScaledVector(right, st.lateralSpeed * 0.14);
      desiredPos.y = st.pos.y + 3.05 + speedRatio * 0.25;
      desiredLook = st.pos.clone().addScaledVector(fwd, 9.0);
      desiredLook.y = st.pos.y + 1.2;
      targetFov = 58 + speedRatio * 16;
    } else if (this.mode === 1) {
      desiredPos = st.pos.clone().addScaledVector(fwd, -5.2).addScaledVector(right, st.lateralSpeed * 0.08);
      desiredPos.y = st.pos.y + 2.05;
      desiredLook = st.pos.clone().addScaledVector(fwd, 10.0);
      desiredLook.y = st.pos.y + 1.05;
      targetFov = 62 + speedRatio * 14;
    } else if (this.mode === 2) {
      desiredPos = st.pos.clone().addScaledVector(fwd, 1.15);
      desiredPos.y = st.pos.y + st.spec.body.height - 0.12;
      desiredLook = st.pos.clone().addScaledVector(fwd, 28.0);
      desiredLook.y = st.pos.y + 0.9;
      targetFov = 66 + speedRatio * 12;
    } else {
      desiredPos = st.pos.clone().addScaledVector(fwd, 0.05).addScaledVector(right, -0.32);
      desiredPos.y = st.pos.y + st.spec.body.height - 0.18;
      desiredLook = st.pos.clone().addScaledVector(fwd, 26.0);
      desiredLook.y = st.pos.y + st.spec.body.height - 0.24;
      targetFov = 70 + speedRatio * 8;
    }

    const stiffness = this.mode >= 2 ? 26 : 10.5;
    this.currentPos.lerp(desiredPos, 1 - Math.exp(-stiffness * dt));
    this.currentLook.lerp(desiredLook, 1 - Math.exp(-14 * dt));
    this.camera.fov = damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    this.shake = Math.max(0, this.shake - dt * 2.8);
    const jx = (Math.random() - 0.5) * this.shake * 0.35;
    const jy = (Math.random() - 0.5) * this.shake * 0.25;
    this.camera.position.set(this.currentPos.x + jx, this.currentPos.y + jy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }

  updateOrbit(targetPos, time, radius = 6.8, height = 2.15, speed = 0.22) {
    const a = time * speed;
    this.camera.position.set(
      targetPos.x + Math.sin(a) * radius,
      targetPos.y + height + Math.sin(time * 0.4) * 0.22,
      targetPos.z + Math.cos(a) * radius
    );
    this.camera.lookAt(targetPos.x, targetPos.y + 0.85, targetPos.z);
    this.camera.fov = damp(this.camera.fov, 48, 4, 0.016);
    this.camera.updateProjectionMatrix();
  }
}

/* ============================================================================
 * 10. ROOM REGISTRY CLIENT & MULTIPLAYER MANAGER (PeerJS)
 * ========================================================================== */

class RoomRegistryClient {
  constructor() {
    this.useFirebase = Boolean(APP_CONFIG.firebaseDbUrl);
  }

  async createRoom(code, hostPeerId) {
    if (this.useFirebase) {
      const url = `${APP_CONFIG.firebaseDbUrl.replace(/\/$/, '')}/rooms/${code}.json`;
      const check = await fetch(url).then((r) => r.json());
      if (check && Date.now() - check.createdAt < 3600000) return { ok: false, error: 'duplicate' };
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, hostPeerId, createdAt: Date.now(), updatedAt: Date.now(), status: 'lobby', playerCount: 1, maxPlayers: APP_CONFIG.maxPlayers }),
      });
      return { ok: res.ok };
    }
    const res = await fetch(APP_CONFIG.roomApiBase, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, hostPeerId }),
    });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  }

  async lookupRoom(code) {
    if (this.useFirebase) {
      const url = `${APP_CONFIG.firebaseDbUrl.replace(/\/$/, '')}/rooms/${code}.json`;
      const data = await fetch(url).then((r) => r.json());
      if (!data) return { ok: false, error: 'not_found' };
      if (Date.now() - data.updatedAt > 600000) return { ok: false, error: 'expired' };
      return { ok: true, data };
    }
    const res = await fetch(`${APP_CONFIG.roomApiBase}/${code}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || 'not_found' };
    return { ok: true, data };
  }

  async updateRoom(code, patch) {
    try {
      if (this.useFirebase) {
        const url = `${APP_CONFIG.firebaseDbUrl.replace(/\/$/, '')}/rooms/${code}.json`;
        await fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...patch, updatedAt: Date.now() }),
        });
      } else {
        await fetch(`${APP_CONFIG.roomApiBase}/${code}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
      }
    } catch { /* silent best effort */ }
  }

  async deleteRoom(code) {
    try {
      if (this.useFirebase) {
        await fetch(`${APP_CONFIG.firebaseDbUrl.replace(/\/$/, '')}/rooms/${code}.json`, { method: 'DELETE' });
      } else {
        await fetch(`${APP_CONFIG.roomApiBase}/${code}`, { method: 'DELETE' });
      }
    } catch { /* silent */ }
  }
}

class MultiplayerManager {
  constructor(callbacks) {
    this.cb = callbacks;
    this.registry = new RoomRegistryClient();
    this.peer = null;
    this.connections = new Map(); // peerId -> DataConnection (host side)
    this.hostConn = null;         // client side
    this.isHost = false;
    this.roomCode = '';
    this.myPeerId = '';
    this.players = [];            // authoritative list
    this.heartbeatTimer = null;
    this.raceStarted = false;
  }

  generateCode() {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }

  async initPeer() {
    if (!window.Peer) throw new Error('PeerJS failed to load. Check your internet connection.');
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(APP_CONFIG.peerOptions);
      const timer = setTimeout(() => reject(new Error('PeerJS signaling timed out.')), 10000);
      peer.on('open', (id) => {
        clearTimeout(timer);
        this.peer = peer;
        this.myPeerId = id;
        resolve(id);
      });
      peer.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(err?.message || 'PeerJS connection failed.'));
      });
    });
  }

  async createRoom(playerName) {
    if (location.protocol === 'file:') {
      throw new Error('Room directory requires running server.js (http://localhost:3000), not file://');
    }
    this.destroy();
    await this.initPeer();
    this.isHost = true;

    let code = '';
    for (let i = 0; i < 6; i++) {
      const candidate = this.generateCode();
      const res = await this.registry.createRoom(candidate, this.myPeerId);
      if (res.ok) { code = candidate; break; }
    }
    if (!code) throw new Error('Could not register a unique 6-digit room code. Is server.js running?');

    this.roomCode = code;
    this.raceStarted = false;
    this.players = [{
      id: this.myPeerId,
      name: playerName || 'Host Driver',
      isHost: true,
      ready: false,
      vehicleLocked: false,
      carId: VEHICLE_CATALOG[0].id,
      custom: { paint: VEHICLE_CATALOG[0].defaultPaint, rim: '#c8d0d8', interior: '#1d2126', wheelStyle: 'MULTI', headlight: 'LED' },
      slot: 0,
      finished: false,
      finishTimeMs: null,
    }];

    this.peer.on('connection', (conn) => this.handleIncomingConnection(conn));
    this.heartbeatTimer = setInterval(() => {
      this.registry.updateRoom(this.roomCode, { playerCount: this.players.length, status: this.raceStarted ? 'racing' : 'lobby' });
    }, 15000);

    return code;
  }

  handleIncomingConnection(conn) {
    conn.on('open', () => {
      if (this.raceStarted) {
        conn.send({ type: 'error', code: 'started', message: 'Race has already started.' });
        setTimeout(() => conn.close(), 200);
        return;
      }
      if (this.players.length >= APP_CONFIG.maxPlayers) {
        conn.send({ type: 'error', code: 'full', message: 'Room is full (4/4 players).' });
        setTimeout(() => conn.close(), 200);
        return;
      }
      this.connections.set(conn.peer, conn);
    });

    conn.on('data', (msg) => this.onHostData(conn, msg));
    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.players = this.players.filter((p) => p.id !== conn.peer);
      this.reassignSlots();
      this.registry.updateRoom(this.roomCode, { playerCount: this.players.length });
      this.broadcast({ type: 'lobby_state', players: this.players });
      this.cb.onLobbyUpdate(this.players);
      this.cb.onPlayerDisconnected(conn.peer);
    });
  }

  onHostData(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'join') {
      const exists = this.players.find((p) => p.id === conn.peer);
      if (!exists) {
        this.players.push({
          id: conn.peer,
          name: String(msg.name || 'Driver').slice(0, 16),
          isHost: false,
          ready: false,
          vehicleLocked: false,
          carId: VEHICLE_CATALOG[0].id,
          custom: { paint: VEHICLE_CATALOG[0].defaultPaint, rim: '#c8d0d8', interior: '#1d2126', wheelStyle: 'MULTI', headlight: 'LED' },
          slot: this.players.length,
          finished: false,
          finishTimeMs: null,
        });
      }
      this.registry.updateRoom(this.roomCode, { playerCount: this.players.length });
      this.broadcast({ type: 'lobby_state', players: this.players });
      this.cb.onLobbyUpdate(this.players);
    } else if (msg.type === 'update_profile') {
      const p = this.players.find((x) => x.id === conn.peer);
      if (p) {
        p.carId = msg.carId || p.carId;
        p.custom = msg.custom || p.custom;
        p.vehicleLocked = Boolean(msg.vehicleLocked);
        p.ready = Boolean(msg.ready);
        this.broadcast({ type: 'lobby_state', players: this.players });
        this.cb.onLobbyUpdate(this.players);
      }
    } else if (msg.type === 'car_state') {
      this.cb.onRemoteState(conn.peer, msg.state);
    } else if (msg.type === 'finish_claim') {
      this.cb.onHostFinishClaim(conn.peer, msg);
    }
  }

  async joinRoom(code, playerName) {
    if (!/^\d{6}$/.test(code)) throw new Error('Enter a valid 6-digit room code.');
    if (location.protocol === 'file:') {
      throw new Error('Room directory requires running server.js (http://localhost:3000), not file://');
    }
    this.destroy();
    const lookup = await this.registry.lookupRoom(code);
    if (!lookup.ok) {
      if (lookup.error === 'expired') throw new Error('That room has expired.');
      throw new Error('Room not found. Double-check the 6-digit code.');
    }
    const room = lookup.data;
    if (room.status === 'racing') throw new Error('That race has already started.');
    if (room.playerCount >= room.maxPlayers) throw new Error('Room is full (4/4 players).');

    await this.initPeer();
    this.isHost = false;
    this.roomCode = code;

    await new Promise((resolve, reject) => {
      const conn = this.peer.connect(room.hostPeerId, { reliable: true });
      const timer = setTimeout(() => reject(new Error('Could not reach the room host.')), 10000);
      conn.on('open', () => {
        clearTimeout(timer);
        this.hostConn = conn;
        conn.send({ type: 'join', name: playerName || 'Guest Driver' });
        resolve();
      });
      conn.on('data', (msg) => this.onClientData(msg));
      conn.on('close', () => this.cb.onHostDisconnected());
      conn.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(err?.message || 'Host connection error.'));
      });
    });
  }

  onClientData(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'error') {
      this.cb.onNetworkError(msg.message);
      this.destroy();
    } else if (msg.type === 'lobby_state') {
      this.players = msg.players;
      this.cb.onLobbyUpdate(this.players);
    } else if (msg.type === 'start_race') {
      this.raceStarted = true;
      this.cb.onRaceStart(msg);
    } else if (msg.type === 'world_snapshot') {
      this.cb.onWorldSnapshot(msg.states);
    } else if (msg.type === 'collision_event') {
      this.cb.onCollisionEvent(msg);
    } else if (msg.type === 'race_banner') {
      this.cb.onRaceBanner(msg.text);
    } else if (msg.type === 'race_results') {
      this.cb.onRaceResults(msg);
    } else if (msg.type === 'return_lobby') {
      this.raceStarted = false;
      this.cb.onReturnLobby();
    }
  }

  updateMyProfile(payload) {
    if (this.isHost) {
      const me = this.players.find((p) => p.id === this.myPeerId);
      if (me) Object.assign(me, payload);
      this.broadcast({ type: 'lobby_state', players: this.players });
      this.cb.onLobbyUpdate(this.players);
    } else if (this.hostConn?.open) {
      this.hostConn.send({ type: 'update_profile', ...payload });
    }
  }

  broadcast(msg) {
    this.connections.forEach((conn) => {
      if (conn.open) conn.send(msg);
    });
  }

  sendToHost(msg) {
    if (this.hostConn?.open) this.hostConn.send(msg);
  }

  reassignSlots() {
    this.players.forEach((p, i) => { p.slot = i; });
  }

  destroy() {
    clearInterval(this.heartbeatTimer);
    if (this.isHost && this.roomCode) this.registry.deleteRoom(this.roomCode);
    this.connections.forEach((c) => c.close());
    this.connections.clear();
    if (this.hostConn) this.hostConn.close();
    this.hostConn = null;
    if (this.peer) this.peer.destroy();
    this.peer = null;
    this.roomCode = '';
    this.players = [];
    this.isHost = false;
    this.raceStarted = false;
  }
}

/* ============================================================================
 * 11. INPUT MANAGER (KEYBOARD + GAMEPAD + MULTITOUCH WHEEL & PEDALS)
 * ========================================================================== */

class InputManager {
  constructor() {
    this.keys = new Set();
    this.touchSteer = 0;
    this.wheelPointerId = null;
    this.wheelCenter = { x: 0, y: 0 };
    this.wheelStartAngle = 0;
    this.wheelAngle = 0;
    this.pedals = { gas: false, brake: false, handbrake: false, reverse: false };
    this.onAction = () => {};

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'KeyC') this.onAction('camera');
      if (e.code === 'KeyR') this.onAction('reset');
      if (e.code === 'KeyH') this.onAction('hud');
      if (e.code === 'Escape') this.onAction('pause');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.bindTouchWheel();
    this.bindPedals();
  }

  bindTouchWheel() {
    const wheel = $('steering-wheel');
    const getAngle = (x, y) => Math.atan2(y - this.wheelCenter.y, x - this.wheelCenter.x);

    wheel.addEventListener('pointerdown', (e) => {
      if (this.wheelPointerId !== null) return;
      this.wheelPointerId = e.pointerId;
      wheel.setPointerCapture(e.pointerId);
      const rect = wheel.getBoundingClientRect();
      this.wheelCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.wheelStartAngle = getAngle(e.clientX, e.clientY) - this.wheelAngle;
    });

    wheel.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      let delta = getAngle(e.clientX, e.clientY) - this.wheelStartAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.wheelAngle = clamp(delta, -1.65, 1.65);
      this.touchSteer = clamp(this.wheelAngle / 1.4, -1, 1);
      wheel.style.transform = `rotate(${(this.wheelAngle * 180) / Math.PI}deg)`;
    });

    const release = (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      this.wheelPointerId = null;
    };
    wheel.addEventListener('pointerup', release);
    wheel.addEventListener('pointercancel', release);
  }

  bindPedals() {
    const map = [
      ['pedal-gas', 'gas'],
      ['pedal-brake', 'brake'],
      ['pedal-handbrake', 'handbrake'],
      ['pedal-reverse', 'reverse'],
    ];
    map.forEach(([id, key]) => {
      const el = $(id);
      const on = (e) => {
        e.preventDefault();
        if (key === 'reverse') {
          this.pedals.reverse = !this.pedals.reverse;
          el.classList.toggle('active', this.pedals.reverse);
          return;
        }
        this.pedals[key] = true;
        el.classList.add('active');
      };
      const off = (e) => {
        e.preventDefault();
        if (key === 'reverse') return;
        this.pedals[key] = false;
        el.classList.remove('active');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    });
  }

  sample(dt) {
    // Smooth steering wheel return-to-center when released
    if (this.wheelPointerId === null && Math.abs(this.wheelAngle) > 0.004) {
      this.wheelAngle = damp(this.wheelAngle, 0, 10, dt);
      this.touchSteer = clamp(this.wheelAngle / 1.4, -1, 1);
      $('steering-wheel').style.transform = `rotate(${(this.wheelAngle * 180) / Math.PI}deg)`;
    }

    let throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.pedals.gas) ? 1 : 0;
    let brake = (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.pedals.brake) ? 1 : 0;
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (Math.abs(this.touchSteer) > 0.02) steer = this.touchSteer;
    let handbrake = this.keys.has('Space') || this.pedals.handbrake;
    let reverse = this.pedals.reverse;

    // Optional Gamepad API support
    const gp = navigator.getGamepads?.()[0];
    if (gp) {
      const dead = Math.abs(gp.axes[0]) > 0.1 ? gp.axes[0] : 0;
      if (dead !== 0) steer = dead;
      throttle = Math.max(throttle, gp.buttons[7]?.value || 0);
      brake = Math.max(brake, gp.buttons[6]?.value || 0);
      if (gp.buttons[0]?.pressed) handbrake = true;
    }

    return { throttle, brake, steer, handbrake, reverse };
  }
}

/* ============================================================================
 * 12. MAIN GAME ORCHESTRATOR
 * ========================================================================== */

class RacingGame {
  constructor() {
    this.canvas = $('game-canvas');
    this.settings = new SettingsManager();
    this.audio = new AudioEngine(this.settings);
    this.assets = new VehicleAssetManager();
    this.input = new InputManager();
    this.state = 'boot'; // boot | menu | multiplayer | showroom | lobby | countdown | racing | finished
    this.paused = false;

    this.selectedCarId = VEHICLE_CATALOG[0].id;
    this.custom = { paint: VEHICLE_CATALOG[0].defaultPaint, rim: '#c8d0d8', interior: '#1d2126', wheelStyle: 'MULTI', headlight: 'LED' };
    this.playerName = localStorage.getItem('apex_driver_name') || '';
    this.myReady = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.25, 2200);
    this.camSystem = new CameraSystem(this.camera);
    this.camSystem.mode = this.settings.data.defaultCam;

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.settings.detectHardware(this.renderer);

    this.composer = null;
    this.bloomPass = null;
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enabled = false;
    this.orbit.enableDamping = true;
    this.orbit.minDistance = 4.2;
    this.orbit.maxDistance = 12;
    this.orbit.maxPolarAngle = Math.PI * 0.48;

    this.track = null;
    this.particles = null;
    this.showcaseCar = null;
    this.raceCars = new Map(); // playerId -> { mesh, state, remoteTarget }
    this.raceStartTimestamp = 0;
    this.raceFinishedAt = null;
    this.lastSnapshotSent = 0;
    this.lastCountdownDigit = null;
    this.winnerId = null;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.accumulator = 0;

    this.mp = new MultiplayerManager({
      onLobbyUpdate: (players) => this.renderLobby(players),
      onRaceStart: (msg) => this.enterRace(msg),
      onWorldSnapshot: (states) => this.applyWorldSnapshot(states),
      onRemoteState: (peerId, s) => this.onHostRemoteState(peerId, s),
      onHostFinishClaim: (peerId, claim) => this.validateHostFinish(peerId, claim),
      onCollisionEvent: (e) => { this.audio.playCollision(e.strength); this.camSystem.addShake(e.strength * 0.7); },
      onRaceBanner: (text) => this.showBanner(text),
      onRaceResults: (res) => this.showResults(res),
      onReturnLobby: () => this.returnToLobbyView(),
      onPlayerDisconnected: (peerId) => {
        const rc = this.raceCars.get(peerId);
        if (rc) { this.scene.remove(rc.mesh); this.raceCars.delete(peerId); }
        showToast('A player disconnected from the room.');
      },
      onHostDisconnected: () => {
        showToast('Host disconnected. Returning to menu.', 'error');
        this.leaveToMenu();
      },
      onNetworkError: (msg) => this.showMpError(msg),
    });

    this.init();
  }

  async init() {
    this.setLoading(10, 'Configuring PBR renderer & shadows...');
    this.applyGraphicsPreset(false);
    this.bindUI();
    this.syncSettingsUI();
    this.updateTouchVisibility();

    this.setLoading(35, 'Generating curved forest highway & terrain...');
    this.track = new TrackBuilder(this.scene, this.settings.getPreset());
    this.particles = new ParticleAndSkidSystem(this.scene, this.settings.getPreset().maxParticles);

    this.setLoading(65, 'Building image-based environment lighting...');
    this.rebuildEnvironmentIBL();

    this.setLoading(85, 'Loading showcase supercar...');
    this.showcaseCar = await this.assets.loadVehicle(VEHICLE_CATALOG[0], this.custom);
    const p0 = this.track.curve.getPointAt(0);
    this.showcaseCar.position.copy(p0);
    this.scene.add(this.showcaseCar);

    this.setLoading(100, 'Ready.');
    setTimeout(() => {
      $('screen-loading').classList.add('hidden');
      this.showScreen('menu');
      this.state = 'menu';
    }, 280);

    window.addEventListener('resize', () => this.onResize());
    this.loop();
  }

  setLoading(pct, text) {
    $('loading-bar').style.width = `${pct}%`;
    $('loading-percent').textContent = `${pct}%`;
    $('loading-status').textContent = text;
  }

  rebuildEnvironmentIBL() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const skyClone = new Sky();
    skyClone.scale.setScalar(100);
    skyClone.material.uniforms.turbidity.value = 4.2;
    skyClone.material.uniforms.rayleigh.value = 1.65;
    skyClone.material.uniforms.sunPosition.value.copy(this.track.sunDir);
    envScene.add(skyClone);
    const ground = new THREE.Mesh(
      new THREE.SphereGeometry(90, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x2f4826, side: THREE.BackSide })
    );
    ground.scale.y = 0.25;
    ground.position.y = -20;
    envScene.add(ground);
    if (this.scene.environment) this.scene.environment.dispose();
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
  }

  applyGraphicsPreset(rebuildWorld = true) {
    const p = this.settings.getPreset();
    const pr = Math.min(window.devicePixelRatio || 1, p.pixelRatioCap) * this.settings.data.resScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = p.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera.far = p.drawDist + 600;
    this.camera.updateProjectionMatrix();

    if (p.bloom) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), p.bloomStrength, 0.45, 0.88);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } else {
      this.composer = null;
    }

    $('menu-preset-label').textContent = `${p.label} PRESET`;
    $('fps-preset').textContent = p.label;

    if (rebuildWorld && this.track) {
      this.track.dispose();
      this.track = new TrackBuilder(this.scene, p);
      this.rebuildEnvironmentIBL();
    }
  }

  showScreen(name) {
    ['menu', 'multiplayer', 'showroom', 'lobby', 'hud', 'pause', 'results', 'settings', 'howto', 'credits'].forEach((id) => {
      const el = $(`screen-${id}`);
      if (el) el.classList.toggle('hidden', id !== name);
    });
  }

  bindUI() {
    document.body.addEventListener('pointerdown', () => this.audio.unlock(), { once: true });

    // Main Menu
    $('btn-play-multiplayer').onclick = () => { this.audio.playUiTick(); this.showScreen('multiplayer'); this.state = 'multiplayer'; };
    $('btn-how-to-play').onclick = () => { this.audio.playUiTick(); $('screen-howto').classList.remove('hidden'); };
    $('btn-howto-close').onclick = () => $('screen-howto').classList.add('hidden');
    $('btn-settings').onclick = () => { this.audio.playUiTick(); $('screen-settings').classList.remove('hidden'); };
    $('btn-credits').onclick = () => { this.audio.playUiTick(); $('screen-credits').classList.remove('hidden'); };
    $('btn-credits-close').onclick = () => $('screen-credits').classList.add('hidden');
    $('btn-menu-audio').onclick = () => {
      this.audio.unlock();
      this.settings.data.muteMusic = !this.settings.data.muteMusic;
      this.settings.save();
      this.audio.applyVolumes();
      $('btn-menu-audio').textContent = this.settings.data.muteMusic ? 'MUSIC OFF' : 'MUSIC ON';
      this.syncSettingsUI();
    };

    // Multiplayer Hub
    $('input-player-name').value = this.playerName;
    $('input-player-name').oninput = (e) => {
      this.playerName = e.target.value.trim();
      localStorage.setItem('apex_driver_name', this.playerName);
    };
    $('btn-mp-back').onclick = () => { this.showScreen('menu'); this.state = 'menu'; };

    // 6-digit inputs auto-advance, backspace, paste
    const digits = [...document.querySelectorAll('.digit-input')];
    digits.forEach((inp, i) => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
        if (inp.value && i < 5) digits[i + 1].focus();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !inp.value && i > 0) digits[i - 1].focus();
      });
      inp.addEventListener('paste', (e) => {
        const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (text.length) {
          e.preventDefault();
          text.split('').forEach((ch, idx) => { if (digits[idx]) digits[idx].value = ch; });
          digits[Math.min(5, text.length - 1)].focus();
        }
      });
    });

    $('btn-create-room').onclick = async () => {
      this.clearMpError();
      this.audio.unlock();
      try {
        const code = await this.mp.createRoom(this.playerName || 'Host Driver');
        showToast(`Room ${code} created`, 'ok');
        this.openShowroom();
      } catch (err) {
        this.showMpError(err.message);
      }
    };

    $('btn-join-room').onclick = async () => {
      this.clearMpError();
      this.audio.unlock();
      const code = digits.map((d) => d.value).join('');
      try {
        await this.mp.joinRoom(code, this.playerName || 'Guest Driver');
        showToast(`Joined room ${code}`, 'ok');
        this.openShowroom();
      } catch (err) {
        this.showMpError(err.message);
      }
    };

    // Showroom customization
    this.buildShowroomControls();
    $('btn-showroom-copy').onclick = () => this.copyRoomCode();
    $('btn-showroom-leave').onclick = () => this.leaveToMenu();
    $('btn-confirm-car').onclick = () => {
      this.mp.updateMyProfile({ carId: this.selectedCarId, custom: { ...this.custom }, vehicleLocked: true, ready: true });
      this.myReady = true;
      this.orbit.enabled = false;
      this.showScreen('lobby');
      this.state = 'lobby';
      this.renderLobby(this.mp.players);
    };

    // Lobby
    $('btn-copy-code').onclick = () => this.copyRoomCode();
    $('btn-lobby-leave').onclick = () => this.leaveToMenu();
    $('btn-lobby-change-car').onclick = () => this.openShowroom();
    $('btn-toggle-ready').onclick = () => {
      this.myReady = !this.myReady;
      this.mp.updateMyProfile({ carId: this.selectedCarId, custom: { ...this.custom }, vehicleLocked: true, ready: this.myReady });
      $('btn-toggle-ready').textContent = this.myReady ? 'NOT READY' : 'READY UP';
    };
    $('btn-start-race').onclick = () => this.hostTriggerStartRace();

    // HUD & Pause
    $('btn-hud-cam').onclick = () => { $('btn-hud-cam').textContent = this.camSystem.cycleMode(); };
    $('btn-hud-hide').onclick = () => $('screen-hud').classList.toggle('hud-hidden');
    $('btn-hud-pause').onclick = () => this.togglePause();
    $('btn-pause-resume').onclick = () => this.togglePause(false);
    $('btn-pause-reset').onclick = () => { this.resetMyCarToTrack(); this.togglePause(false); };
    $('btn-pause-settings').onclick = () => $('screen-settings').classList.remove('hidden');
    $('btn-pause-leave').onclick = () => this.leaveToMenu();

    // Results
    $('btn-results-replay').onclick = () => {
      if (this.mp.isHost) this.hostTriggerStartRace();
      else showToast('Waiting for the host to start a new race.');
    };
    $('btn-results-lobby').onclick = () => {
      if (this.mp.isHost) this.mp.broadcast({ type: 'return_lobby' });
      this.returnToLobbyView();
    };
    $('btn-results-menu').onclick = () => this.leaveToMenu();

    // Keyboard shortcuts
    this.input.onAction = (action) => {
      if (action === 'camera' && this.state === 'racing') $('btn-hud-cam').textContent = this.camSystem.cycleMode();
      if (action === 'reset' && this.state === 'racing') this.resetMyCarToTrack();
      if (action === 'hud' && this.state === 'racing') $('screen-hud').classList.toggle('hud-hidden');
      if (action === 'pause' && (this.state === 'racing' || this.state === 'countdown')) this.togglePause();
    };

    // Settings tabs & controls
    this.bindSettingsUI();
  }

  buildShowroomControls() {
    const carList = $('car-list');
    carList.innerHTML = '';
    VEHICLE_CATALOG.forEach((car) => {
      const btn = document.createElement('button');
      btn.className = 'car-item' + (car.id === this.selectedCarId ? ' active' : '');
      btn.dataset.carId = car.id;
      btn.innerHTML = `<strong>${car.name}</strong><span>${car.category}</span>`;
      btn.onclick = () => this.selectShowroomCar(car.id);
      carList.appendChild(btn);
    });

    const addSwatches = (containerId, list, key) => {
      const el = $(containerId);
      el.innerHTML = '';
      list.forEach((sw) => {
        const b = document.createElement('button');
        b.className = 'swatch-btn';
        b.style.background = sw.hex;
        b.title = sw.name || sw.id;
        b.onclick = () => {
          this.custom[key] = sw.hex;
          el.querySelectorAll('.swatch-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
                    this.assets.applyCustomization(this.showcaseCar, this.custom, this.getSpec(this.selectedCarId));
        };
        el.appendChild(b);
      });
    };

    addSwatches('paint-swatches', PAINT_SWATCHES, 'paint');
    addSwatches('rim-swatches', RIM_SWATCHES, 'rim');
    addSwatches('interior-swatches', INTERIOR_SWATCHES, 'interior');

    const addSegmented = (containerId, options, key) => {
      const el = $(containerId);
      el.innerHTML = '';
      options.forEach((opt) => {
        const b = document.createElement('button');
        b.className = 'seg-btn' + (this.custom[key] === opt ? ' active' : '');
        b.textContent = opt;
        b.onclick = () => {
          this.custom[key] = opt;
          el.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          this.assets.applyCustomization(this.showcaseCar, this.custom, this.getSpec(this.selectedCarId));
        };
        el.appendChild(b);
      });
    };

    addSegmented('wheel-styles', WHEEL_STYLES, 'wheelStyle');
    addSegmented('headlight-styles', HEADLIGHT_STYLES, 'headlight');
    this.updateShowroomStats(VEHICLE_CATALOG[0]);
  }

  getSpec(id) {
    return VEHICLE_CATALOG.find((c) => c.id === id) || VEHICLE_CATALOG[0];
  }

  async selectShowroomCar(carId) {
    this.audio.playUiTick();
    this.selectedCarId = carId;
    const spec = this.getSpec(carId);
    this.custom.paint = spec.defaultPaint;

    document.querySelectorAll('.car-item').forEach((b) => b.classList.toggle('active', b.dataset.carId === carId));
    $('showroom-car-name').textContent = spec.name.toUpperCase();
    $('showroom-car-category').textContent = spec.category;
    this.updateShowroomStats(spec);

    const pos = this.showcaseCar ? this.showcaseCar.position.clone() : this.track.curve.getPointAt(0);
    if (this.showcaseCar) this.scene.remove(this.showcaseCar);
    this.showcaseCar = await this.assets.loadVehicle(spec, this.custom);
    this.showcaseCar.position.copy(pos);
    this.scene.add(this.showcaseCar);
  }

  updateShowroomStats(spec) {
    const s = spec.stats;
    const set = (barId, valId, v) => {
      $(barId).style.width = `${v}%`;
      $(valId).textContent = v;
    };
    set('stat-speed', 'stat-speed-val', s.topSpeed);
    set('stat-accel', 'stat-accel-val', s.acceleration);
    set('stat-handling', 'stat-handling-val', s.handling);
    set('stat-braking', 'stat-braking-val', s.braking);
    set('stat-drift', 'stat-drift-val', s.drift);
  }

  openShowroom() {
    this.showScreen('showroom');
    this.state = 'showroom';
    $('showroom-room-code').textContent = this.mp.roomCode || '------';
    const p0 = this.track.curve.getPointAt(0);
    if (this.showcaseCar) {
      this.showcaseCar.visible = true;
      this.showcaseCar.position.copy(p0);
      this.showcaseCar.rotation.set(0, 0.35, 0);
    }
    this.orbit.target.set(p0.x, p0.y + 0.85, p0.z);
    this.camera.position.set(p0.x + 5.2, p0.y + 2.1, p0.z + 5.4);
    this.orbit.enabled = true;
    this.orbit.update();
  }

  renderLobby(players = []) {
    $('lobby-room-code').textContent = this.mp.roomCode || '000000';
    const container = $('lobby-players');
    container.innerHTML = '';
    for (let i = 0; i < APP_CONFIG.maxPlayers; i++) {
      const p = players[i];
      const div = document.createElement('div');
      div.className = 'lobby-slot' + (p ? '' : ' empty');
      if (p) {
        const spec = this.getSpec(p.carId);
        const badgeClass = p.isHost ? 'host' : p.ready ? 'ready' : '';
        const badgeText = p.isHost ? 'HOST' : p.ready ? 'READY' : 'SELECTING';
        div.innerHTML = `<div class="slot-info"><strong>${p.name}</strong><span>${spec.name}</span></div><span class="slot-badge ${badgeClass}">${badgeText}</span>`;
      } else {
        div.innerHTML = `<div class="slot-info"><strong>Player ${i + 1}</strong><span>Empty slot</span></div><span class="slot-badge">WAIT</span>`;
      }
      container.appendChild(div);
    }

    const startBtn = $('btn-start-race');
    const enough = players.length >= APP_CONFIG.minPlayersToStart;
    startBtn.classList.toggle('hidden', !this.mp.isHost);
    startBtn.disabled = !enough;
    $('lobby-status').textContent = enough
      ? (this.mp.isHost ? 'Ready to start race!' : 'Waiting for host to start the race...')
      : `Waiting for at least ${APP_CONFIG.minPlayersToStart} players (${players.length}/${APP_CONFIG.maxPlayers})...`;
  }

  copyRoomCode() {
    if (!this.mp.roomCode) return;
    navigator.clipboard?.writeText(this.mp.roomCode).then(
      () => showToast(`Copied room code ${this.mp.roomCode}`, 'ok'),
      () => showToast(`Code: ${this.mp.roomCode}`)
    );
  }

  showMpError(msg) {
    const el = $('mp-error');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  clearMpError() {
    $('mp-error').classList.add('hidden');
  }

  hostTriggerStartRace() {
    if (!this.mp.isHost) return;
    if (this.mp.players.length < APP_CONFIG.minPlayersToStart) {
      showToast('Need at least 2 players to start.', 'error');
      return;
    }
    this.mp.players.forEach((p, idx) => {
      p.slot = idx;
      p.finished = false;
      p.finishTimeMs = null;
    });
    const payload = {
      type: 'start_race',
      startAt: Date.now() + 4200,
      players: this.mp.players,
    };
    this.mp.raceStarted = true;
    this.mp.registry.updateRoom(this.mp.roomCode, { status: 'racing' });
    this.mp.broadcast(payload);
    this.enterRace(payload);
  }

  async enterRace(msg) {
    this.orbit.enabled = false;
    if (this.showcaseCar) this.showcaseCar.visible = false;
    this.clearRaceCars();
    this.raceStartTimestamp = msg.startAt;
    this.raceFinishedAt = null;
    this.lastCountdownDigit = null;
    this.winnerId = null;
    this.paused = false;

    const list = msg.players || this.mp.players;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const spec = this.getSpec(p.carId);
      const spawn = this.track.getGridTransform(p.slot ?? i);
      const mesh = await this.assets.loadVehicle(spec, p.custom);
      mesh.position.copy(spawn.position);
      mesh.rotation.y = spawn.yaw;
      this.scene.add(mesh);
      const state = VehiclePhysicsEngine.createState(spec, spawn);
      this.raceCars.set(p.id, {
        id: p.id,
        name: p.name,
        mesh,
        state,
        remoteTarget: { pos: spawn.position.clone(), yaw: spawn.yaw, vel: new THREE.Vector3(), steer: 0, braking: false },
      });
    }

    $('hud-total').textContent = String(list.length);
    $('countdown-overlay').classList.remove('hidden');
    $('race-banner').classList.add('hidden');
    $('wrongway-warning').classList.add('hidden');
    this.showScreen('hud');
    $('screen-hud').classList.toggle('hud-hidden', !this.settings.data.hudVisible);
    this.audio.setMusicMode('race');
    this.state = 'countdown';
  }

  clearRaceCars() {
    this.raceCars.forEach((rc) => this.scene.remove(rc.mesh));
    this.raceCars.clear();
  }

  resetMyCarToTrack() {
    const me = this.raceCars.get(this.mp.myPeerId);
    if (!me) return;
    const road = this.track.sampleTrackAt(me.state.pos.x, me.state.pos.z);
    me.state.pos.set(road.point.x, road.groundY, road.point.z);
    me.state.vel.set(0, 0, 0);
    me.state.yaw = Math.atan2(road.tangent.x, road.tangent.z);
    me.state.yawRate = 0;
  }

  togglePause(force) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    $('screen-pause').classList.toggle('hidden', !this.paused);
  }

  returnToLobbyView() {
    this.clearRaceCars();
    this.audio.setMusicMode('menu');
    this.myReady = false;
    $('btn-toggle-ready').textContent = 'READY UP';
    this.showScreen('lobby');
    this.state = 'lobby';
    this.renderLobby(this.mp.players);
  }

  leaveToMenu() {
    this.mp.destroy();
    this.clearRaceCars();
    this.orbit.enabled = false;
    this.paused = false;
    if (this.showcaseCar) this.showcaseCar.visible = true;
    this.audio.setMusicMode('menu');
    this.showScreen('menu');
    this.state = 'menu';
  }

  showBanner(text) {
    const el = $('race-banner');
    el.textContent = text;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 4000);
  }

  onHostRemoteState(peerId, s) {
    const rc = this.raceCars.get(peerId);
    if (!rc || !s) return;
    rc.remoteTarget.pos.set(s.x, s.y, s.z);
    rc.remoteTarget.yaw = s.yaw;
    rc.remoteTarget.vel.set(s.vx, 0, s.vz);
    rc.remoteTarget.steer = s.steer;
    rc.remoteTarget.braking = s.braking;
    rc.state.nextCheckpoint = s.cp;
    rc.state.totalProgress = s.prog;
  }

  applyWorldSnapshot(states) {
    Object.entries(states).forEach(([id, s]) => {
      if (id === this.mp.myPeerId) return;
      const rc = this.raceCars.get(id);
      if (!rc) return;
      rc.remoteTarget.pos.set(s.x, s.y, s.z);
      rc.remoteTarget.yaw = s.yaw;
      rc.remoteTarget.vel.set(s.vx, 0, s.vz);
      rc.remoteTarget.steer = s.steer;
      rc.remoteTarget.braking = s.braking;
      rc.state.nextCheckpoint = s.cp;
      rc.state.totalProgress = s.prog;
    });
  }

  validateHostFinish(peerId, claim) {
    if (!this.mp.isHost) return;
    const p = this.mp.players.find((x) => x.id === peerId);
    const rc = this.raceCars.get(peerId);
    if (!p || !rc || p.finished) return;
    if (claim.cp <= APP_CONFIG.checkpointCount) return; // Reject shortcut finish claims

    const elapsed = Math.max(0, Date.now() - this.raceStartTimestamp);
    p.finished = true;
    p.finishTimeMs = elapsed;
    rc.state.finished = true;
    rc.state.finishTimeMs = elapsed;

    if (!this.winnerId) {
      this.winnerId = peerId;
      const msg = `${p.name.toUpperCase()} FINISHED FIRST!`;
      this.showBanner(msg);
      this.mp.broadcast({ type: 'race_banner', text: msg });
    }

    if (this.mp.players.every((x) => x.finished)) {
      const sorted = [...this.mp.players].sort((a, b) => (a.finishTimeMs ?? 1e12) - (b.finishTimeMs ?? 1e12));
      const payload = { type: 'race_results', results: sorted, durationMs: elapsed };
      this.mp.broadcast(payload);
      this.showResults(payload);
    }
  }

  showResults(payload) {
    this.state = 'finished';
    this.audio.setMusicMode('victory');
    this.audio.playVictoryFanfare();
    const results = payload.results || [];
    const winner = results[0];
    $('results-winner-name').textContent = winner ? `${winner.name.toUpperCase()} WINS` : 'RACE COMPLETE';
    $('results-winner-car').textContent = winner ? this.getSpec(winner.carId).name : '';
    $('results-duration').textContent = `Race Duration: ${formatTime(payload.durationMs || 0)}`;

    const table = $('results-table');
    table.innerHTML = '';
    results.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'result-row' + (idx === 0 ? ' first' : '');
      row.innerHTML = `<strong class="mono">#${idx + 1}</strong><span>${p.name}</span><span>${this.getSpec(p.carId).name}</span><span class="mono">${p.finishTimeMs != null ? formatTime(p.finishTimeMs) : 'DNF'}</span>`;
      table.appendChild(row);
    });
    this.showScreen('results');
  }

  bindSettingsUI() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === t));
      };
    });
    $('btn-settings-close').onclick = () => $('screen-settings').classList.add('hidden');

    document.querySelectorAll('.preset-card').forEach((btn) => {
      btn.onclick = () => {
        this.settings.data.preset = btn.dataset.preset;
        this.settings.save();
        this.applyGraphicsPreset(true);
        this.syncSettingsUI();
      };
    });

    const bindSlider = (id, key, fmt, onChange) => {
      $(id).oninput = (e) => {
        this.settings.data[key] = parseFloat(e.target.value);
        this.settings.save();
        $(id.replace('set-', 'val-')).textContent = fmt(this.settings.data[key]);
        onChange?.();
      };
    };

    bindSlider('set-vol-master', 'volMaster', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-music', 'volMusic', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-engine', 'volEngine', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-env', 'volEnv', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-sfx', 'volSfx', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-steer-sens', 'steerSens', (v) => v.toFixed(2));
    bindSlider('set-steer-assist', 'steerAssist', (v) => v.toFixed(2));
    bindSlider('set-touch-size', 'touchSize', (v) => v.toFixed(2), () => this.updateTouchVisibility());
    bindSlider('set-res-scale', 'resScale', (v) => `${Math.round(v * 100)}%`, () => this.applyGraphicsPreset(false));

    $('set-mute-music').onchange = (e) => { this.settings.data.muteMusic = e.target.checked; this.settings.save(); this.audio.applyVolumes(); };
    $('set-force-touch').onchange = (e) => { this.settings.data.forceTouch = e.target.checked; this.settings.save(); this.updateTouchVisibility(); };
    $('set-vibration').onchange = (e) => { this.settings.data.vibration = e.target.checked; this.settings.save(); };
    $('set-fps').onchange = (e) => { this.settings.data.showFps = e.target.checked; this.settings.save(); $('fps-counter').classList.toggle('hidden', !e.target.checked); };
    $('set-hud-visible').onchange = (e) => { this.settings.data.hudVisible = e.target.checked; this.settings.save(); $('screen-hud').classList.toggle('hud-hidden', !e.target.checked); };
    $('set-default-cam').onchange = (e) => { this.settings.data.defaultCam = Number(e.target.value); this.camSystem.mode = this.settings.data.defaultCam; this.settings.save(); };
    $('btn-fullscreen').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };
  }

  syncSettingsUI() {
    const d = this.settings.data;
    document.querySelectorAll('.preset-card').forEach((b) => b.classList.toggle('active', b.dataset.preset === d.preset));
    $('gpu-renderer').textContent = this.settings.gpuRenderer;
    $('gpu-recommended').textContent = this.settings.recommendedPreset;
    $('gpu-webgpu').textContent = this.settings.webGpuSupported ? 'WebGPU detected (WebGL2 PBR active)' : 'Not supported — WebGL2 PBR fallback';

    const setS = (id, v, txt) => { $(id).value = v; $(id.replace('set-', 'val-')).textContent = txt; };
    setS('set-vol-master', d.volMaster, `${Math.round(d.volMaster * 100)}%`);
    setS('set-vol-music', d.volMusic, `${Math.round(d.volMusic * 100)}%`);
    setS('set-vol-engine', d.volEngine, `${Math.round(d.volEngine * 100)}%`);
    setS('set-vol-env', d.volEnv, `${Math.round(d.volEnv * 100)}%`);
    setS('set-vol-sfx', d.volSfx, `${Math.round(d.volSfx * 100)}%`);
    setS('set-steer-sens', d.steerSens, d.steerSens.toFixed(2));
    setS('set-steer-assist', d.steerAssist, d.steerAssist.toFixed(2));
    setS('set-touch-size', d.touchSize, d.touchSize.toFixed(2));
    setS('set-res-scale', d.resScale, `${Math.round(d.resScale * 100)}%`);

    $('set-mute-music').checked = d.muteMusic;
    $('set-force-touch').checked = d.forceTouch;
    $('set-vibration').checked = d.vibration;
    $('set-fps').checked = d.showFps;
    $('set-hud-visible').checked = d.hudVisible;
    $('set-default-cam').value = String(d.defaultCam);
    $('fps-counter').classList.toggle('hidden', !d.showFps);
  }

  updateTouchVisibility() {
    document.body.classList.toggle('touch-enabled', isMobileDevice() || this.settings.data.forceTouch);
    document.documentElement.style.setProperty('--touch-scale', String(this.settings.data.touchSize));
  }

  syncCarMesh(rc, dt) {
    const { mesh, state } = rc;
    mesh.position.copy(state.pos);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(state.pitch, state.yaw, state.roll);
    const ud = mesh.userData;
    if (ud) {
      ud.frontPivots?.forEach((p) => { p.rotation.y = state.steerAngle; });
      ud.wheels?.forEach((w) => { w.rotation.x = state.wheelSpin; });
      ud.brakeMats?.forEach((m) => { m.emissiveIntensity = state.braking || state.handbrake ? 2.8 : 0.55; });
    }
    if (rc.id !== this.mp.myPeerId && rc.remoteTarget) {
      state.pos.lerp(rc.remoteTarget.pos, 1 - Math.exp(-12 * dt));
      let dYaw = rc.remoteTarget.yaw - state.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      state.yaw += dYaw * (1 - Math.exp(-12 * dt));
      state.vel.lerp(rc.remoteTarget.vel, 1 - Math.exp(-10 * dt));
      state.steerAngle = damp(state.steerAngle, rc.remoteTarget.steer, 10, dt);
      state.braking = rc.remoteTarget.braking;
    }
  }

  updateHudAndMinimap(me) {
    const kmh = Math.round(me.state.speed * 3.6);
    $('hud-speed').textContent = String(kmh);
    $('hud-gear').textContent = me.state.gear < 0 ? 'R' : String(me.state.gear);
    $('hud-rpm').textContent = String(Math.round(me.state.rpm));
    const rpmFrac = clamp(me.state.rpm / me.state.spec.physics.redline, 0, 1);
    $('hud-rpm-arc').style.strokeDashoffset = String(290 - rpmFrac * 290);
    $('hud-rpm-arc').style.stroke = rpmFrac > 0.88 ? '#ef4444' : '#ff6b1a';

    $('ind-drift').classList.toggle('on', me.state.drifting);
    $('ind-handbrake').classList.toggle('on', me.state.handbrake);
    $('ind-redline').classList.toggle('on', rpmFrac > 0.9);
    $('ind-abs').classList.toggle('on', me.state.braking && kmh > 30);

    $('hud-checkpoint').textContent = `${Math.min(me.state.nextCheckpoint - 1, APP_CONFIG.checkpointCount)} / ${APP_CONFIG.checkpointCount}`;
    $('hud-progress').textContent = `${Math.round(me.state.totalProgress * 100)}%`;
    $('hud-timer').textContent = formatTime(Date.now() - this.raceStartTimestamp);

    // Live position rank
    const sorted = [...this.raceCars.values()].sort((a, b) => b.state.totalProgress - a.state.totalProgress);
    const rank = sorted.findIndex((r) => r.id === this.mp.myPeerId) + 1;
    $('hud-position').textContent = String(Math.max(1, rank));

    // Mini-map
    const cvs = $('minimap-canvas');
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    const scale = 0.18;
    const cx = cvs.width / 2;
    const cy = cvs.height / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      const x = cx + (s.point.x - 60) * scale;
      const y = cy + (s.point.z + 10) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    this.raceCars.forEach((rc) => {
      const x = cx + (rc.state.pos.x - 60) * scale;
      const y = cy + (rc.state.pos.z + 10) * scale;
      ctx.fillStyle = rc.id === this.mp.myPeerId ? '#ff6b1a' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(x, y, rc.id === this.mp.myPeerId ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.applyGraphicsPreset(false);
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // FPS badge update
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      $('fps-value').textContent = String(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const me = this.raceCars.get(this.mp.myPeerId);
    let focusPos = this.showcaseCar?.position || new THREE.Vector3();

    if (this.state === 'menu' || this.state === 'multiplayer' || this.state === 'lobby') {
      if (this.showcaseCar) this.camSystem.updateOrbit(this.showcaseCar.position, this.elapsed, 6.8, 2.2, 0.22);
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    } else if (this.state === 'showroom') {
      this.orbit.update();
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    } else if (this.state === 'countdown' && me) {
      focusPos = me.state.pos;
      const remain = this.raceStartTimestamp - Date.now();
      const secs = Math.ceil(remain / 1000);
      if (remain > 0) {
        const lightCount = clamp(4 - secs, 0, 5);
        this.track.setStartLights(lightCount, false);
        const lamps = [...document.querySelectorAll('#start-lights span')];
        lamps.forEach((l, i) => { l.className = i < lightCount ? 'red' : ''; });
        $('countdown-text').textContent = String(clamp(secs, 1, 3));
        if (this.lastCountdownDigit !== secs) {
          this.lastCountdownDigit = secs;
          this.audio.playCountdownBeep(false);
        }
      } else {
        this.track.setStartLights(5, true);
        document.querySelectorAll('#start-lights span').forEach((l) => { l.className = 'green'; });
        $('countdown-text').textContent = 'GO!';
        this.audio.playCountdownBeep(true);
        this.state = 'racing';
        setTimeout(() => $('countdown-overlay').classList.add('hidden'), 850);
      }
      this.raceCars.forEach((rc) => this.syncCarMesh(rc, dt));
      this.camSystem.updateDriving(me.state, dt);
      this.audio.updateVehicle(1600 + Math.sin(this.elapsed * 8) * 350, me.state.spec.physics.redline, 0.25, 0, 0, me.state.spec.physics, true);
    } else if (this.state === 'racing' && me) {
      focusPos = me.state.pos;
      const inp = this.paused ? { throttle: 0, brake: 0.4, steer: 0, handbrake: false, reverse: false } : this.input.sample(dt);

      // Fixed-timestep vehicle physics accumulation
      const fixed = 1 / 60;
      this.accumulator = Math.min(this.accumulator + dt, 0.1);
      while (this.accumulator >= fixed) {
        VehiclePhysicsEngine.step(me.state, inp, this.track, this.settings, fixed, this.particles, this.audio);
        // Car-to-car collisions
        this.raceCars.forEach((other) => {
          if (other.id === me.id) return;
          const hit = VehiclePhysicsEngine.resolveCarCollision(me.state, other.state, this.audio, this.particles);
          if (hit > 0.1) {
            this.camSystem.addShake(hit * 0.65);
            if (this.settings.data.vibration) navigator.vibrate?.(Math.round(hit * 80));
            if (this.mp.isHost) this.mp.broadcast({ type: 'collision_event', strength: hit });
          }
        });
        this.accumulator -= fixed;
      }

      // Check finish line crossing (only valid after clearing all checkpoints!)
      if (!me.state.finished && me.state.nextCheckpoint > APP_CONFIG.checkpointCount && me.state.progressT < 0.04) {
        me.state.finished = true;
        if (this.mp.isHost) {
          this.validateHostFinish(this.mp.myPeerId, { cp: me.state.nextCheckpoint });
        } else {
          this.mp.sendToHost({ type: 'finish_claim', cp: me.state.nextCheckpoint });
        }
      }

      this.raceCars.forEach((rc) => this.syncCarMesh(rc, dt));
      this.camSystem.updateDriving(me.state, dt);
      this.audio.updateVehicle(me.state.rpm, me.state.spec.physics.redline, inp.throttle, me.state.speed, me.state.slipIntensity, me.state.spec.physics, true);
      this.updateHudAndMinimap(me);

      // Network synchronization (~20 Hz)
      if (this.elapsed - this.lastSnapshotSent > 0.05) {
        this.lastSnapshotSent = this.elapsed;
        const myState = {
          x: me.state.pos.x, y: me.state.pos.y, z: me.state.pos.z,
          yaw: me.state.yaw, vx: me.state.vel.x, vz: me.state.vel.z,
          steer: me.state.steerAngle, braking: me.state.braking,
          cp: me.state.nextCheckpoint, prog: me.state.totalProgress,
        };
        if (this.mp.isHost) {
          const states = { [this.mp.myPeerId]: myState };
          this.raceCars.forEach((rc, id) => {
            if (id === this.mp.myPeerId) return;
            states[id] = {
              x: rc.state.pos.x, y: rc.state.pos.y, z: rc.state.pos.z,
              yaw: rc.state.yaw, vx: rc.state.vel.x, vz: rc.state.vel.z,
              steer: rc.state.steerAngle, braking: rc.state.braking,
              cp: rc.state.nextCheckpoint, prog: rc.state.totalProgress,
            };
          });
          this.mp.broadcast({ type: 'world_snapshot', states });
        } else {
          this.mp.sendToHost({ type: 'car_state', state: myState });
        }
      }
    } else if (this.state === 'finished') {
      const winner = this.raceCars.get(this.winnerId) || me;
      if (winner) {
        focusPos = winner.state.pos;
        this.camSystem.updateOrbit(winner.state.pos, this.elapsed, 7.6, 2.5, 0.28);
      }
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    }

    if (this.track) this.track.update(this.elapsed, dt, focusPos);
    if (this.particles) this.particles.update(dt);

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__APEX_GAME__ = new RacingGame();
});
