// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, crash and landed.
//
// ?seed=N fixes the course. ?shot=cover|cockpit|low|landing (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createWorld } from './world.js';
import {
  createFlight, stepFlight, flightHud,
  PHASE_TITLE, PHASE_PLAY, PHASE_PAUSED, PHASE_CRASH, PHASE_LANDED,
} from './physics.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, ACTION_GEAR, ACTION_CAMERA } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './capture-shots.js';

const BEST_KEY = 'aurora-run-best';
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

let flight = createFlight(world);
let screen = 'title';
let camera = 'chase';
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function state() {
  const hud = flightHud(flight);
  return {
    screen,
    phase: flight.phase,
    seed,
    camera,
    altFt: hud.altFt,
    spdKt: hud.spdKt,
    hdgDeg: hud.hdgDeg,
    fuel: hud.fuel,
    damage: hud.damage,
    gear: flight.gear,
    score: hud.score,
    rings: hud.rings,
    time: Math.round(hud.time * 10) / 10,
    x: Math.round(flight.x),
    y: Math.round(flight.y),
    z: Math.round(flight.z),
    crashReason: flight.crashReason,
    best,
  };
}
window.__aurora = { state };

function setScreen(next) {
  screen = next;
  status.textContent = `Aurora Run — ${next}`;
}

function startFlight() {
  flight = createFlight(world);
  flight.phase = PHASE_PLAY;
  setScreen('play');
  audio.unlock();
  audio.click();
}

function runShot(name) {
  const scene = stageShot(name, world);
  flight = scene.flight;
  screen = scene.screen;
  camera = scene.camera || 'chase';
  let painted = 0;
  function paint() {
    renderer.draw({ f: flight, world, camera, time: flight.time }, screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let prevRings = 0;
  let prevDamage = 0;
  let alarmAt = 0;

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const read = input.read();

    if (read.actions.has(ACTION_MUTE)) {
      audio.toggleMute();
    }
    if (read.actions.has(ACTION_CAMERA)) {
      camera = camera === 'chase' ? 'cockpit' : 'chase';
    }
    if (read.gear && flight.phase === PHASE_PLAY) {
      flight.gear = !flight.gear;
      audio.click();
    }
    if (read.actions.has(ACTION_RESTART) && (screen === 'crash' || screen === 'landed' || screen === 'paused')) {
      startFlight();
    }
    if (read.actions.has(ACTION_CONFIRM) && screen === 'title') {
      startFlight();
    }
    if (read.actions.has(ACTION_PAUSE) && (screen === 'play' || screen === 'paused')) {
      if (screen === 'play') {
        flight.phase = PHASE_PAUSED;
        setScreen('paused');
      } else {
        flight.phase = PHASE_PLAY;
        setScreen('play');
      }
    }

    if (flight.phase === PHASE_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        stepFlight(flight, world, read);
        accumulator -= STEP;
      }
      audio.update(flight.throttle, Math.min(1, flight.speed / 135));
      if (flight.ringsHit > prevRings) audio.ring();
      prevRings = flight.ringsHit;
      if (flight.damage > prevDamage) audio.graze();
      prevDamage = flight.damage;
      if ((flight.warn === 'LOW FUEL' || flight.warn === 'PULL UP') && now - alarmAt > 1200) {
        alarmAt = now;
        audio.alarm();
      }
      if (flight.phase === PHASE_CRASH) {
        setScreen('crash');
        if (flight.score > best) {
          best = flight.score;
          saveBest(best);
        }
      } else if (flight.phase === PHASE_LANDED) {
        setScreen('landed');
        audio.thud();
        if (flight.score > best) {
          best = flight.score;
          saveBest(best);
        }
      }
    }

    renderer.draw({ f: flight, world, camera, time: flight.time }, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
