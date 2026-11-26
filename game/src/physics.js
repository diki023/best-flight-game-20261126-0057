// The flight model and the mission logic: throttle, pitch, bank, turns,
// fuel, damage, rings, the low-pass bonus and the landing.
// State is plain data; step() advances it one fixed step.
import { COURSE, LANDING, PLANE, STEP, FT_PER_M, KT_PER_MS } from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_PAUSED = 'paused';
export const PHASE_CRASH = 'crash';
export const PHASE_LANDED = 'landed';

export function createFlight(world) {
  return {
    phase: PHASE_TITLE,
    x: PLANE.startX,
    y: PLANE.startY,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: PLANE.startSpeed,
    throttle: PLANE.startThrottle,
    fuel: PLANE.fuelStart,
    damage: 0,
    gear: false,
    score: 0,
    ringsHit: 0,
    time: 0,
    lowPassTime: 0,
    lowPassAcc: 0,
    crashReason: '',
    landing: null,
    best: 0,
    toast: '',
    toastUntil: 0,
    warn: '',
  };
}

function showToast(f, text, seconds = 2.2) {
  f.toast = text;
  f.toastUntil = f.time + seconds;
}

function crash(f, reason) {
  f.phase = PHASE_CRASH;
  f.crashReason = reason;
}

function land(f, world) {
  const vs = -f.speed * Math.sin(f.pitch); // m/s downward, positive
  const center = Math.max(0, 1 - Math.abs(f.x) / COURSE.runwayHalfWidth);
  const speedOk = f.speed >= LANDING.minSpeed && f.speed <= LANDING.maxSpeed;
  const sinkOk = vs <= LANDING.maxSink;
  if (!f.gear) return crash(f, 'GEAR UP — you landed on the belly');
  if (!speedOk) return crash(f, f.speed > LANDING.maxSpeed ? 'TOO FAST — you overran the runway' : 'TOO SLOW — you stalled onto the ice');
  if (!sinkOk) return crash(f, 'HARD LANDING — the gear collapsed');
  const centerPts = Math.round(LANDING.centerBonus * center);
  const speedPts = Math.round(LANDING.speedBonus * (1 - Math.abs(f.speed - 55) / 25));
  const total = LANDING.basePoints + centerPts + Math.max(0, speedPts);
  f.score += total;
  f.phase = PHASE_LANDED;
  f.landing = { total, center: centerPts, speed: Math.max(0, speedPts), base: LANDING.basePoints };
}

// One fixed step of the flight model. input: { pitch: -1..1 (up positive),
// roll: -1..1 (right positive), throttle: -1..1, brake: bool, gear: bool }.
export function stepFlight(f, world, input, dt = STEP) {
  if (f.phase !== PHASE_PLAY) return;
  f.time += dt;

  // Throttle: the lever moves, the speed chases its target. Empty tank means
  // a real glide: no thrust, the wing bleeds speed and the stall sink bites.
  f.throttle = Math.min(1, Math.max(0, f.throttle + input.throttle * dt * 0.55));
  if (f.fuel <= 0) f.throttle = 0;
  const outOfFuel = f.fuel <= 0;
  let targetSpeed = outOfFuel
    ? 0
    : input.brake
      ? PLANE.minSpeed
      : PLANE.minSpeed + (PLANE.maxSpeed - PLANE.minSpeed) * f.throttle;
  // Gear down adds drag: the approach is slower, the landing is the decision.
  if (f.gear && !outOfFuel) targetSpeed = Math.max(PLANE.minSpeed, targetSpeed - 12);
  const rate = f.speed < targetSpeed ? PLANE.accel : (outOfFuel ? 8 : PLANE.accel * 1.6);
  f.speed += Math.min(Math.abs(targetSpeed - f.speed), rate * dt) * Math.sign(targetSpeed - f.speed);

  // Pitch and roll chase the stick; the turn follows the bank.
  const pitchTarget = input.pitch * PLANE.maxPitch;
  const rollTarget = input.roll * PLANE.maxRoll;
  f.pitch += Math.min(Math.abs(pitchTarget - f.pitch), PLANE.pitchRate * dt) * Math.sign(pitchTarget - f.pitch);
  f.roll += Math.min(Math.abs(rollTarget - f.roll), PLANE.rollRate * dt) * Math.sign(rollTarget - f.roll);
  const turnRate = (1.6 * 9.81 * Math.tan(f.roll)) / Math.max(f.speed, 40);
  f.heading += turnRate * dt;

  // Climb, sink and the stall: a slow wing stops flying.
  let vs = f.speed * Math.sin(f.pitch);
  if (f.speed < PLANE.minSpeed) vs -= (PLANE.minSpeed - f.speed) * PLANE.stallSink;
  if (f.y > 1500) vs -= (f.y - 1500) * 0.004; // the ceiling pushes back
  f.y += vs * dt;
  f.x += f.speed * Math.sin(f.heading) * dt;
  f.z += f.speed * Math.cos(f.heading) * dt;

  // Fuel: throttle is the decision. Empty means glide.
  f.fuel = Math.max(0, f.fuel - (PLANE.fuelBurnBase + PLANE.fuelBurnThrottle * f.throttle) * dt);

  // Rings: crossing the ring's plane inside its circle clears it.
  for (const ring of world.rings) {
    if (ring.hit || ring.missed) continue;
    if (f.z - dt * f.speed < ring.z && f.z >= ring.z) {
      const dx = f.x - ring.x;
      const dy = f.y - ring.y;
      const d = Math.hypot(dx, dy);
      if (d < ring.r * 0.8) {
        ring.hit = true;
        f.ringsHit += 1;
        f.score += PLANE.ringPoints;
        showToast(f, `RING ${ring.index + 1} CLEARED  +${PLANE.ringPoints}`);
      } else if (d < ring.r * 1.15) {
        ring.hit = true; // grazed the frame: counts, but it costs the airframe
        f.ringsHit += 1;
        f.damage = Math.min(100, f.damage + PLANE.damageGraze);
        f.score += Math.round(PLANE.ringPoints / 2);
        showToast(f, `RING ${ring.index + 1} GRAZED  +${Math.round(PLANE.ringPoints / 2)}  ·  DAMAGE ${Math.round(f.damage)}%`);
        if (f.damage >= 100) return crash(f, 'AIRFRAME LOST — the rings tore it apart');
      } else {
        ring.missed = true;
        showToast(f, `RING ${ring.index + 1} MISSED`);
      }
    }
  }

  // Low pass: under 800 ft through leg 2 pays per second, and it is risky.
  const leg = world.legOf(f.z);
  if (leg === 1 && f.y * FT_PER_M < PLANE.lowPassFt) {
    f.lowPassAcc += dt;
    if (f.lowPassAcc >= 1) {
      f.lowPassAcc -= 1;
      f.score += PLANE.lowPassBonusPerSec;
      f.lowPassTime += 1;
    }
  } else {
    f.lowPassAcc = 0;
  }

  // Icebergs: a hit costs damage and speed; a full hit ends the flight.
  const berg = world.bergHit(f.x, f.y, f.z);
  if (berg) {
    f.damage = Math.min(100, f.damage + PLANE.damageBerg);
    f.speed *= 0.6;
    f.y = Math.max(f.y, berg.h + 6);
    showToast(f, `ICEBERG STRIKE  ·  DAMAGE ${Math.round(f.damage)}%`);
    if (f.damage >= 100) return crash(f, 'AIRFRAME LOST — the bergs won');
  }

  // Warnings, in priority order: an imminent crash outranks a fuel gauge.
  // No PULL UP on final: low over the runway with the gear down is a
  // landing, not a crash.
  f.warn = '';
  if (f.y < 60 && !(f.z > 5000 && f.gear)) f.warn = 'PULL UP';
  else if (Math.abs(f.x) > COURSE.cliffHalfWidth - 60) f.warn = 'TERRAIN — CLIFFS';
  else if (f.fuel <= 0) f.warn = 'FUEL EMPTY — GLIDING';
  else if (f.fuel < 15) f.warn = 'LOW FUEL';

  // Touchdown: within 2 m of the ice over the runway counts as wheels on the
  // ground (a proportional approach never quite reaches exactly 0).
  if (
    f.y <= 2 &&
    f.z >= COURSE.runwayStart &&
    f.z <= COURSE.runwayEnd &&
    Math.abs(f.x) <= COURSE.runwayHalfWidth
  ) {
    land(f, world);
    return;
  }
  if (f.y <= 0) return crash(f, 'DITCHED IN THE FROZEN SEA');
  if (Math.abs(f.x) > COURSE.cliffHalfWidth) return crash(f, 'CLIPPED THE COAST CLIFFS');
  if (f.z >= COURSE.runwayEnd) return crash(f, 'OVERRAN THE RUNWAY');
  if (f.y > COURSE.ceilingM) f.y = COURSE.ceilingM;
}

export function flightHud(f) {
  return {
    altFt: Math.round(f.y * FT_PER_M),
    spdKt: Math.round(f.speed * KT_PER_MS),
    hdgDeg: ((Math.round((f.heading * 180) / Math.PI) % 360) + 360) % 360,
    vsFpm: Math.round(f.speed * Math.sin(f.pitch) * FT_PER_M * 60),
    thrPct: Math.round(f.throttle * 100),
    fuel: Math.round(f.fuel),
    damage: Math.round(f.damage),
    score: f.score,
    rings: f.ringsHit,
    time: f.time,
  };
}
