// Lantern Coast: one island, a harbour town, a lighthouse and a grass strip.
// World units are metres. x runs east, z runs north, y is up.

export const RUNWAY = { x: 0, z: -420, heading: 0, length: 520, width: 46 };
export const LIGHTHOUSE = { x: 640, z: 980 };

// The courier route: eight lantern rings over the coast, then home to land.
export const RINGS = [
  { x: 0,    y: 150, z: 260,  r: 34 },
  { x: -260, y: 190, z: 760,  r: 34 },
  { x: -620, y: 240, z: 1180, r: 36 },
  { x: -180, y: 300, z: 1620, r: 36 },
  { x: 420,  y: 270, z: 1880, r: 38 },
  { x: 760,  y: 210, z: 1420, r: 36 },
  { x: 620,  y: 170, z: 820,  r: 34 },
  { x: 180,  y: 140, z: 240,  r: 34 },
];

function ridge(x, z, cx, cz, sx, sz, h) {
  const dx = (x - cx) / sx, dz = (z - cz) / sz;
  return h * Math.exp(-(dx * dx + dz * dz));
}

// Island heightfield: a main ridge, two shoulders and a flat airfield shelf.
export function terrainHeight(x, z) {
  let h = -14;
  h += ridge(x, z, -350, 1500, 950, 1100, 265);
  h += ridge(x, z, 650, 1750, 800, 900, 205);
  h += ridge(x, z, 100, 700, 1150, 850, 120);
  h += ridge(x, z, -900, 300, 620, 700, 95);
  h += ridge(x, z, 950, 250, 700, 650, 80);
  h += 9 * Math.sin(x * 0.004 + z * 0.0026) + 6 * Math.sin(z * 0.006 - x * 0.0018);
  h = -10 + (h + 14) * 0.58;
  // Flatten the airfield shelf around the strip so landing is fair.
  const dStrip = Math.hypot(x - RUNWAY.x, (z - RUNWAY.z) * 0.55);
  const shelf = Math.max(0, 1 - dStrip / 520);
  h = h * (1 - shelf * shelf) + 4 * shelf * shelf;
  // Flatten the harbour apron by the town.
  const dTown = Math.hypot(x - 520, z - 620);
  const town = Math.max(0, 1 - dTown / 420);
  h = h * (1 - town * town * 0.85) + 7 * town * town * 0.85;
  return h;
}

export function groundAt(x, z) {
  return Math.max(0, terrainHeight(x, z));
}

// Deterministic scatter so every flight crosses the same coast.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function scatterProps() {
  const rand = seeded(20261219);
  const trees = [], houses = [], boats = [], clouds = [];
  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const x = -1500 + rand() * 3000, z = -700 + rand() * 3200;
    const h = terrainHeight(x, z);
    if (h > 14 && h < 190 && Math.hypot(x, z + 420) > 330) {
      trees.push({ x, z, y: h, s: 0.7 + rand() * 0.9, hue: rand() });
    }
  }
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, d = 40 + rand() * 300;
    const x = 520 + Math.cos(a) * d, z = 620 + Math.sin(a) * d * 0.8;
    houses.push({ x, z, y: groundAt(x, z), s: 0.8 + rand() * 0.7, warm: rand() });
  }
  for (let i = 0; i < 14; i++) {
    boats.push({ x: -1400 + rand() * 2800, z: -500 + rand() * 2900, a: rand() * 6.28, s: 0.8 + rand() });
  }
  for (let i = 0; i < 60; i++) {
    clouds.push({ x: -2200 + rand() * 4400, y: 460 + rand() * 280, z: -900 + rand() * 4200, s: 80 + rand() * 150 });
  }
  return { trees, houses, boats, clouds };
}
