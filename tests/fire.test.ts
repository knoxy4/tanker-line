import { describe, expect, it } from 'vitest';
import {
  CellState,
  createGrid,
  createRng,
  createWorld,
  Fuel,
  hashGrid,
  idx,
  ignite,
  runUntilResolved,
  step,
  stepWorld,
  type Grid,
  type Wind,
} from '../src/core';

const CALM: Wind = { dx: 1, dy: 0, kts: 0 };

function uniform(fuel: number, w = 120, h = 80): Grid {
  const g = createGrid(w, h);
  g.fuel.fill(fuel);
  return g;
}

/** Extent of ignited cells from (cx, cy): [east, west, north, south]. */
function extents(g: Grid, cx: number, cy: number): [number, number, number, number] {
  let e = 0, w = 0, n = 0, s = 0;
  for (let i = 0; i < g.size; i++) {
    if (g.state[i] === CellState.UNBURNED) continue;
    const x = i % g.width;
    const y = (i / g.width) | 0;
    e = Math.max(e, x - cx);
    w = Math.max(w, cx - x);
    n = Math.max(n, cy - y);
    s = Math.max(s, y - cy);
  }
  return [e, w, n, s];
}

function burnFor(g: Grid, wind: Wind, seconds: number, seed = 7): void {
  const rng = createRng(seed);
  for (let t = 0; t < seconds; t += 0.1) step(g, wind, rng, 0.1);
}

function ignitedCount(g: Grid): number {
  let n = 0;
  for (let i = 0; i < g.size; i++) if (g.state[i] !== CellState.UNBURNED) n++;
  return n;
}

describe('determinism', () => {
  it('same seed gives an identical grid hash after 3000 ticks', () => {
    const a = createWorld(42);
    const b = createWorld(42);
    for (let i = 0; i < 3000; i++) {
      stepWorld(a);
      stepWorld(b);
    }
    expect(hashGrid(a.scenario.grid)).toBe(hashGrid(b.scenario.grid));
  });

  it('different seeds give different hashes', () => {
    const a = createWorld(1);
    const b = createWorld(2);
    for (let i = 0; i < 3000; i++) {
      stepWorld(a);
      stepWorld(b);
    }
    expect(hashGrid(a.scenario.grid)).not.toBe(hashGrid(b.scenario.grid));
  });

  it('rng forks are stable and independent', () => {
    const r1 = createRng(9).fork('fire');
    const r2 = createRng(9).fork('fire');
    const r3 = createRng(9).fork('wind');
    const s1 = [r1.next(), r1.next(), r1.next()];
    expect([r2.next(), r2.next(), r2.next()]).toEqual(s1);
    expect([r3.next(), r3.next(), r3.next()]).not.toEqual(s1);
    for (let i = 0; i < 1000; i++) {
      const v = r1.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('fire shape', () => {
  it('a 3-cell-wide nonburnable line stops fire in grass', () => {
    const g = uniform(Fuel.GRASS);
    for (let y = 0; y < g.height; y++) for (let x = 60; x < 63; x++) g.fuel[idx(g, x, y)] = Fuel.ROAD;
    ignite(g, idx(g, 30, 40));
    burnFor(g, { dx: 1, dy: 0, kts: 14 }, 180);
    for (let y = 0; y < g.height; y++) {
      for (let x = 63; x < g.width; x++) expect(g.state[idx(g, x, y)]).toBe(CellState.UNBURNED);
    }
    expect(g.state[idx(g, 59, 40)]).not.toBe(CellState.UNBURNED);
  });

  it('spreads measurably faster downwind than upwind', () => {
    const g = uniform(Fuel.GRASS, 200, 100);
    const cx = 100, cy = 50;
    ignite(g, idx(g, cx, cy));
    burnFor(g, { dx: 1, dy: 0, kts: 10 }, 40);
    const [east, west] = extents(g, cx, cy);
    expect(east).toBeGreaterThan(3 * Math.max(1, west));
  });

  it('runs faster uphill than downhill', () => {
    const g = uniform(Fuel.BRUSH, 200, 100);
    // Elevation rises toward the east.
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) g.elevation[idx(g, x, y)] = x * 0.5;
    const cx = 100, cy = 50;
    ignite(g, idx(g, cx, cy));
    burnFor(g, CALM, 60);
    const [east, west] = extents(g, cx, cy);
    expect(east).toBeGreaterThan(1.5 * Math.max(1, west));
  });

  it('full retardant blocks grass; the same coverage in timber lets some ignitions through', () => {
    const run = (fuel: number) => {
      const g = uniform(fuel, 60, 60);
      g.retardant.fill(1);
      const c = idx(g, 30, 30);
      g.retardant[c] = 0;
      ignite(g, c);
      // Keep the source burning so the neighbors get every chance.
      const rng = createRng(3);
      for (let t = 0; t < 120; t += 0.1) {
        g.burnTimer[c] = 999;
        step(g, CALM, rng, 0.1);
      }
      return ignitedCount(g) - 1;
    };
    expect(run(Fuel.GRASS)).toBe(0);
    expect(run(Fuel.TIMBER)).toBeGreaterThan(0);
  });

  it('grass burns out faster than timber', () => {
    const life = (fuel: number) => {
      const g = uniform(fuel, 5, 5);
      g.fuel.fill(Fuel.ROCK);
      g.fuel[idx(g, 2, 2)] = fuel;
      ignite(g, idx(g, 2, 2));
      const rng = createRng(1);
      let t = 0;
      while (g.state[idx(g, 2, 2)] === CellState.BURNING && t < 600) {
        step(g, CALM, rng, 0.1);
        t += 0.1;
      }
      return t;
    };
    expect(life(Fuel.GRASS)).toBeLessThan(life(Fuel.TIMBER) / 2);
  });
});

describe('world', () => {
  it('an unsuppressed run on seed 1 ends LOST', () => {
    const w = createWorld(1);
    runUntilResolved(w, 15 * 60);
    expect(w.phase).toBe('LOST');
  });

  it('the fire head bends after the wind shift', () => {
    const w = createWorld(1);
    const centroid = (newOnly: Uint8Array | null) => {
      const g = w.scenario.grid;
      let sx = 0, sy = 0, n = 0;
      for (let i = 0; i < g.size; i++) {
        if (g.state[i] !== CellState.BURNING) continue;
        if (newOnly && newOnly[i] !== CellState.UNBURNED) continue;
        sx += i % g.width;
        sy += (i / g.width) | 0;
        n++;
      }
      return { x: sx / n, y: sy / n };
    };
    runUntilResolved(w, 90);
    const a = centroid(null);
    runUntilResolved(w, 30);
    const b = centroid(null);
    const pre = { x: b.x - a.x, y: b.y - a.y };
    runUntilResolved(w, 40);
    const c = centroid(null);
    const post = { x: c.x - b.x, y: c.y - b.y };
    // Before the shift the fire runs mostly east; after it, it runs more to the north (-y).
    expect(Math.atan2(-post.y, post.x)).toBeGreaterThan(Math.atan2(-pre.y, pre.x));
  });
});
