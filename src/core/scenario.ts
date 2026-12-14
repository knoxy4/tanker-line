/** Deterministic M1 test map: terrain, fuels, town, base, ignition, wind schedule. */
import { createGrid, Fuel, idx, type Grid, type Wind } from './grid';
import { createRng, type Rng } from './rng';

export const MAP_W = 320;
export const MAP_H = 180;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** A wind keyframe. `fromDeg` is meteorological (the direction the wind comes FROM, 0 = north, clockwise). */
export interface WindKey {
  t: number;
  fromDeg: number;
  kts: number;
}

export interface Scenario {
  seed: number;
  grid: Grid;
  town: Rect;
  /** 1 where a cell belongs to the town. */
  townMask: Uint8Array;
  townCells: number;
  base: Circle;
  ignition: { x: number; y: number };
  windSchedule: WindKey[];
}

/** Convert meteorological "from" degrees to the direction the wind blows TOWARD in grid space (+y south). */
export function windFromDeg(fromDeg: number, kts: number): Wind {
  const toRad = ((fromDeg + 180) * Math.PI) / 180;
  return { dx: Math.sin(toRad), dy: -Math.cos(toRad), kts };
}

/** Wind at sim time t: the last keyframe at or before t (shifts are instantaneous in M1). */
export function windAt(schedule: readonly WindKey[], t: number): WindKey {
  let cur = schedule[0]!;
  for (const k of schedule) if (k.t <= t) cur = k;
  return cur;
}

/** Seconds until the next wind shift, or null if none is pending. */
export function nextShiftIn(schedule: readonly WindKey[], t: number): number | null {
  for (const k of schedule) if (k.t > t) return k.t - t;
  return null;
}

/** Bilinear value noise on a coarse lattice. Deterministic given the rng stream. */
function valueNoise(rng: Rng, w: number, h: number, cell: number): Float32Array {
  const lw = Math.ceil(w / cell) + 2;
  const lh = Math.ceil(h / cell) + 2;
  const lattice = new Float32Array(lw * lh);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = y / cell;
    const y0 = Math.floor(gy);
    const ty = gy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const gx = x / cell;
      const x0 = Math.floor(gx);
      const tx = gx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = lattice[y0 * lw + x0]!;
      const b = lattice[y0 * lw + x0 + 1]!;
      const c = lattice[(y0 + 1) * lw + x0]!;
      const d = lattice[(y0 + 1) * lw + x0 + 1]!;
      out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

export function createScenario(seed: number): Scenario {
  const rng = createRng(seed);
  const terrainRng = rng.fork('terrain');
  const w = MAP_W;
  const h = MAP_H;
  const grid = createGrid(w, h);

  const coarse = valueNoise(terrainRng.fork('fuel-coarse'), w, h, 40);
  const fine = valueNoise(terrainRng.fork('fuel-fine'), w, h, 12);
  const loadNoise = valueNoise(terrainRng.fork('load'), w, h, 8);
  const hills = valueNoise(terrainRng.fork('hills'), w, h, 48);

  // A ridge running SW -> NE through the middle of the map, plus rolling hills. Units: cells of rise.
  const ridgeOffset = terrainRng.int(-20, 20);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(grid, x, y);
      const d = (x - w / 2) * 0.45 + (y - h / 2) - ridgeOffset;
      const ridge = 6 * Math.exp(-(d * d) / (2 * 22 * 22));
      grid.elevation[i] = ridge + 4 * hills[i]!;

      const n = 0.7 * coarse[i]! + 0.3 * fine[i]!;
      grid.fuel[i] = n < 0.4 ? Fuel.GRASS : n < 0.62 ? Fuel.BRUSH : Fuel.TIMBER;
      grid.load[i] = 0.7 + 0.6 * loadNoise[i]!;
    }
  }

  // River: meanders north-south on the west side, upwind of the ignition.
  const riverRng = terrainRng.fork('river');
  const rx0 = 34 + riverRng.int(-4, 4);
  const phase = riverRng.next() * Math.PI * 2;
  for (let y = 0; y < h; y++) {
    const cx = Math.round(rx0 + 6 * Math.sin(y / 17 + phase));
    for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx;
      if (x >= 0 && x < w) grid.fuel[idx(grid, x, y)] = Fuel.WATER;
    }
  }

  // Road: 3 cells wide, east-west along the south edge, from the base to the far side.
  const roadY = h - 14;
  for (let x = 0; x < w; x++) {
    for (let dy = -1; dy <= 1; dy++) grid.fuel[idx(grid, x, roadY + dy)] = Fuel.ROAD;
  }

  // Town in the northeast: structures burn like brush, streets are grass verges (burnable, so they don't act as firebreaks).
  const town: Rect = { x: 228, y: 26, w: 46, h: 38 };
  const townMask = new Uint8Array(w * h);
  let townCells = 0;
  for (let y = town.y; y < town.y + town.h; y++) {
    for (let x = town.x; x < town.x + town.w; x++) {
      const i = idx(grid, x, y);
      townMask[i] = 1;
      townCells++;
      const street = (x - town.x) % 8 === 0 || (y - town.y) % 8 === 0;
      grid.fuel[i] = street ? Fuel.GRASS : Fuel.BRUSH;
      grid.load[i] = 1;
    }
  }

  // Reload base: a circle at the west edge next to the road.
  const base: Circle = { x: 14, y: roadY - 12, r: 10 };
  for (let y = base.y - base.r; y <= base.y + base.r; y++) {
    for (let x = base.x - base.r; x <= base.x + base.r; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if ((x - base.x) ** 2 + (y - base.y) ** 2 <= base.r * base.r) grid.fuel[idx(grid, x, y)] = Fuel.ROCK;
    }
  }

  // Ignition: southwest of town, so the initial wind runs it east and the shift turns it onto the town.
  const ignRng = rng.fork('ignition');
  const ignition = { x: 96 + ignRng.int(-6, 6), y: 112 + ignRng.int(-6, 6) };
  for (let y = ignition.y - 1; y <= ignition.y + 1; y++) {
    for (let x = ignition.x - 1; x <= ignition.x + 1; x++) {
      grid.fuel[idx(grid, x, y)] = Fuel.GRASS;
    }
  }

  const windRng = rng.fork('wind');
  const windSchedule: WindKey[] = [
    { t: 0, fromDeg: 265 + windRng.int(-10, 10), kts: 8 + windRng.int(-1, 1) },
    { t: 120, fromDeg: 210 + windRng.int(-10, 10), kts: 12 + windRng.int(-1, 1) },
  ];

  return { seed, grid, town, townMask, townCells, base, ignition, windSchedule };
}
