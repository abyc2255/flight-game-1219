// Chase-view renderer: projected island mesh, sea, strip, rings and HUD.
// Everything is drawn with canvas paths; there are no image assets.

import { terrainHeight, RUNWAY, LIGHTHOUSE, RINGS } from './world.js';
import { headingDegrees } from './plane.js';

const W = 1280, H = 720, FOCAL = 640;

export function makeCamera(p) {
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  const fy = Math.sin(p.pitch) * 0.55;
  const fl = Math.hypot(fx, fy, fz);
  const f = [fx / fl, fy / fl, fz / fl];
  const r = [Math.cos(p.heading), 0, -Math.sin(p.heading)];
  // Camera up: forward cross right, so the ground stays below the sky.
  const u = [
    f[1] * r[2] - f[2] * r[1],
    f[2] * r[0] - f[0] * r[2],
    f[0] * r[1] - f[1] * r[0],
  ];
  const back = p.airborne ? 40 : 46;
  const cam = [p.x - fx * back, p.y + 13 - fy * back, p.z - fz * back];
  return { cam, f, r, u };
}

function project(c, x, y, z) {
  const dx = x - c.cam[0], dy = y - c.cam[1], dz = z - c.cam[2];
  const cz = dx * c.f[0] + dy * c.f[1] + dz * c.f[2];
  if (cz < 3) return null;
  const cx = dx * c.r[0] + dy * c.r[1] + dz * c.r[2];
  const cy = dx * c.u[0] + dy * c.u[1] + dz * c.u[2];
  return { x: W / 2 + cx / cz * FOCAL, y: H / 2 - cy / cz * FOCAL, z: cz, s: FOCAL / cz };
}

function poly(ctx, pts, fill) {
  if (pts.some((q) => !q)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

function terrainColour(h, slope, x, z) {
  // Checker-hash tint breaks the mesh into fields and scrub patches.
  const tint = ((Math.floor(x / 95) * 73856093) ^ (Math.floor(z / 95) * 19349663)) % 5;
  if (h < 2) return tint > 2 ? '#c9a86a' : '#bfa05f';
  if (h < 26) return slope > 0.5 ? '#7d8f4e' : ['#8fa653', '#87a04f', '#97ad58', '#7f9a4c', '#8fa653'][tint];
  if (h < 80) return slope > 0.55 ? '#6d7f45' : ['#7c9150', '#74904c', '#829a55', '#6f8748', '#7c9150'][tint];
  if (h < 150) return slope > 0.6 ? '#7a6a52' : ['#687c46', '#617544', '#70824a', '#5d7040', '#687c46'][tint];
  if (h < 215) return tint > 2 ? '#8a7358' : '#7d6850';
  return tint > 2 ? '#a68d72' : '#998065';
}

function drawSky(ctx, p) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2c3e70');
  g.addColorStop(0.42, '#7d6a9e');
  g.addColorStop(0.62, '#e08a5a');
  g.addColorStop(0.74, '#f4b06a');
  g.addColorStop(1, '#31456e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Low sun ahead-left of the route, with a halo.
  const sunX = W / 2 - Math.sin(p.heading - 0.7) * 520;
  const sunY = 392 - Math.sin(p.pitch) * 160;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,214,150,0.95)');
  halo.addColorStop(0.18, 'rgba(255,170,100,0.55)');
  halo.addColorStop(1, 'rgba(255,150,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffe3ae';
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 6.29); ctx.fill();
}

function drawSea(ctx, c, p) {
  // Sea fills from the horizon down; the island mesh draws over it.
  const horizon = H / 2 + Math.sin(p.pitch) * 300 + (p.y - 160) * 0.12;
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, '#7d7fa8');
  g.addColorStop(0.25, '#46688c');
  g.addColorStop(1, '#274b6e');
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.max(0, horizon), W, H);
  // Sunset glitter path on the water.
  ctx.fillStyle = 'rgba(255,180,110,0.20)';
  const gx = W / 2 - Math.sin(p.heading - 0.7) * 520;
  ctx.beginPath();
  ctx.moveTo(gx - 26, horizon);
  ctx.lineTo(gx + 26, horizon);
  ctx.lineTo(gx + 150, H);
  ctx.lineTo(gx - 150, H);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain(ctx, c, p) {
  const step = 95, range = 1750;
  const x0 = Math.floor((p.x - range) / step) * step;
  const z0 = Math.floor((p.z - range) / step) * step;
  const quads = [];
  for (let x = x0; x < p.x + range; x += step) {
    for (let z = z0; z < p.z + range; z += step) {
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h11 = terrainHeight(x + step, z + step), h01 = terrainHeight(x, z + step);
      const hMax = Math.max(h00, h10, h11, h01);
      if (hMax < 1) continue;
      const mid = project(c, x + step / 2, (h00 + h11) / 2, z + step / 2);
      if (!mid || mid.z > 3400) continue;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      quads.push({ x, z, h00, h10, h11, h01, d: mid.z, fill: terrainColour((h00 + h11) / 2, slope, x, z) });
    }
  }
  quads.sort((a, b) => b.d - a.d);
  for (const q of quads) {
    poly(ctx, [
      project(c, q.x, q.h00, q.z), project(c, q.x + step, q.h10, q.z),
      project(c, q.x + step, q.h11, q.z + step), project(c, q.x, q.h01, q.z + step),
    ], q.fill);
  }
}

function drawRunway(ctx, c) {
  const { x, z, length, width } = RUNWAY;
  const y = 4.6;
  poly(ctx, [
    project(c, x - width, y, z - length / 2), project(c, x + width, y, z - length / 2),
    project(c, x + width, y, z + length / 2), project(c, x - width, y, z + length / 2),
  ], '#4c4a4d');
  for (let i = -4; i <= 4; i++) {
    const zz = z + i * 52;
    poly(ctx, [
      project(c, x - 2.2, y + 0.2, zz - 13), project(c, x + 2.2, y + 0.2, zz - 13),
      project(c, x + 2.2, y + 0.2, zz + 13), project(c, x - 2.2, y + 0.2, zz + 13),
    ], '#f2e6c8');
  }
  // Threshold bars and edge lanterns.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const xx = x + i * 11, zz = z + end * (length / 2 - 14);
      poly(ctx, [
        project(c, xx - 3, y + 0.2, zz - 9), project(c, xx + 3, y + 0.2, zz - 9),
        project(c, xx + 3, y + 0.2, zz + 9), project(c, xx - 3, y + 0.2, zz + 9),
      ], '#ffffff');
    }
  }
  for (let i = 0; i <= 10; i++) {
    const zz = z - length / 2 + i * (length / 10);
    for (const side of [-1, 1]) {
      const q = project(c, x + side * (width + 7), y + 2, zz);
      if (q) {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.4, q.s * 1.5), 0, 6.29); ctx.fill();
      }
    }
  }
}

function drawProps(ctx, c, props, t) {
  const items = [];
  for (const tr of props.trees) {
    const q = project(c, tr.x, tr.y, tr.z);
    if (q && q.z < 2100) items.push({ q, kind: 'tree', o: tr });
  }
  for (const hs of props.houses) {
    const q = project(c, hs.x, hs.y, hs.z);
    if (q && q.z < 2400) items.push({ q, kind: 'house', o: hs });
  }
  for (const b of props.boats) {
    const q = project(c, b.x, 0, b.z);
    if (q && q.z < 2600) items.push({ q, kind: 'boat', o: b });
  }
  items.sort((a, b) => b.q.z - a.q.z);
  for (const { q, kind, o } of items) {
    if (kind === 'tree') {
      const s = q.s * 13 * o.s;
      ctx.fillStyle = o.hue > 0.5 ? '#33512e' : '#40613a';
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - s * 1.7);
      ctx.lineTo(q.x - s * 0.55, q.y);
      ctx.lineTo(q.x + s * 0.55, q.y);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'house') {
      const s = q.s * 15 * o.s;
      ctx.fillStyle = o.warm > 0.5 ? '#e8d9bd' : '#d9c6a4';
      ctx.fillRect(q.x - s * 0.7, q.y - s * 0.75, s * 1.4, s * 0.75);
      ctx.fillStyle = '#9c4a38';
      ctx.beginPath();
      ctx.moveTo(q.x - s * 0.85, q.y - s * 0.75);
      ctx.lineTo(q.x, q.y - s * 1.3);
      ctx.lineTo(q.x + s * 0.85, q.y - s * 0.75);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(q.x - s * 0.16, q.y - s * 0.5, s * 0.32, s * 0.34);
    } else {
      const s = q.s * 12 * o.s;
      ctx.fillStyle = '#e9e2d2';
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - s * 1.5);
      ctx.lineTo(q.x, q.y);
      ctx.lineTo(q.x + s * 0.8, q.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a34';
      ctx.fillRect(q.x - s * 0.8, q.y, s * 1.7, s * 0.24);
    }
  }
  // Lighthouse with a sweeping beam.
  const lh = project(c, LIGHTHOUSE.x, 26, LIGHTHOUSE.z);
  if (lh) {
    const s = lh.s;
    ctx.fillStyle = '#f3ead8';
    ctx.fillRect(lh.x - 5 * s, lh.y - 52 * s, 10 * s, 52 * s);
    ctx.fillStyle = '#b84a3a';
    ctx.fillRect(lh.x - 5 * s, lh.y - 40 * s, 10 * s, 9 * s);
    ctx.fillRect(lh.x - 5 * s, lh.y - 22 * s, 10 * s, 9 * s);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(lh.x, lh.y - 56 * s, 5 * s, 0, 6.29); ctx.fill();
    const beam = Math.sin(t * 0.7) * 0.9;
    const grad = ctx.createLinearGradient(lh.x, lh.y - 56 * s, lh.x + Math.cos(beam) * 340 * s, lh.y - 56 * s + Math.sin(beam) * 60 * s);
    grad.addColorStop(0, 'rgba(255,233,168,0.5)');
    grad.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lh.x, lh.y - 56 * s);
    ctx.lineTo(lh.x + Math.cos(beam - 0.09) * 340 * s, lh.y - 56 * s + Math.sin(beam - 0.09) * 60 * s);
    ctx.lineTo(lh.x + Math.cos(beam + 0.09) * 340 * s, lh.y - 56 * s + Math.sin(beam + 0.09) * 60 * s);
    ctx.closePath(); ctx.fill();
  }
  // Clouds as soft billboards.
  for (const cl of props.clouds) {
    const q = project(c, cl.x, cl.y, cl.z);
    if (!q || q.z > 4200 || q.z < 500) continue;
    const s = Math.min(240, q.s * cl.s);
    ctx.fillStyle = 'rgba(255,226,205,0.42)';
    for (const [ox, oy, rr] of [[0, 0, 0.5], [-0.45, 0.08, 0.36], [0.45, 0.06, 0.4], [0.1, -0.14, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(q.x + ox * s, q.y + oy * s, rr * s, rr * s * 0.42, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

function drawRings(ctx, c, state, t) {
  RINGS.forEach((ring, i) => {
    if (i < state.nextRing) return;
    const isNext = i === state.nextRing;
    const pts = [];
    for (let a = 0; a <= 28; a++) {
      const th = a / 28 * Math.PI * 2;
      pts.push(project(c, ring.x + Math.cos(th) * ring.r, ring.y + Math.sin(th) * ring.r, ring.z));
    }
    if (pts.some((q) => !q)) return;
    ctx.strokeStyle = isNext ? '#ffd166' : 'rgba(255,209,102,0.4)';
    ctx.lineWidth = isNext ? Math.max(3, pts[0].s * 2.4) : 2;
    ctx.shadowColor = isNext ? '#ffb84d' : 'transparent';
    ctx.shadowBlur = isNext ? 18 + Math.sin(t * 4) * 7 : 0;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Lanterns around the rim.
    for (let a = 0; a < 8; a++) {
      const q = pts[Math.floor(a * 28 / 8)];
      ctx.fillStyle = isNext ? '#fff0c0' : 'rgba(255,240,192,0.55)';
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.6, q.s * 1.7), 0, 6.29); ctx.fill();
    }
    if (isNext) {
      const ctr = project(c, ring.x, ring.y, ring.z);
      if (ctr) {
        ctx.fillStyle = '#fff3cf';
        ctx.font = 'bold 20px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), ctr.x, ctr.y + 7);
      }
    }
  });
}

function drawPlane(ctx, p, t) {
  const cx = W / 2, cy = H * 0.66 + Math.sin(t * 2.1) * (p.airborne ? 3 : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.82);
  const s = 1.55;
  ctx.scale(s, s);
  // Shadow-soft wings with cream tips.
  ctx.fillStyle = '#b84a3a';
  ctx.beginPath();
  ctx.moveTo(-118, 6); ctx.lineTo(-30, -6); ctx.lineTo(30, -6); ctx.lineTo(118, 6);
  ctx.lineTo(112, 17); ctx.lineTo(-112, 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2e2c4';
  ctx.fillRect(-118, 4, 26, 12);
  ctx.fillRect(92, 4, 26, 12);
  // Fuselage, seen from behind-above.
  const body = ctx.createLinearGradient(0, -46, 0, 42);
  body.addColorStop(0, '#e8b04b');
  body.addColorStop(0.55, '#c96f3b');
  body.addColorStop(1, '#9c4a38');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 2, 19, 47, 0, 0, 6.29);
  ctx.fill();
  // Canopy glass with sunset glint.
  ctx.fillStyle = '#274b63';
  ctx.beginPath(); ctx.ellipse(0, -14, 12.5, 19, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,205,140,0.75)';
  ctx.beginPath(); ctx.ellipse(-4, -20, 4.5, 9, -0.4, 0, 6.29); ctx.fill();
  // Tailplane and fin.
  ctx.fillStyle = '#b84a3a';
  ctx.beginPath();
  ctx.moveTo(-44, 38); ctx.lineTo(44, 38); ctx.lineTo(38, 47); ctx.lineTo(-38, 47);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f3a30';
  ctx.beginPath();
  ctx.moveTo(0, 18); ctx.lineTo(7, 46); ctx.lineTo(-7, 46);
  ctx.closePath(); ctx.fill();
  // Lantern cargo glowing in the belly hatch.
  ctx.fillStyle = '#ffd98a';
  ctx.shadowColor = '#ffb84d'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(0, 24, 6.5, 0, 6.29); ctx.fill();
  ctx.shadowBlur = 0;
  // Propeller blur at the nose.
  ctx.strokeStyle = 'rgba(240,230,210,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -47, 34, 7, Math.sin(p.prop) * 0.25, 0, 6.29); ctx.stroke();
  ctx.restore();
}

function gauge(ctx, x, y, r, label, value, frac, colour) {
  ctx.fillStyle = 'rgba(16,22,40,0.72)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,170,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r - 2, 0, 6.29); ctx.stroke();
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
  ctx.stroke();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y + r * 0.52);
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,196,0.75)';
  ctx.fillText(label, x, y - r * 0.42);
}

function drawHud(ctx, p, state) {
  // Compass tape across the top.
  const hdg = headingDegrees(p);
  ctx.fillStyle = 'rgba(16,22,40,0.62)';
  ctx.fillRect(W / 2 - 260, 16, 520, 40);
  ctx.strokeStyle = 'rgba(255,225,170,0.5)';
  ctx.strokeRect(W / 2 - 260, 16, 520, 40);
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + (deg - hdg + ((deg - hdg + 540) % 360) - 180 + (hdg - deg)) * 0 + d * 4.2 - ((hdg % 15) * 4.2);
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W'
      : String(Math.floor(deg / 10)).padStart(2, '0');
    ctx.fillStyle = deg % 90 === 0 ? '#ffd166' : 'rgba(255,233,196,0.8)';
    ctx.font = deg % 90 === 0 ? 'bold 19px Georgia, serif' : '14px Georgia, serif';
    if (x > W / 2 - 250 && x < W / 2 + 250) ctx.fillText(label, x, 43);
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 58); ctx.lineTo(W / 2 + 8, 58); ctx.lineTo(W / 2, 68);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, 90);

  // Altitude and speed tapes.
  const altFt = Math.max(0, Math.round(p.y * 3.28));
  const spdKt = Math.round(p.speed * 1.94);
  for (const [x, label, value] of [[86, 'ALT ft', altFt], [W - 86, 'SPD kt', spdKt]]) {
    ctx.fillStyle = 'rgba(16,22,40,0.66)';
    ctx.fillRect(x - 62, 150, 124, 300);
    ctx.strokeStyle = 'rgba(255,225,170,0.45)';
    ctx.strokeRect(x - 62, 150, 124, 300);
    ctx.fillStyle = 'rgba(255,233,196,0.75)';
    ctx.font = '13px Georgia, serif';
    ctx.fillText(label, x, 176);
    ctx.fillStyle = '#ffe9c4';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText(String(value), x, 308);
    const frac = label.startsWith('ALT') ? Math.min(1, p.y / 700) : Math.min(1, p.speed / 96);
    ctx.fillStyle = 'rgba(255,209,102,0.25)';
    ctx.fillRect(x - 40, 340, 80, 84);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x - 40, 424 - frac * 84, 80, frac * 84);
  }

  gauge(ctx, 120, H - 92, 58, 'THROTTLE', `${Math.round(p.throttle * 100)}%`, p.throttle, '#ffd166');
  gauge(ctx, 252, H - 92, 58, 'FUEL', `${Math.max(0, Math.round(state.fuel))}%`, state.fuel / 100, state.fuel < 22 ? '#ff7a5c' : '#9fd48a');
  gauge(ctx, W - 120, H - 92, 58, 'CLIMB', `${p.vy >= 0 ? '+' : ''}${Math.round(p.vy * 197)}`, 0.5 + p.vy / 44, '#8ac6e8');

  // Route progress, timer and score.
  ctx.fillStyle = 'rgba(16,22,40,0.66)';
  ctx.fillRect(W / 2 - 230, H - 66, 460, 50);
  ctx.strokeStyle = 'rgba(255,225,170,0.45)';
  ctx.strokeRect(W / 2 - 230, H - 66, 460, 50);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 20px Georgia, serif';
  const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  const route = state.nextRing < RINGS.length
    ? `RING ${state.nextRing + 1} / ${RINGS.length}`
    : 'LAND ON THE STRIP';
  ctx.fillText(`${route}   ·   ${mins}:${String(secs).padStart(2, '0')}   ·   SCORE ${state.score}`, W / 2, H - 34);

  if (p.stall > 0.25 && p.airborne) {
    ctx.fillStyle = `rgba(255,90,60,${0.65 + Math.sin(state.time * 9) * 0.3})`;
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText('STALL — NOSE DOWN', W / 2, 150);
  }
  if (state.message && state.time < state.messageUntil) {
    ctx.fillStyle = 'rgba(16,22,40,0.7)';
    const w = ctx.measureText(state.message).width + 90;
    ctx.fillRect(W / 2 - w / 2, 104, w, 44);
    ctx.fillStyle = '#ffe9c4';
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(state.message, W / 2, 134);
  }
  // Bearing arrow to the next ring or the strip.
  const target = state.nextRing < RINGS.length ? RINGS[state.nextRing] : { x: RUNWAY.x, z: RUNWAY.z };
  const bearing = Math.atan2(target.x - p.x, target.z - p.z);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  ctx.save();
  ctx.translate(W / 2, 128);
  ctx.rotate(rel);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(9, 8); ctx.lineTo(0, 2); ctx.lineTo(-9, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, p, state, props, t) {
  const c = makeCamera(p);
  drawSky(ctx, p);
  drawSea(ctx, c, p);
  drawTerrain(ctx, c, p);
  drawRunway(ctx, c);
  drawProps(ctx, c, props, t);
  drawRings(ctx, c, state, t);
  drawPlane(ctx, p, t);
  drawHud(ctx, p, state);
}
