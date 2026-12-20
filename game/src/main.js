// Lantern Coast Courier — fly the lantern route at dusk, then land home.
// Keyboard and mouse: arrows/WASD steer, Shift/Ctrl or W/S throttle trim,
// mouse position banks and pitches, Space boosts the throttle to full.

import { newFlight, stepPlane } from './plane.js';
import { RINGS, scatterProps } from './world.js';
import { drawScene } from './render.js';
import { startAudio, updateAudio, chime, thud } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const props = scatterProps();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let screen = 'title'; // title | flying | won | crashed
let plane = newFlight();
let state = freshState();
let keys = {};
let mouse = { x: 0, y: 0, active: false };
let last = performance.now();
let titleT = 0;

function freshState() {
  return {
    nextRing: 0, score: 0, time: 0, fuel: 100,
    message: '', messageUntil: 0, best: Number(localStorage.getItem('lcc-best') || 0),
  };
}

function say(text, seconds = 3.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function startFlight() {
  plane = newFlight();
  state = freshState();
  screen = 'flying';
  say('Throttle up — Shift, or hold Space. Lift off past 55 kt.', 4.5);
  startAudio();
}

function readInput() {
  let pitch = 0, roll = 0, throttle = 0;
  if (keys.ArrowUp || keys.KeyW) pitch += 1;
  if (keys.ArrowDown || keys.KeyS) pitch -= 1;
  if (keys.ArrowLeft || keys.KeyA) roll -= 1;
  if (keys.ArrowRight || keys.KeyD) roll += 1;
  if (keys.ShiftLeft || keys.ShiftRight) throttle += 1;
  if (keys.ControlLeft || keys.ControlRight) throttle -= 1;
  if (keys.Space) throttle += 2.2;
  if (mouse.active && roll === 0 && pitch === 0) {
    roll = Math.max(-1, Math.min(1, mouse.x * 1.6));
    pitch = Math.max(-1, Math.min(1, -mouse.y * 1.5));
  }
  return { pitch, roll, throttle };
}

function checkRings(prevZ) {
  if (state.nextRing >= RINGS.length) return;
  const ring = RINGS[state.nextRing];
  const crossed = (prevZ - ring.z) * (plane.z - ring.z) <= 0 && Math.abs(plane.z - ring.z) < 60;
  const near = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z) < ring.r + 14;
  if (crossed && Math.hypot(plane.x - ring.x, plane.y - ring.y) < ring.r) {
    const centre = 1 - Math.hypot(plane.x - ring.x, plane.y - ring.y) / ring.r;
    const gained = 400 + Math.round(centre * 600);
    state.score += gained;
    state.nextRing += 1;
    chime(state.nextRing >= RINGS.length ? [880, 1174, 1568] : [880, 1318]);
    say(state.nextRing >= RINGS.length
      ? `Route complete +${gained} — bring her home to the strip.`
      : `Ring ${state.nextRing} lit +${gained}. Follow the gold arrow.`);
  } else if (near && crossed) {
    say('So close — thread the middle of the ring.', 2);
  }
}

function update(dt) {
  titleT += dt;
  if (screen !== 'flying') return;
  state.time += dt;
  state.fuel = Math.max(0, state.fuel - dt * (0.35 + plane.throttle * 0.85));
  const input = readInput();
  if (state.fuel <= 0) {
    input.throttle = -2;
    if (plane.throttle > 0.02) say('Fuel dry — glide her down gentle.', 3);
  }
  const prevZ = plane.z;
  const wasAirborne = plane.airborne;
  stepPlane(plane, input, dt);
  if (!wasAirborne && plane.airborne) {
    say('Airborne. Ring 1 is ahead over the water.', 3.4);
    chime([659, 988]);
  }
  checkRings(prevZ);
  updateAudio(plane.throttle, plane.speed, plane.airborne);
  if (plane.landed) {
    const routeDone = state.nextRing >= RINGS.length;
    const timeBonus = Math.max(0, 2400 - Math.round(state.time) * 9);
    const fuelBonus = Math.round(state.fuel) * 12;
    state.score += (routeDone ? 1500 : 300) + timeBonus + fuelBonus;
    state.routeDone = routeDone;
    state.timeBonus = timeBonus;
    state.fuelBonus = fuelBonus;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem('lcc-best', String(state.best));
    }
    screen = 'won';
    chime([784, 1046, 1318, 1568]);
  } else if (plane.crashed) {
    screen = 'crashed';
    thud();
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(13,19,38,0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitle() {
  // A slow scenic orbit behind the title: the plane parked at golden hour.
  plane = newFlight();
  plane.y = 120; plane.z = 500; plane.x = -180; plane.heading = 0.5;
  plane.pitch = 0.06; plane.roll = -0.18; plane.speed = 52; plane.throttle = 0.7;
  plane.airborne = true;
  state = freshState();
  state.nextRing = 1;
  drawScene(ctx, plane, state, props, titleT);
  panel(300, 92, 680, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('Lantern Coast', 640, 190);
  ctx.fillText('Courier', 640, 258);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillText('Eight lantern rings over the coast at dusk —', 640, 312);
  ctx.fillText('then bring the little courier home to the strip.', 640, 344);
  ctx.font = '20px Georgia, serif';
  ctx.fillText('↑ ↓ pitch      ← → bank      Shift / Ctrl throttle', 640, 402);
  ctx.fillText('Mouse steers too · Space = full throttle · M mute', 640, 434);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText('Press ENTER or click to fly', 640, 500);
  if (state.best > 0) {
    ctx.fillStyle = 'rgba(255,233,196,0.8)';
    ctx.font = '18px Georgia, serif';
    ctx.fillText(`Best delivery: ${state.best}`, 640, 534);
  }
}

function drawEnd(won) {
  drawScene(ctx, plane, state, props, titleT);
  panel(340, 150, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd166' : '#ff9a7a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'Delivered!' : 'Down in the heather', 640, 240);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '22px Georgia, serif';
  if (won) {
    ctx.fillText(state.routeDone
      ? 'Every lantern lit, and a landing to write home about.'
      : 'Home safe — though some lanterns still wait unlit.', 640, 292);
    ctx.fillText(`Rings ${state.nextRing}/${RINGS.length} · time ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')} · fuel ${Math.round(state.fuel)}%`, 640, 344);
    ctx.fillText(`Time bonus +${state.timeBonus} · fuel bonus +${state.fuelBonus}`, 640, 382);
  } else {
    ctx.fillText(`Rings lit ${state.nextRing}/${RINGS.length} before the coast won.`, 640, 300);
    ctx.fillText('Gentle on the stick, watch the stall warning,', 640, 344);
    ctx.fillText('and land slow, flat and down the middle.', 640, 378);
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(`SCORE ${state.score}`, 640, 452);
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText('Press ENTER or click to fly again', 640, 508);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // Screenshot scenes hold their pose so the dossier shows the intended frame.
  if (!shot || screen === 'title') update(dt);
  else titleT += dt;
  if (screen === 'title') drawTitle();
  else if (screen === 'flying') drawScene(ctx, plane, state, props, titleT);
  else drawEnd(screen === 'won');
  requestAnimationFrame(frame);
}

// Screenshot scenes for the entry dossier: real renders of this same code.
function setupShot(name) {
  if (name === 'title') { screen = 'title'; return; }
  plane = newFlight();
  state = freshState();
  screen = 'flying';
  if (name === 'rings') {
    Object.assign(plane, { x: -120, y: 205, z: 620, heading: -0.32, pitch: 0.1, roll: -0.42, speed: 54, throttle: 0.72, airborne: true, vy: 4 });
    state.nextRing = 1; state.score = 860; state.time = 74; state.fuel = 81;
    say('Ring 1 lit +860. Follow the gold arrow.', 99);
  } else if (name === 'coast') {
    Object.assign(plane, { x: 430, y: 285, z: 1560, heading: 0.85, pitch: 0.04, roll: 0.38, speed: 61, throttle: 0.8, airborne: true, vy: 1 });
    state.nextRing = 5; state.score = 4310; state.time = 168; state.fuel = 57;
  } else if (name === 'landing') {
    Object.assign(plane, { x: 6, y: 74, z: -980, heading: 0.02, pitch: -0.08, roll: 0.05, speed: 39, throttle: 0.34, airborne: true, vy: -3.4 });
    state.nextRing = 8; state.score = 6920; state.time = 246; state.fuel = 34;
    say('Route complete — bring her home to the strip.', 99);
  } else if (name === 'won') {
    Object.assign(plane, { x: 0, y: 7, z: -380, heading: 0, speed: 8, throttle: 0.08, landed: true });
    state.nextRing = 8; state.score = 9840; state.time = 271; state.fuel = 29;
    state.routeDone = true; state.timeBonus = 0; state.fuelBonus = 348;
    screen = 'won';
  }
}

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' && screen !== 'flying') startFlight();
  if (e.code === 'KeyR' && screen === 'flying') startFlight();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', () => {
  if (screen !== 'flying') startFlight();
  else startAudio();
});

if (shot) setupShot(shot);
requestAnimationFrame(frame);
