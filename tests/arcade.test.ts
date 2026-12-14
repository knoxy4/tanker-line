import { describe, expect, it } from 'vitest';
import { createGame, press, update, type Input } from '../src/arcade/game';
import { createLevel, VIEW_H } from '../src/arcade/level';
import { CellState, Fuel, hashGrid } from '../src/core/grid';

const idle: Input = { dx: 0, dy: 0, target: null, drop: false };

describe('arcade', () => {
  it('builds the same level for the same seed, with water and houses', () => {
    const a = createLevel(9, 1);
    const b = createLevel(9, 1);
    expect(hashGrid(a.grid)).toBe(hashGrid(b.grid));
    expect(Buffer.from(a.grid.fuel).equals(Buffer.from(b.grid.fuel))).toBe(true);
    expect(a.grid.fuel.includes(Fuel.WATER)).toBe(true);
    expect(a.houses.length).toBeGreaterThan(0);
  });

  it('scrolls, spawns fire ahead, and drops knock fire down', () => {
    const g = createGame(4);
    press(g);
    const y0 = g.camY;
    for (let k = 0; k < 600; k++) update(g, idle, 1 / 60);
    expect(g.camY).toBeLessThan(y0);
    const grid = g.level.grid;
    let burning = 0;
    for (let i = 0; i < grid.size; i++) if (grid.state[i] === CellState.BURNING) burning++;
    expect(burning).toBeGreaterThan(0);

    // Set a fire right under the tanker and drop on it.
    const wy = Math.floor(g.camY + g.py + 1);
    const wx = Math.floor(g.px);
    for (let y = wy - 1; y <= wy + 2; y++) for (let x = wx - 1; x <= wx + 1; x++) {
      grid.fuel[y * grid.width + x] = Fuel.GRASS;
      grid.state[y * grid.width + x] = CellState.BURNING;
      grid.burnTimer[y * grid.width + x] = 10;
    }
    const before = g.stats.knocked;
    update(g, { ...idle, drop: true }, 1 / 60);
    update(g, { ...idle, drop: true }, 1 / 60);
    expect(g.stats.knocked).toBeGreaterThan(before);
    expect(g.tank).toBeLessThan(100);
  });

  it('scoops water to refill the tank', () => {
    const g = createGame(4);
    press(g);
    g.tank = 10;
    const grid = g.level.grid;
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) grid.fuel[Math.floor(g.camY + g.py + y) * grid.width + Math.floor(g.px + x)] = Fuel.WATER;
    update(g, idle, 0.1);
    expect(g.scooping).toBe(true);
    expect(g.tank).toBeGreaterThan(10);
    expect(g.camY).toBeLessThanOrEqual(createLevel(4, 1).grid.height - VIEW_H);
  });
});
