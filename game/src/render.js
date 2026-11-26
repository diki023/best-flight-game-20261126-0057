// The picture: a pseudo-3D chase view over a frozen sea at night — sky,
// aurora, stars and moon above; ice, bergs, a lighthouse and the runway
// below; the jet in frame; the HUD lit. Canvas 2D only, no libraries.
import { COURSE, PALETTE, VIEW, FT_PER_M, KT_PER_MS } from './config.js';
import { flightHud } from './physics.js';

const FOCAL = VIEW.height * 1.05;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(4, 12, 24, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(207, 233, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // Project a world point to the screen. Returns null behind the camera.
  function project(x, y, z, cam, horizonY) {
    const dz = z - cam.z;
    if (dz < 2) return null;
    const s = FOCAL / dz;
    return {
      x: VIEW.width / 2 + (x - cam.x) * s,
      y: horizonY - (y - cam.y) * s,
      s,
    };
  }

  function drawSky(f, world, horizonY, t) {
    const g = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(-320, -320, VIEW.width + 640, horizonY + 360);
    // Stars, twinkling.
    for (const st of world.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + st.tw));
      ctx.fillStyle = `rgba(220, 235, 255, ${a.toFixed(2)})`;
      ctx.fillRect(st.x * VIEW.width, st.y * horizonY, st.r, st.r);
    }
    // Moon, upper right, with a halo.
    const mx = VIEW.width * 0.8;
    const my = horizonY * 0.28;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    mg.addColorStop(0, 'rgba(235, 244, 255, 0.9)');
    mg.addColorStop(0.25, 'rgba(200, 220, 245, 0.28)');
    mg.addColorStop(1, 'rgba(200, 220, 245, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef4fb';
    ctx.beginPath();
    ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 200, 220, 0.5)';
    ctx.beginPath();
    ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2);
    ctx.arc(mx + 7, my + 8, 4, 0, Math.PI * 2);
    ctx.fill();
    // Aurora ribbons: slow sine bands with a soft glow, fading out well
    // above the horizon so the sky keeps its depth.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of world.aurora) {
      const top = [];
      for (let x = -20; x <= VIEW.width + 20; x += 24) {
        top.push([
          x,
          horizonY * a.base
            + Math.sin(x / 260 + t * a.speed + a.phase) * a.amp
            + Math.sin(x / 110 + t * a.speed * 1.7 + a.phase * 2) * 10,
        ]);
      }
      ctx.beginPath();
      ctx.moveTo(top[0][0], top[0][1]);
      for (const [x, y] of top) ctx.lineTo(x, y);
      for (let i = top.length - 1; i >= 0; i -= 1) ctx.lineTo(top[i][0], top[i][1] + 64 + a.amp * 0.5);
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, horizonY * a.base - a.amp - 20, 0, horizonY * a.base + 90);
      ag.addColorStop(0, a.color + '00');
      ag.addColorStop(0.5, a.color + Math.round(a.alpha * 220).toString(16).padStart(2, '0'));
      ag.addColorStop(1, a.color + '00');
      ctx.fillStyle = ag;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSea(f, world, cam, horizonY) {
    const g = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
    g.addColorStop(0, PALETTE.seaTop);
    g.addColorStop(1, PALETTE.seaBottom);
    ctx.fillStyle = g;
    ctx.fillRect(-320, horizonY, VIEW.width + 640, VIEW.height - horizonY + 320);
    // Ice-crack grid: lines converging on the vanishing point, plus depth
    // lines anchored to world z so the ice scrolls past as you fly.
    const vx = VIEW.width / 2 - cam.x * 0.12;
    ctx.strokeStyle = 'rgba(160, 200, 225, 0.13)';
    ctx.lineWidth = 1;
    for (let k = -6; k <= 6; k += 1) {
      ctx.beginPath();
      ctx.moveTo(vx + k * 90, horizonY);
      ctx.lineTo(vx + k * 430, VIEW.height);
      ctx.stroke();
    }
    const firstLine = Math.ceil(cam.z / 50) * 50;
    for (let z = firstLine; z < cam.z + 520; z += 50) {
      const p = project(0, 0, z, cam, horizonY);
      if (!p) continue;
      const dz = z - cam.z;
      ctx.strokeStyle = `rgba(160, 200, 225, ${Math.max(0.03, 0.16 - dz / 3000).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(0, p.y);
      ctx.lineTo(VIEW.width, p.y);
      ctx.stroke();
    }
    for (const dz of [600, 960]) {
      const p = project(0, 0, cam.z + dz, cam, horizonY);
      if (!p) continue;
      ctx.strokeStyle = `rgba(160, 200, 225, ${Math.max(0.04, 0.2 - dz / 6000).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(0, p.y);
      ctx.lineTo(VIEW.width, p.y);
      ctx.stroke();
    }
  }

  // Coastal cliffs: dark snow-capped ridges along both edges of the course,
  // so the "COAST CLIFFS" the physics warns about are visible, not invisible.
  function drawCliffs(world, cam, horizonY) {
    for (const side of [-1, 1]) {
      const pts = [];
      for (let dz = 60; dz <= 2200; dz += 140) {
        const z = cam.z + dz;
        const h = 60 + 70 * Math.abs(Math.sin(z * 0.004 + side * 2.1)) + 25 * Math.sin(z * 0.013 + side);
        const base = project(side * COURSE.cliffHalfWidth, 0, z, cam, horizonY);
        const top = project(side * COURSE.cliffHalfWidth, h, z, cam, horizonY);
        if (!base || !top) continue;
        pts.push({ base, top });
      }
      if (pts.length < 2) continue;
      const edgeX = side < 0 ? -40 : VIEW.width + 40;
      ctx.beginPath();
      ctx.moveTo(edgeX, pts[0].base.y);
      for (const p of pts) ctx.lineTo(p.base.x, p.base.y);
      for (let i = pts.length - 1; i >= 0; i -= 1) ctx.lineTo(pts[i].top.x, pts[i].top.y);
      ctx.closePath();
      ctx.fillStyle = PALETTE.cliff;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pts[0].top.x, pts[0].top.y);
      for (const p of pts) ctx.lineTo(p.top.x, p.top.y);
      ctx.strokeStyle = PALETTE.cliffSnow;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawFloes(world, cam, horizonY) {
    for (const fl of world.floes) {
      const dz = fl.z - cam.z;
      if (dz < 4 || dz > 2600) continue;
      const c = Math.cos(fl.rot);
      const s = Math.sin(fl.rot);
      // Irregular five-point outline, so a floe reads as ice, not a tile.
      const corners = [
        [-0.5, -0.45], [0.42, -0.5], [0.55, 0.1], [0.1, 0.5], [-0.48, 0.28],
      ];
      const pts = [];
      let ok = true;
      for (let i = 0; i < corners.length; i += 1) {
        const lx = corners[i][0] * fl.w * fl.jag[i];
        const lz = corners[i][1] * fl.d * fl.jag[(i + 2) % 5];
        const wx = fl.x + lx * c - lz * s;
        const wz = fl.z + lx * s + lz * c;
        const p = project(wx, 0.5, wz, cam, horizonY);
        if (!p) { ok = false; break; }
        pts.push(p);
      }
      if (!ok) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      const shade = Math.round(120 * fl.shade + 30);
      ctx.fillStyle = `rgba(${shade}, ${Math.round(shade * 1.08)}, ${Math.round(shade * 1.15)}, 0.55)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 240, 250, 0.22)';
      ctx.stroke();
    }
  }

  function drawBergs(world, cam, horizonY) {
    const list = world.bergs.filter((b) => b.z - cam.z > 4 && b.z - cam.z < 2600);
    list.sort((a, b) => b.z - a.z);
    for (const b of list) {
      const base = project(b.x, 0, b.z, cam, horizonY);
      const top = project(b.x, b.h, b.z, cam, horizonY);
      const left = project(b.x - b.w / 2, 0, b.z, cam, horizonY);
      const right = project(b.x + b.w / 2, 0, b.z, cam, horizonY);
      const mid = project(b.x + b.w * 0.28, b.h * 0.72, b.z, cam, horizonY);
      if (!base || !top || !left || !right || !mid) continue;
      // Reflection on the water.
      ctx.beginPath();
      ctx.moveTo(left.x, base.y);
      ctx.lineTo(right.x, base.y);
      ctx.lineTo(right.x, base.y + (base.y - top.y) * 0.35);
      ctx.lineTo(left.x, base.y + (base.y - top.y) * 0.35);
      ctx.closePath();
      ctx.fillStyle = 'rgba(120, 160, 185, 0.14)';
      ctx.fill();
      // Faceted body.
      ctx.beginPath();
      ctx.moveTo(left.x, base.y);
      ctx.lineTo(right.x, base.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.lineTo(top.x, top.y);
      ctx.closePath();
      ctx.fillStyle = PALETTE.berg;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(left.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(60, 90, 110, 0.55)';
      ctx.fill();
      // Snow cap.
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.lineTo(top.x + (mid.x - top.x) * 0.4, top.y + (mid.y - top.y) * 0.45);
      ctx.closePath();
      ctx.fillStyle = PALETTE.bergSnow;
      ctx.fill();
    }
  }

  function drawLighthouse(world, cam, horizonY, t) {
    const lh = world.lighthouse;
    const dz = lh.z - cam.z;
    if (dz < 4 || dz > 2600) return;
    const base = project(lh.x, 0, lh.z, cam, horizonY);
    const top = project(lh.x, lh.h, lh.z, cam, horizonY);
    if (!base || !top) return;
    const w = Math.max(2, 10 * base.s);
    // Rotating beam: a short sweep across the sky, never the sea.
    const ang = t * 0.6;
    const bx = Math.cos(ang) * 420;
    const by = -Math.abs(Math.sin(ang)) * 130 - 20;
    const bg = ctx.createLinearGradient(top.x, top.y, top.x + bx, top.y + by);
    bg.addColorStop(0, 'rgba(255, 240, 180, 0.2)');
    bg.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + bx, top.y + by - 10);
    ctx.lineTo(top.x + bx, top.y + by + 10);
    ctx.closePath();
    ctx.fill();
    // Tower: dark with lit bands.
    ctx.fillStyle = '#232d38';
    ctx.fillRect(top.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = '#f4ead2';
    ctx.fillRect(top.x - w / 2, top.y + (base.y - top.y) * 0.35, w, (base.y - top.y) * 0.14);
    ctx.fillRect(top.x - w / 2, top.y + (base.y - top.y) * 0.68, w, (base.y - top.y) * 0.14);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(top.x, top.y - 3 * top.s, Math.max(2, 5 * top.s), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRunway(cam, horizonY, t) {
    const z0 = COURSE.runwayStart;
    const z1 = COURSE.runwayEnd;
    const hw = COURSE.runwayHalfWidth;
    // Clamp the near edge to just ahead of the camera: past the threshold
    // the runway must stay visible through flare and touchdown, not vanish.
    const nearZ = Math.max(z0, cam.z + 4);
    if (nearZ >= z1) return;
    const corners = [
      project(-hw, 0.6, nearZ, cam, horizonY),
      project(hw, 0.6, nearZ, cam, horizonY),
      project(hw, 0.6, z1, cam, horizonY),
      project(-hw, 0.6, z1, cam, horizonY),
    ];
    if (corners.some((c) => !c)) return;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fillStyle = '#141a21';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 235, 245, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Centreline dashes.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2;
    for (let z = z0 + 60; z < z1; z += 120) {
      const a = project(0, 0.7, z, cam, horizonY);
      const b = project(0, 0.7, z + 55, cam, horizonY);
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Edge lights: white near, blue far; threshold bars green/red.
    for (let z = z0; z <= z1; z += 100) {
      for (const side of [-1, 1]) {
        const p = project(side * hw, 0.8, z, cam, horizonY);
        if (!p) continue;
        ctx.fillStyle = z < z0 + 200 ? '#cfe9ff' : '#5db8ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, 3 * p.s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const th0 = project(0, 0.8, z0, cam, horizonY);
    const th1 = project(0, 0.8, z1, cam, horizonY);
    if (th0) {
      ctx.fillStyle = '#37e08a';
      ctx.fillRect(th0.x - 22 * th0.s, th0.y - 2, 44 * th0.s, 4);
    }
    if (th1) {
      ctx.fillStyle = '#ff5d5d';
      ctx.fillRect(th1.x - 22 * th1.s, th1.y - 2, 44 * th1.s, 4);
    }
    // Approach lights strobing in from the sea.
    for (let i = 1; i <= 5; i += 1) {
      const p = project(0, 0.8, z0 - i * 90, cam, horizonY);
      if (!p) continue;
      const on = Math.sin(t * 6 - i) > -0.2;
      ctx.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.5, 2.6 * p.s), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRings(world, f, cam, horizonY, t) {
    const next = world.nextRing(f.z);
    const list = world.rings.filter((r) => r.z - cam.z > 4 && r.z - cam.z < 2800);
    list.sort((a, b) => b.z - a.z);
    for (const ring of list) {
      const c = project(ring.x, ring.y, ring.z, cam, horizonY);
      if (!c) continue;
      const rad = ring.r * c.s;
      if (rad < 2) continue;
      const isNext = next && ring.index === next.index;
      const color = ring.hit ? '#37e08a' : ring.missed ? '#ff5d5d' : isNext ? PALETTE.ringNext : PALETTE.ring;
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = isNext ? 22 : 12;
      ctx.strokeStyle = color;
      ctx.lineWidth = isNext ? 5 : 3.5;
      ctx.globalAlpha = ring.hit ? 0.35 : 0.95;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = ring.hit ? 0.25 : 0.7;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad * 0.82, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (rad > 14 && isNext) {
        text(ctx, `RING ${ring.index + 1}`, c.x, c.y - rad - 10, 13, color, 'center');
        const d = Math.round(ring.z - f.z);
        text(ctx, `${d} m`, c.x, c.y + rad + 20, 13, '#cfe9ff', 'center');
      }
    }
  }

  function drawPlane(f, t) {
    const px = VIEW.width / 2;
    const py = VIEW.height * 0.62 - f.pitch * 90;
    const bank = f.roll;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(bank * 0.55);
    // Exhaust glow scales with the throttle and dies with the fuel.
    const exhaustA = f.fuel <= 0 ? 0 : 0.12 + 0.68 * f.throttle;
    const eg = ctx.createRadialGradient(0, 26, 2, 0, 26, 30);
    eg.addColorStop(0, `rgba(255, 170, 60, ${exhaustA.toFixed(2)})`);
    eg.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(0, 30, 17, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Damage smoke: a grey trail once the airframe is hurt.
    if (f.damage > 25) {
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = `rgba(160, 170, 180, ${0.16 - i * 0.04})`;
        ctx.beginPath();
        ctx.arc(-6 + i * 7, 44 + i * 13, 8 + i * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Wings: swept, light on top, dark below.
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-96, 16);
    ctx.lineTo(-96, 26);
    ctx.lineTo(-10, 14);
    ctx.lineTo(10, 14);
    ctx.lineTo(96, 26);
    ctx.lineTo(96, 16);
    ctx.lineTo(14, -6);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, -6, 0, 26);
    wg.addColorStop(0, '#8fa8bc');
    wg.addColorStop(1, '#3c4c5e');
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 230, 245, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Fuselage: silver-blue, nose up, tail toward us.
    const fg = ctx.createLinearGradient(-12, 0, 12, 0);
    fg.addColorStop(0, '#5d7186');
    fg.addColorStop(0.5, '#c9dbe8');
    fg.addColorStop(1, '#5d7186');
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.quadraticCurveTo(13, -30, 11, 34);
    ctx.quadraticCurveTo(0, 46, -11, 34);
    ctx.quadraticCurveTo(-13, -30, 0, -78);
    ctx.closePath();
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 30, 42, 0.6)';
    ctx.stroke();
    // Canopy glass.
    ctx.beginPath();
    ctx.ellipse(0, -52, 7, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#9fd8ef';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-2, -58, 2.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail fin.
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.lineTo(-9, 58);
    ctx.lineTo(9, 58);
    ctx.closePath();
    ctx.fillStyle = '#2c3d4f';
    ctx.fill();
    // Twin engine nozzles.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 16, 34, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#1c2733';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 16, 34, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ff9a3c';
      ctx.fill();
    }
    // Landing gear: struts and wheels under the fuselage when GEAR DOWN.
    if (f.gear) {
      for (const side of [-1, 1]) {
        ctx.strokeStyle = '#1c2733';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(side * 9, 40);
        ctx.lineTo(side * 13, 58);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(side * 13, 61, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#0b1119';
        ctx.fill();
        ctx.strokeStyle = 'rgba(207,233,255,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Nav lights: red left, green right, strobe white at the tail.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-96, 21, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#37e08a';
    ctx.beginPath();
    ctx.arc(96, 21, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (Math.sin(t * 6) > 0.2) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 58, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCockpit(f, hud) {
    // Canopy struts and glareshield: the world shows through the middle.
    ctx.fillStyle = '#0b1119';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(VIEW.width * 0.13, 0);
    ctx.lineTo(VIEW.width * 0.2, VIEW.height * 0.42);
    ctx.lineTo(0, VIEW.height * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(VIEW.width, 0);
    ctx.lineTo(VIEW.width * 0.87, 0);
    ctx.lineTo(VIEW.width * 0.8, VIEW.height * 0.42);
    ctx.lineTo(VIEW.width, VIEW.height * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0b1119';
    ctx.fillRect(0, 0, VIEW.width, 26);
    // Glareshield with three lit round gauges.
    const gy = VIEW.height - 92;
    ctx.fillStyle = 'rgba(6, 10, 16, 0.92)';
    rr(ctx, 0, gy, VIEW.width, 92, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(207, 233, 255, 0.25)';
    ctx.stroke();
    // Nose tip visible through the windshield just above the panel — the
    // nose is outside, the panel inside, so it never covers a gauge.
    ctx.fillStyle = '#3c4c5e';
    ctx.beginPath();
    ctx.moveTo(VIEW.width / 2 - 44, gy + 8);
    ctx.lineTo(VIEW.width / 2, gy - 34);
    ctx.lineTo(VIEW.width / 2 + 44, gy + 8);
    ctx.closePath();
    ctx.fill();
    const gauges = [
      { x: VIEW.width * 0.32, label: 'ALT', value: String(hud.altFt), unit: 'FT' },
      { x: VIEW.width * 0.5, label: 'SPD', value: String(hud.spdKt), unit: 'KT' },
      { x: VIEW.width * 0.68, label: 'HDG', value: String(hud.hdgDeg).padStart(3, '0'), unit: 'DEG' },
    ];
    for (const g of gauges) {
      ctx.beginPath();
      ctx.arc(g.x, gy + 46, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#101c28';
      ctx.fill();
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(ctx, g.value, g.x, gy + 44, 17, '#cfe9ff', 'center', 700);
      text(ctx, `${g.label} ${g.unit}`, g.x, gy + 66, 10, PALETTE.hudDim, 'center');
    }
  }

  function drawAttitude(f, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-f.roll);
    ctx.translate(0, f.pitch * r * 1.6);
    ctx.fillStyle = '#2f7fc2';
    ctx.fillRect(-r, -r * 2, r * 2, r * 2);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-r, 0, r * 2, r * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#cfe9ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Fixed aircraft symbol.
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 7);
    ctx.stroke();
    text(ctx, 'ATT', x, y + r + 16, 10, PALETTE.hudDim, 'center');
  }

  function drawHud(f, world, t) {
    const hud = flightHud(f);
    const next = world.nextRing(f.z);
    // Top-left: altitude + vertical speed.
    panel(ctx, 16, 14, 150, 74);
    text(ctx, 'ALTITUDE', 28, 34, 11, PALETTE.hudDim);
    text(ctx, String(hud.altFt).padStart(4, '0'), 28, 66, 30, '#cfe9ff', 'left', 700);
    text(ctx, 'FT', 132, 66, 13, PALETTE.hudDim);
    text(ctx, `VSI ${hud.vsFpm >= 0 ? '+' : ''}${hud.vsFpm} FT/MIN`, 28, 82, 11, PALETTE.hudDim);
    // Top-centre: heading tape.
    const tapeW = 320;
    const tx = VIEW.width / 2 - tapeW / 2;
    panel(ctx, tx, 14, tapeW, 46);
    ctx.save();
    ctx.beginPath();
    rr(ctx, tx, 14, tapeW, 46, 8);
    ctx.clip();
    const degPerPx = 0.55;
    for (let d = -60; d <= 60; d += 5) {
      const deg = ((Math.round((hud.hdgDeg + d) / 5) * 5) % 360 + 360) % 360;
      const dx = tx + tapeW / 2 + ((deg - hud.hdgDeg + 540) % 360 - 180) / degPerPx;
      if (dx < tx + 6 || dx > tx + tapeW - 6) continue;
      const major = deg % 30 === 0;
      ctx.strokeStyle = major ? '#cfe9ff' : 'rgba(207,233,255,0.4)';
      ctx.beginPath();
      ctx.moveTo(dx, 26);
      ctx.lineTo(dx, major ? 40 : 34);
      ctx.stroke();
      if (major) {
        const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
        text(ctx, label, dx, 54, 10, '#cfe9ff', 'center');
      }
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(VIEW.width / 2 - 6, 14);
    ctx.lineTo(VIEW.width / 2 + 6, 14);
    ctx.lineTo(VIEW.width / 2, 24);
    ctx.closePath();
    ctx.fill();
    text(ctx, `HDG ${String(hud.hdgDeg).padStart(3, '0')}°`, VIEW.width / 2, 76, 12, '#cfe9ff', 'center', 700);
    // Top-right: airspeed + throttle.
    panel(ctx, VIEW.width - 166, 14, 150, 74);
    text(ctx, 'AIRSPEED', VIEW.width - 154, 34, 11, PALETTE.hudDim);
    text(ctx, String(hud.spdKt), VIEW.width - 154, 66, 30, '#cfe9ff', 'left', 700);
    text(ctx, 'KT', VIEW.width - 44, 66, 13, PALETTE.hudDim);
    text(ctx, `THR ${hud.thrPct}%`, VIEW.width - 154, 82, 11, PALETTE.hudDim);
    // Left edge bars: throttle, fuel, damage.
    const bars = [
      { label: 'THR', v: hud.thrPct / 100, color: '#ffb347' },
      { label: 'FUEL', v: hud.fuel / 100, color: hud.fuel < 20 ? '#ff5d5d' : '#37e08a' },
      { label: 'DMG', v: hud.damage / 100, color: '#ff5d5d' },
    ];
    bars.forEach((b, i) => {
      const bx = 16;
      const by = 110 + i * 74;
      panel(ctx, bx, by, 44, 64);
      text(ctx, b.label, bx + 22, by + 13, 9, PALETTE.hudDim, 'center');
      ctx.fillStyle = 'rgba(207,233,255,0.15)';
      ctx.fillRect(bx + 10, by + 20, 24, 34);
      ctx.fillStyle = b.color;
      ctx.fillRect(bx + 10, by + 20 + 34 * (1 - b.v), 24, 34 * b.v);
    });
    // Bottom-left: attitude.
    drawAttitude(f, 78, VIEW.height - 78, 46);
    // Bottom-right: mission block.
    panel(ctx, VIEW.width - 286, VIEW.height - 118, 270, 102);
    const leg = world.legOf(f.z);
    text(ctx, world.legName(f.z), VIEW.width - 272, VIEW.height - 92, 12, PALETTE.gold, 'left', 700);
    text(ctx, `RINGS ${hud.rings} / ${COURSE.ringCount}`, VIEW.width - 272, VIEW.height - 68, 15, '#cfe9ff', 'left', 700);
    text(ctx, next ? `NEXT RING ${Math.max(0, Math.round(next.z - f.z))} M` : 'RUNWAY AHEAD', VIEW.width - 272, VIEW.height - 46, 12, PALETTE.hudDim);
    const mm = Math.floor(hud.time / 60);
    const ss = Math.floor(hud.time % 60).toString().padStart(2, '0');
    text(ctx, `TIME ${mm}:${ss}`, VIEW.width - 272, VIEW.height - 26, 12, PALETTE.hudDim);
    text(ctx, `SCORE ${hud.score}`, VIEW.width - 30, VIEW.height - 68, 15, PALETTE.gold, 'right', 700);
    // Centre: toast, warning, ring callout.
    if (f.toast && f.time < f.toastUntil) {
      ctx.globalAlpha = Math.min(1, (f.toastUntil - f.time) / 0.6);
      text(ctx, f.toast, VIEW.width / 2, 132, 22, PALETTE.gold, 'center', 700);
      ctx.globalAlpha = 1;
    }
    if (f.warn) {
      const blink = Math.sin(t * 8) > -0.3;
      if (blink) text(ctx, `⚠ ${f.warn}`, VIEW.width / 2, 164, 18, PALETTE.warn, 'center', 700);
    }
    if (next && next.z - f.z < 900 && next.z - f.z > 0) {
      text(ctx, `RING ${next.index + 1} AHEAD — THREAD IT!`, VIEW.width / 2, VIEW.height - 140, 16, '#cfe9ff', 'center', 700);
    }
    if (f.gear) text(ctx, 'GEAR DOWN', 16, 110 + 3 * 74 + 26, 12, '#37e08a', 'left', 700);
    text(ctx, 'W/S throttle · arrows pitch & bank · mouse steers · SPACE brake · G gear · C camera · P pause', VIEW.width / 2, VIEW.height - 8, 11, 'rgba(207,233,255,0.45)', 'center', 400);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(3, 8, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const h = 120 + lines.length * 30;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height / 2 - h / 2;
    panel(ctx, x, y, w, h);
    text(ctx, title, VIEW.width / 2, y + 52, 34, accent, 'center', 800);
    lines.forEach((ln, i) => {
      text(ctx, ln, VIEW.width / 2, y + 92 + i * 30, 16, '#cfe9ff', 'center', ln.startsWith('»') ? 700 : 400);
    });
  }

  function draw(state, screen, best) {
    const { f, world, camera, time: t } = state;
    const horizonY = VIEW.height * 0.42 - f.pitch * 160;
    // Chase: 26 m behind and 7 m above the jet. Cockpit: at the pilot's eyes,
    // so rings and bergs arrive at the windshield when the physics says so.
    const cam = camera === 'cockpit'
      ? { x: f.x, y: f.y + 1.5, z: f.z }
      : { x: f.x, y: f.y + 7, z: f.z - 26 };
    ctx.save();
    // Bank the world a little with the roll; the HUD stays level.
    ctx.translate(VIEW.width / 2, horizonY);
    ctx.rotate(-f.roll * 0.28);
    ctx.translate(-VIEW.width / 2, -horizonY);
    drawSky(f, world, horizonY, t);
    drawSea(f, world, cam, horizonY);
    drawCliffs(world, cam, horizonY);
    drawFloes(world, cam, horizonY);
    drawRunway(cam, horizonY, t);
    drawBergs(world, cam, horizonY);
    drawLighthouse(world, cam, horizonY, t);
    drawRings(world, f, cam, horizonY, t);
    ctx.restore();
    if (camera === 'cockpit') {
      drawCockpit(f, flightHud(f));
    } else {
      drawPlane(f, t);
    }
    if (screen === 'play' || screen === 'paused') drawHud(f, world, t);
    if (screen === 'title') {
      overlay('AURORA RUN', [
        'NIGHT OVER THE FROZEN SEA',
        'Thread 12 aurora rings, stay low through the bergs,',
        'then put her down on the lit ice runway.',
        'LEG 1 RING RUN  ·  LEG 2 LOW PASS  ·  LEG 3 LANDING',
        `» PRESS ENTER TO FLY «`,
        best > 0 ? `BEST SCORE ${best}` : 'W/S throttle · arrows pitch & bank · mouse steers · SPACE brake · G gear',
      ], '#7fd4ff');
    } else if (screen === 'paused') {
      overlay('PAUSED', ['» PRESS P TO RESUME «'], '#cfe9ff');
    } else if (screen === 'crash') {
      const hud = flightHud(f);
      overlay('FLIGHT OVER', [
        f.crashReason,
        `RINGS ${hud.rings} / ${COURSE.ringCount}   ·   SCORE ${hud.score}   ·   TIME ${Math.floor(hud.time / 60)}:${String(Math.floor(hud.time % 60)).padStart(2, '0')}`,
        `» PRESS R TO FLY AGAIN «`,
      ], '#ff5d5d');
    } else if (screen === 'landed') {
      const hud = flightHud(f);
      const l = f.landing || { total: 0, base: 0, center: 0, speed: 0 };
      overlay('TOUCHDOWN — MISSION COMPLETE', [
        `LANDING  base ${l.base}  +  centre ${l.center}  +  speed ${l.speed}  =  +${l.total}`,
        `RINGS ${hud.rings} / ${COURSE.ringCount}   ·   LOW PASS ${f.lowPassTime}s   ·   SCORE ${hud.score}`,
        best > 0 ? `BEST SCORE ${Math.max(best, hud.score)}` : '',
        `» PRESS R TO FLY AGAIN «`,
      ].filter(Boolean), '#37e08a');
    }
  }

  return { draw };
}
