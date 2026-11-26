// The course: rings, icebergs, floes, the lighthouse and the ice runway.
// Everything is placed once from the seed, so a seeded run is identical.
import { COURSE, LEGS, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const KIND_RING = 'ring';
export const KIND_BERG = 'berg';
export const KIND_FLOE = 'floe';

function ringPath(seed) {
  // The ring line weaves gently across the course: a sine drift plus a
  // seeded wobble, so the pilot banks left and right the whole way.
  const rnd = createRandom(seed ^ 0x51ab);
  const phase = rnd.range(0, Math.PI * 2);
  const amp = rnd.range(70, 110);
  const base = rnd.range(120, 220);
  return (z) => ({
    x: Math.sin(z / 1100 + phase) * amp + Math.sin(z / 420 + phase * 2) * 30,
    y: base + Math.sin(z / 800 + phase) * 60,
  });
}

export function createWorld(seed) {
  const rnd = createRandom(seed);
  const path = ringPath(seed);

  const rings = [];
  for (let i = 0; i < COURSE.ringCount; i += 1) {
    const z = COURSE.ringFirstZ + i * COURSE.ringSpacing;
    const p = path(z);
    rings.push({ index: i, x: p.x, y: p.y, z, r: COURSE.ringRadius, hit: false, missed: false });
  }

  // The iceberg field fills leg 2 and the approach: tall enough to kill, far
  // enough apart to thread between at low level.
  const bergs = [];
  for (let z = 2500; z < 5200; z += 130) {
    const n = 1 + Math.floor(rnd.next() * 2);
    for (let k = 0; k < n; k += 1) {
      const x = rnd.range(-330, 330);
      if (Math.abs(x) < 55 && z > 2600 && z < 3800) continue; // keep a lane
      bergs.push({
        x,
        z: z + rnd.range(-40, 40),
        h: rnd.range(18, 52),
        w: rnd.range(26, 60),
        tilt: rnd.range(-0.12, 0.12),
        seed: Math.floor(rnd.next() * 1000),
      });
    }
  }

  // Flat ice floes scattered over the sea for texture and scale.
  const floes = [];
  for (let z = 200; z < COURSE.length; z += 170) {
    const n = 1 + Math.floor(rnd.next() * 2);
    for (let k = 0; k < n; k += 1) {
      floes.push({
        x: rnd.range(-380, 380),
        z: z + rnd.range(-30, 30),
        w: rnd.range(40, 120),
        d: rnd.range(18, 46),
        rot: rnd.range(-0.4, 0.4),
        shade: rnd.range(0.55, 0.8),
        jag: [rnd.range(0.7, 1.3), rnd.range(0.7, 1.3), rnd.range(0.7, 1.3), rnd.range(0.7, 1.3), rnd.range(0.7, 1.3)],
      });
    }
  }

  // Stars and aurora ribbons are fixed by the seed too.
  const stars = [];
  for (let i = 0; i < 170; i += 1) {
    stars.push({ x: rnd.next(), y: rnd.next() * 0.55, r: rnd.range(0.5, 1.8), tw: rnd.range(0, Math.PI * 2) });
  }
  const aurora = [];
  for (let i = 0; i < 3; i += 1) {
    aurora.push({
      base: 0.1 + i * 0.09,
      amp: 26 + rnd.next() * 30,
      speed: 0.11 + rnd.next() * 0.1,
      phase: rnd.next() * Math.PI * 2,
      color: [PALETTE.auroraA, PALETTE.auroraB, PALETTE.auroraC][i],
      alpha: 0.5 - i * 0.12,
    });
  }

  const lighthouse = { x: -330, z: 3050, h: 62 };

  return {
    seed,
    rings,
    bergs,
    floes,
    stars,
    aurora,
    lighthouse,
    legOf(z) {
      if (z < 2600) return 0;
      if (z < 4000) return 1;
      return 2;
    },
    nextRing(z) {
      return rings.find((r) => !r.hit && !r.missed && r.z > z - 5) || null;
    },
    ringCenter(z) {
      return path(z);
    },
    // The iceberg the plane is about to hit, if any (plane ~4 m across).
    bergHit(x, y, z) {
      for (const b of bergs) {
        if (Math.abs(z - b.z) < 14 && Math.abs(x - b.x) < b.w / 2 + 4 && y < b.h) return b;
      }
      return null;
    },
    legName(z) {
      return LEGS[this.legOf(z)].name;
    },
    legHint(z) {
      return LEGS[this.legOf(z)].hint;
    },
  };
}
