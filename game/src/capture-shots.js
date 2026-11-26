// The screenshot scenes behind ?shot=cover|cockpit|low|landing. Each one plays
// the real rules forward from a fresh flight for a fixed stretch, steered by
// a simple autopilot (bank toward the next ring, pitch toward its height,
// throttle steady), so the frame is what a short game really looks like and
// the same seed always gives the same frame. No teleports: every shot is a
// continuous run from the start line.
import { STEP } from './config.js';
import { createFlight, stepFlight, PHASE_PLAY } from './physics.js';

const SAMPLE = STEP;

// Steer toward a point (x, y) ahead: bank to the heading that closes the
// lateral gap, pitch to the height that closes the vertical one.
function autopilot(f, tx, ty, tz) {
  const dz = Math.max(40, tz - f.z);
  const wantHeading = Math.atan2(tx - f.x, dz);
  let roll = (wantHeading - f.heading) * 3.2;
  roll = Math.max(-1, Math.min(1, roll));
  let pitch = (ty - f.y) * 0.02;
  pitch = Math.max(-1, Math.min(1, pitch));
  const throttle = f.throttle < 0.7 ? 1 : f.throttle > 0.74 ? -1 : 0;
  return { pitch, roll, throttle, brake: false, gear: false };
}

function run(f, world, seconds, steer) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepFlight(f, world, steer(f, world), STEP);
    if (f.phase !== PHASE_PLAY) break;
  }
}

export function stageShot(name, world) {
  const f = createFlight(world);
  f.phase = PHASE_PLAY;
  if (name === 'cockpit') {
    // The pilot's view: gauges lit, rings ahead through the windshield.
    run(f, world, 10, (fl, w) => {
      const r = w.nextRing(fl.z) || { x: 0, y: 150, z: fl.z + 400 };
      return autopilot(fl, r.x, r.y, r.z);
    });
    return { flight: f, screen: 'play', camera: 'cockpit' };
  }
  if (name === 'low') {
    // Leg 1 threads the rings at their height; leg 2 drops to 300 ft
    // between the bergs, so the frame shows earned rings and the bonus.
    run(f, world, 36, (fl, w) => {
      const r = w.nextRing(fl.z) || { x: 0, y: 90, z: fl.z + 400 };
      const ty = fl.z < 2400 ? r.y : Math.min(r.y, 95);
      return autopilot(fl, r.x, ty, r.z);
    });
    return { flight: f, screen: 'play', camera: 'chase' };
  }
  if (name === 'landing') {
    // Final approach, gear down, on the centreline with the runway ahead.
    // 60 s puts the frame on short final, close to touchdown speed.
    run(f, world, 60, (fl, w) => {
      if (fl.z > 5050) fl.gear = true;
      // Glide slope to the threshold: aim at the runway, not above it.
      const target = fl.z < 5200 ? (w.nextRing(fl.z) || { x: 0, y: 120, z: fl.z + 400 }) : { x: 0, y: Math.max(0, (5600 - fl.z) * 0.04), z: 5600 };
      const a = autopilot(fl, target.x, target.y, target.z);
      if (fl.z > 5000) a.throttle = fl.speed > 60 ? -1 : 0;
      return a;
    });
    return { flight: f, screen: 'play', camera: 'chase' };
  }
  // cover: mid leg 1, threading a ring under the aurora.
  run(f, world, 12, (fl, w) => {
    const r = w.nextRing(fl.z) || { x: 0, y: 150, z: fl.z + 400 };
    return autopilot(fl, r.x, r.y, r.z);
  });
  return { flight: f, screen: 'play', camera: 'chase' };
}
