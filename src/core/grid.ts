/** Fire field: struct-of-arrays on typed arrays, stepped as a cellular automaton. */
import type { Rng } from './rng';

export const Fuel = {
  ROCK: 0,
  GRASS: 1,
  BRUSH: 2,
  TIMBER: 3,
  ROAD: 4,
  WATER: 5,
} as const;
export type Fuel = (typeof Fuel)[keyof typeof Fuel];

export const CellState = {
  UNBURNED: 0,
  BURNING: 1,
  BURNED: 2,
} as const;
export type CellState = (typeof CellState)[keyof typeof CellState];

/** Wind as the direction it blows TOWARD (unit vector, +x east, +y south) plus speed in knots. */
export interface Wind {
  dx: number;
  dy: number;
  kts: number;
}

/** Every tuning constant for the fire model. Shape targets matter more than exact values. */
export const FIRE_TUNING = {
  /** Base ignition rate (per second) into a cell of this fuel from one burning neighbor. Index = Fuel. */
  baseRate: [0, 0.05, 0.025, 0.013, 0, 0],
  /** Seconds a cell of this fuel burns at load 1.0. Index = Fuel. */
  burnSeconds: [0, 8, 20, 40, 0, 0],
  /** Retardant coverage needed to fully block ignition. Above 1.0 means full coverage never fully blocks. */
  blockAt: [1, 0.35, 0.7, 1.4, 1, 1],
  /** Wind: rate *= exp(windK * kts * cos(angle between wind and spread direction)). */
  windK: 0.24,
  /** Slope: rate *= exp(slopeK * (elev[target] - elev[source])), elevation in grid cells of rise. */
  slopeK: 0.9,
  slopeClamp: 4,
  /** Diagonal neighbors are sqrt(2) away. */
  diagonalFactor: Math.SQRT1_2,
  /** Retardant coverage lost per second (exponential). ~0.0015 => half-life ~7.7 min. */
  retardantDecay: 0.0015,
  /** Retardant on a burning cell cuts its outgoing spread by up to this fraction. */
  burningSuppression: 0.6,
  /** Per-second chance (times coverage) that retardant puts out a burning cell. */
  extinguishRate: 0.08,
} as const;

export interface Grid {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  fuel: Uint8Array;
  load: Float32Array;
  state: Uint8Array;
  /** Write buffer for state during step(); swapped with `state` at the end of each step. */
  stateNext: Uint8Array;
  burnTimer: Float32Array;
  retardant: Float32Array;
  elevation: Float32Array;
}

export function createGrid(width: number, height: number): Grid {
  const size = width * height;
  return {
    width,
    height,
    size,
    fuel: new Uint8Array(size),
    load: new Float32Array(size).fill(1),
    state: new Uint8Array(size),
    stateNext: new Uint8Array(size),
    burnTimer: new Float32Array(size),
    retardant: new Float32Array(size),
    elevation: new Float32Array(size),
  };
}

export function isBurnable(fuel: number): boolean {
  return fuel === Fuel.GRASS || fuel === Fuel.BRUSH || fuel === Fuel.TIMBER;
}

export function idx(grid: Grid, x: number, y: number): number {
  return y * grid.width + x;
}

/** Ignite a cell directly (scenario ignition, tests). Returns false if the cell can't burn. */
export function ignite(grid: Grid, i: number): boolean {
  if (grid.state[i] !== CellState.UNBURNED || !isBurnable(grid.fuel[i]!)) return false;
  grid.state[i] = CellState.BURNING;
  grid.burnTimer[i] = FIRE_TUNING.burnSeconds[grid.fuel[i]!]! * grid.load[i]!;
  return true;
}

/** Fraction of ignitions blocked by retardant coverage, fuel-aware: thin coverage stops grass and fails in timber. */
export function block(retardant: number, fuel: number): number {
  const b = retardant / FIRE_TUNING.blockAt[fuel]!;
  return b >= 1 ? 1 : b <= 0 ? 0 : b;
}

const NX = [-1, 0, 1, -1, 1, -1, 0, 1];
const NY = [-1, -1, -1, 0, 0, 1, 1, 1];
const NLEN = NX.map((x, k) => Math.hypot(x, NY[k]!));
const NUX = NX.map((x, k) => x / NLEN[k]!);
const NUY = NY.map((y, k) => y / NLEN[k]!);

const WIND_SCRATCH = new Float64Array(8);

export interface StepResult {
  newIgnitions: number;
  burnedOut: number;
}

/**
 * Advance the fire by dt seconds. Reads only `state`, writes `stateNext`, then swaps,
 * so iteration order can't bias spread. RNG draws happen in a fixed order (row-major).
 */
export function step(grid: Grid, wind: Wind, rng: Rng, dt: number): StepResult {
  const { width, height, fuel, load, state, stateNext, burnTimer, retardant, elevation } = grid;
  const T = FIRE_TUNING;
  stateNext.set(state);

  // Per-direction wind factor is the same for every cell this step.
  const windF = WIND_SCRATCH;
  for (let k = 0; k < 8; k++) {
    const cos = wind.dx * NUX[k]! + wind.dy * NUY[k]!;
    windF[k] = Math.exp(T.windK * wind.kts * cos) * (NLEN[k]! > 1 ? T.diagonalFactor : 1);
  }

  const decay = Math.exp(-T.retardantDecay * dt);
  let newIgnitions = 0;
  let burnedOut = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (retardant[i]! > 0) retardant[i] = retardant[i]! * decay;
      if (state[i] !== CellState.BURNING) continue;

      const ret = retardant[i]!;
      const intensity = 1 - T.burningSuppression * (ret > 1 ? 1 : ret);

      for (let k = 0; k < 8; k++) {
        const nx = x + NX[k]!;
        const ny = y + NY[k]!;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        if (state[j] !== CellState.UNBURNED || stateNext[j] !== CellState.UNBURNED) continue;
        const f = fuel[j]!;
        const base = T.baseRate[f]!;
        if (base <= 0) continue;
        let rise = (elevation[j]! - elevation[i]!) * T.slopeK;
        if (rise > T.slopeClamp) rise = T.slopeClamp;
        else if (rise < -T.slopeClamp) rise = -T.slopeClamp;
        const rate = base * windF[k]! * Math.exp(rise) * intensity * (1 - block(retardant[j]!, f));
        const p = 1 - Math.exp(-rate * dt);
        if (rng.next() < p) {
          stateNext[j] = CellState.BURNING;
          burnTimer[j] = T.burnSeconds[f]! * load[j]!;
          newIgnitions++;
        }
      }

      if (ret > 0 && rng.next() < T.extinguishRate * ret * dt) {
        stateNext[i] = CellState.BURNED;
        burnTimer[i] = 0;
        burnedOut++;
        continue;
      }
      burnTimer[i] = burnTimer[i]! - dt;
      if (burnTimer[i]! <= 0) {
        stateNext[i] = CellState.BURNED;
        burnTimer[i] = 0;
        burnedOut++;
      }
    }
  }

  grid.state = stateNext;
  grid.stateNext = state;
  return { newIgnitions, burnedOut };
}

/** FNV-1a over the state and burn timers. Equal hashes => identical fire fields. */
export function hashGrid(grid: Grid): string {
  let h = 0x811c9dc5;
  const bytes = [grid.state, new Uint8Array(grid.burnTimer.buffer), new Uint8Array(grid.retardant.buffer)];
  for (const b of bytes) {
    for (let i = 0; i < b.length; i++) {
      h ^= b[i]!;
      h = Math.imul(h, 0x01000193);
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function countState(grid: Grid, s: CellState): number {
  let n = 0;
  for (let i = 0; i < grid.size; i++) if (grid.state[i] === s) n++;
  return n;
}
