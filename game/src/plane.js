// The courier plane: a forgiving little taildragger with real-feeling energy.
// Pitch trades speed for height, banking turns, throttle feeds both.

import { groundAt, RUNWAY } from './world.js';

export function newFlight() {
  return {
    x: 0, y: 6, z: RUNWAY.z - 210,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vy: 0,
    airborne: false, crashed: false, landed: false,
    stall: 0, prop: 0,
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function stepPlane(p, input, dt) {
  if (p.crashed || p.landed) return;
  p.prop += dt * (4 + p.throttle * 46);
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);

  if (!p.airborne) {
    // Ground roll down the strip; lift off when the wing is ready.
    p.speed += (p.throttle * 26 - p.speed * 0.11 - 1.2) * dt;
    p.speed = Math.max(0, p.speed);
    p.heading += input.roll * dt * 0.12 * Math.min(1, p.speed / 18);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y = groundAt(p.x, p.z) + 3;
    p.roll += (input.roll * 0.06 - p.roll) * dt * 4;
    p.pitch += ((p.speed > 24 ? 0.16 : 0) - p.pitch) * dt * 2.2;
    if (p.speed > 27 && input.pitch > -0.2) {
      p.airborne = true;
      p.vy = 3.2;
    }
    if (Math.abs(p.x - RUNWAY.x) > 260 && p.speed > 14) p.crashed = true;
    return;
  }

  // Airborne: pitch and roll chase the stick, energy does the rest.
  const authority = clamp(p.speed / 42, 0.35, 1.15);
  p.pitch += (input.pitch * 0.52 * authority - p.pitch) * dt * 2.6;
  p.roll += (input.roll * 1.05 - p.roll) * dt * 3.1;
  p.heading += Math.sin(p.roll) * dt * 0.62 * authority;

  const thrust = p.throttle * 17;
  const drag = p.speed * 0.16 + Math.abs(p.roll) * 2.4;
  const gravityAlongPath = Math.sin(p.pitch) * 13.5;
  p.speed = clamp(p.speed + (thrust - drag - gravityAlongPath) * dt, 9, 96);

  p.stall = p.speed < 24 ? Math.min(1, p.stall + dt * 1.6) : Math.max(0, p.stall - dt * 2);
  const lift = Math.sin(p.pitch) * p.speed - p.stall * 13 - 1.1;
  p.vy += (lift - p.vy) * dt * 1.9;

  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 780);

  const ground = groundAt(p.x, p.z);
  // Ground effect cushions the last metres over the strip.
  if (p.y - ground < 26 && p.vy < 0) p.vy *= Math.max(0.55, 1 - dt * 2.2);
  if (p.y <= ground + 3) {
    const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.width
      && p.z > RUNWAY.z - RUNWAY.length / 2 && p.z < RUNWAY.z + RUNWAY.length / 2;
    const headingOk = Math.abs(Math.sin(p.heading)) < 0.34;
    if (onStrip && headingOk && p.vy > -10.5 && p.speed < 68 && Math.abs(p.roll) < 0.55) {
      p.landed = true;
      p.y = ground + 3;
      p.pitch = 0; p.roll = 0;
    } else {
      p.crashed = true;
      p.y = ground + 2;
    }
  }
}

export function headingDegrees(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}
