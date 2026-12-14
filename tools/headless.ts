/**
 * Headless runner: simulates a seed with NO suppression until it resolves, prints the outcome as JSON,
 * and writes a PNG + ASCII snapshot every 30 s of sim time to ./out/.
 *
 *   npm run headless -- --seed 1
 *   npm run headless -- --seeds 1..20      (outcome distribution, no snapshots)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CellState, Fuel, createWorld, runUntilResolved, scoreRun, WORLD_HZ, type World } from '../src/core';
import { encodePng } from './png';

const MAX_SECONDS = 15 * 60;
const SNAPSHOT_EVERY_S = 30;

const FUEL_RGB: Record<number, [number, number, number]> = {
  [Fuel.ROCK]: [90, 88, 84],
  [Fuel.GRASS]: [150, 160, 70],
  [Fuel.BRUSH]: [95, 120, 55],
  [Fuel.TIMBER]: [40, 80, 45],
  [Fuel.ROAD]: [60, 60, 64],
  [Fuel.WATER]: [40, 80, 140],
};

function rasterize(world: World): Uint8Array {
  const { grid, townMask, base } = world.scenario;
  const out = new Uint8Array(grid.size * 4);
  for (let i = 0; i < grid.size; i++) {
    let [r, g, b] = FUEL_RGB[grid.fuel[i]!] ?? [255, 0, 255];
    if (townMask[i] && grid.fuel[i] !== Fuel.ROAD) [r, g, b] = [170, 150, 120];
    const st = grid.state[i];
    if (st === CellState.BURNING) [r, g, b] = [255, 120 + Math.min(120, grid.burnTimer[i]! * 10), 20];
    else if (st === CellState.BURNED) [r, g, b] = [28, 24, 22];
    const x = i % grid.width;
    const y = (i / grid.width) | 0;
    if ((x - base.x) ** 2 + (y - base.y) ** 2 <= base.r * base.r) [r, g, b] = [200, 200, 220];
    out.set([r, g, b, 255], i * 4);
  }
  return out;
}

function ascii(world: World, step = 4): string {
  const { grid, townMask } = world.scenario;
  const rows: string[] = [];
  for (let y = 0; y < grid.height; y += step) {
    let row = '';
    for (let x = 0; x < grid.width; x += step) {
      let burning = 0;
      let burned = 0;
      let town = false;
      for (let yy = y; yy < Math.min(y + step, grid.height); yy++) {
        for (let xx = x; xx < Math.min(x + step, grid.width); xx++) {
          const i = yy * grid.width + xx;
          if (grid.state[i] === CellState.BURNING) burning++;
          else if (grid.state[i] === CellState.BURNED) burned++;
          if (townMask[i]) town = true;
        }
      }
      row += burning ? '*' : burned ? '#' : town ? 'T' : '.';
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function runOne(seed: number, snapshots: boolean) {
  const world = createWorld(seed);
  const outDir = join('out', `seed-${seed}`);
  if (snapshots) mkdirSync(outDir, { recursive: true });
  const every = SNAPSHOT_EVERY_S * WORLD_HZ;
  const snap = (w: World) => {
    const name = `t${String(Math.round(w.t)).padStart(4, '0')}`;
    writeFileSync(join(outDir, `${name}.png`), encodePng(rasterize(w), w.scenario.grid.width, w.scenario.grid.height));
    writeFileSync(join(outDir, `${name}.txt`), ascii(w) + '\n');
  };
  if (snapshots) snap(world);
  runUntilResolved(world, MAX_SECONDS, (w) => {
    if (snapshots && w.tick % every === 0) snap(w);
  });
  if (snapshots) snap(world);
  return { ...scoreRun(world), stats: { ...world.stats } };
}

function parseArgs(argv: string[]) {
  const get = (k: string) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const range = get('--seeds');
  if (range) {
    const [a, b] = range.split('..').map(Number);
    return { seeds: Array.from({ length: b! - a! + 1 }, (_, k) => a! + k), snapshots: false };
  }
  return { seeds: [Number(get('--seed') ?? 1)], snapshots: true };
}

const { seeds, snapshots } = parseArgs(process.argv.slice(2));
const results = seeds.map((s) => runOne(s, snapshots));
if (results.length === 1) {
  console.log(JSON.stringify(results[0], null, 2));
} else {
  const lost = results.filter((r) => r.phase === 'LOST').length;
  const contained = results.filter((r) => r.phase === 'CONTAINED').length;
  console.log(
    JSON.stringify(
      {
        runs: results.length,
        lost,
        contained,
        unresolved: results.length - lost - contained,
        meanAreaBurned: Math.round(results.reduce((a, r) => a + r.areaBurned, 0) / results.length),
        meanTimeSec: Math.round(results.reduce((a, r) => a + r.timeSec, 0) / results.length),
        results: results.map((r) => ({ seed: r.seed, phase: r.phase, t: r.timeSec, area: r.areaBurned })),
      },
      null,
      2,
    ),
  );
}
