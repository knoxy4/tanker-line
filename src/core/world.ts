/** Fixed-step world: owns the grid, wind, clock and win/lose state. */
import { CellState, ignite, idx, step as stepGrid, type Wind } from './grid';
import { createRng, type Rng } from './rng';
import { createScenario, windAt, windFromDeg, type Scenario } from './scenario';

/** World ticks at 60 Hz; the fire grid steps every FIRE_EVERY ticks (10 Hz). */
export const WORLD_HZ = 60;
export const WORLD_DT = 1 / WORLD_HZ;
export const FIRE_EVERY = 6;
export const FIRE_DT = WORLD_DT * FIRE_EVERY;

/** CONTAINED after this many sim seconds with zero new ignitions. */
export const CONTAIN_QUIET_SECONDS = 20;
/** LOST once this fraction of town cells has caught fire. */
export const TOWN_LOSS_FRAC = 0.25;

export type Phase = 'ACTIVE' | 'CONTAINED' | 'LOST';

export interface WorldStats {
  newIgnitionsThisTick: number;
  totalIgnitions: number;
  burningCells: number;
  burnedCells: number;
  townCellsBurned: number;
  lastIgnitionT: number;
}

export interface World {
  scenario: Scenario;
  wind: Wind;
  /** Sim time in seconds, always tick * WORLD_DT. */
  t: number;
  tick: number;
  fireRng: Rng;
  stats: WorldStats;
  phase: Phase;
}

export function createWorld(seed: number): World {
  const scenario = createScenario(seed);
  const { grid, ignition } = scenario;
  let ignited = 0;
  for (let y = ignition.y - 1; y <= ignition.y + 1; y++) {
    for (let x = ignition.x - 1; x <= ignition.x + 1; x++) {
      if (ignite(grid, idx(grid, x, y))) ignited++;
    }
  }
  const k = windAt(scenario.windSchedule, 0);
  return {
    scenario,
    wind: windFromDeg(k.fromDeg, k.kts),
    t: 0,
    tick: 0,
    fireRng: createRng(seed).fork('fire'),
    stats: {
      newIgnitionsThisTick: ignited,
      totalIgnitions: ignited,
      burningCells: ignited,
      burnedCells: 0,
      townCellsBurned: 0,
      lastIgnitionT: 0,
    },
    phase: 'ACTIVE',
  };
}

/** Advance one fixed world tick (WORLD_DT). The fire grid only steps on every FIRE_EVERY-th tick. */
export function stepWorld(world: World): void {
  if (world.phase !== 'ACTIVE') return;
  world.tick++;
  world.t = world.tick * WORLD_DT;

  const k = windAt(world.scenario.windSchedule, world.t);
  const w = windFromDeg(k.fromDeg, k.kts);
  world.wind.dx = w.dx;
  world.wind.dy = w.dy;
  world.wind.kts = w.kts;

  world.stats.newIgnitionsThisTick = 0;
  if (world.tick % FIRE_EVERY !== 0) return;

  const res = stepGrid(world.scenario.grid, world.wind, world.fireRng, FIRE_DT);
  const s = world.stats;
  s.newIgnitionsThisTick = res.newIgnitions;
  s.totalIgnitions += res.newIgnitions;
  if (res.newIgnitions > 0) s.lastIgnitionT = world.t;
  recount(world);

  if (s.townCellsBurned / world.scenario.townCells >= TOWN_LOSS_FRAC) world.phase = 'LOST';
  else if (world.t - s.lastIgnitionT >= CONTAIN_QUIET_SECONDS) world.phase = 'CONTAINED';
}

function recount(world: World): void {
  const { grid, townMask } = world.scenario;
  let burning = 0;
  let burned = 0;
  let town = 0;
  for (let i = 0; i < grid.size; i++) {
    const st = grid.state[i];
    if (st === CellState.UNBURNED) continue;
    if (st === CellState.BURNING) burning++;
    else burned++;
    if (townMask[i] === 1) town++;
  }
  world.stats.burningCells = burning;
  world.stats.burnedCells = burned;
  world.stats.townCellsBurned = town;
}

/** Run until the phase resolves or maxSeconds of sim time pass. Returns ticks taken. */
export function runUntilResolved(world: World, maxSeconds: number, onTick?: (w: World) => void): number {
  const maxTicks = Math.ceil(maxSeconds * WORLD_HZ);
  let n = 0;
  while (world.phase === 'ACTIVE' && n < maxTicks) {
    stepWorld(world);
    onTick?.(world);
    n++;
  }
  return n;
}
