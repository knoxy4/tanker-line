/** End-of-run scoring. */
import type { World } from './world';

export interface RunScore {
  seed: number;
  phase: World['phase'];
  townCellsSaved: number;
  areaBurned: number;
  gallonsUsed: number;
  timeSec: number;
}

export function scoreRun(world: World, gallonsUsed = 0): RunScore {
  const { scenario, stats } = world;
  return {
    seed: scenario.seed,
    phase: world.phase,
    townCellsSaved: scenario.townCells - stats.townCellsBurned,
    areaBurned: stats.burnedCells + stats.burningCells,
    gallonsUsed,
    timeSec: Math.round(world.t * 10) / 10,
  };
}
