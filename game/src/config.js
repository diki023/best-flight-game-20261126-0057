// Aurora Run — tuning constants. One job: every number the flight model,
// the course and the HUD read, in one place, so a balance change is one edit.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const FT_PER_M = 3.28084;
export const KT_PER_MS = 1.94384;

// The course: a 6 km night run over a frozen sea, then a lit ice runway.
export const COURSE = {
  length: 6000,
  runwayStart: 5400,
  runwayEnd: 6000,
  runwayHalfWidth: 30,
  cliffHalfWidth: 430,
  ceilingM: 1800,
  ringSpacing: 400,
  ringFirstZ: 400,
  ringRadius: 18,
  ringCount: 12,
};

// Legs give the mission three different goals: thread rings, stay low through
// the iceberg field for bonuses, then land on the ice runway.
export const LEGS = [
  { name: 'LEG 1 · RING RUN', rings: [0, 1, 2, 3, 4, 5], hint: 'Thread the aurora rings' },
  { name: 'LEG 2 · LOW PASS', rings: [6, 7, 8], hint: 'Stay under 800 ft through the bergs' },
  { name: 'LEG 3 · FINAL', rings: [9, 10, 11], hint: 'Line up for the ice runway' },
];

// The plane: an arcade flight model with throttle discipline, not a sim.
export const PLANE = {
  startX: 0,
  startY: 150,
  startSpeed: 46, // m/s, ~89 kt
  startThrottle: 0.7,
  minSpeed: 30, // m/s; below this the wing stops flying
  maxSpeed: 135, // m/s, ~262 kt
  accel: 9, // m/s^2 toward the throttle's target speed
  brakeFactor: 0.45,
  maxPitch: 0.42, // rad, ~24 deg
  maxRoll: 1.0, // rad, ~57 deg
  pitchRate: 1.9, // rad/s toward the commanded pitch
  rollRate: 2.6, // rad/s toward the commanded roll
  stallSink: 0.35, // extra sink per m/s under minSpeed
  fuelStart: 100,
  fuelBurnBase: 0.22, // %/s at idle
  fuelBurnThrottle: 1.0, // extra %/s at full throttle
  damageBerg: 35,
  damageGraze: 8,
  lowPassFt: 800,
  lowPassBonusPerSec: 12,
  ringPoints: 250,
};

// Scoring for the landing: a centred, gentle, on-speed touchdown pays most.
export const LANDING = {
  minSpeed: 35, // m/s
  maxSpeed: 80, // m/s
  maxSink: 12, // m/s
  basePoints: 400,
  centerBonus: 350,
  speedBonus: 250,
};

// Night palette: deep blue sea and sky, green aurora, warm runway lights.
export const PALETTE = {
  skyTop: '#04081a',
  skyMid: '#0a1830',
  skyHorizon: '#14384a',
  seaTop: '#0a2436',
  seaBottom: '#04101e',
  ice: '#cfe4ef',
  iceShadow: '#7fa3b8',
  berg: '#9db8c9',
  bergSnow: '#e8f4fa',
  cliff: '#1c2733',
  cliffSnow: '#d7e6ee',
  auroraA: '#37e08a',
  auroraB: '#2fd6c8',
  auroraC: '#8a5cf6',
  ring: '#35f0d0',
  ringNext: '#ffd166',
  hud: '#cfe9ff',
  hudDim: '#7fa8c9',
  warn: '#ff5d5d',
  gold: '#ffd166',
};
