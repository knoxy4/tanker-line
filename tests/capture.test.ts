import { describe, expect, it } from 'vitest';
import { createGame, MAP_W, press, update, type Game, type Input } from '../src/capture/game';
import { CellState } from '../src/core/grid';

const run = (g: Game, input: Input, steps: number) => {
  for (let k = 0; k < steps; k++) update(g, input, 1 / 60);
};

function quiet(g: Game) {
  // Put the fire out so geometry is the only thing under test.
  for (let i = 0; i < g.grid.size; i++) if (g.grid.state[i] === CellState.BURNING) g.grid.state[i] = CellState.UNBURNED;
}

describe('capture', () => {
  it('starts with only the rim claimed', () => {
    const g = createGame(3);
    expect(g.claimedFrac).toBeGreaterThan(0.05);
    expect(g.claimedFrac).toBeLessThan(0.1);
  });

  it('a closed line claims the fire-free pocket', () => {
    const g = createGame(3);
    press(g);
    quiet(g);
    g.x = 10;
    g.y = 0;
    // up is 0, right 1, down 2, left 3: cut a 6x6 box hanging off the top rim.
    run(g, { dir: 2, drop: true }, 60 * 0.6);
    expect(g.path.length).toBeGreaterThan(0);
    const before = g.claimedFrac;
    run(g, { dir: 1, drop: true }, 60 * 0.6);
    run(g, { dir: 0, drop: true }, 60 * 1.2);
    expect(g.path.length).toBe(0);
    expect(g.claimedFrac).toBeGreaterThan(before);
    expect(g.score).toBeGreaterThan(0);
  });

  it('fire touching an open line burns it over', () => {
    const g = createGame(3);
    press(g);
    quiet(g);
    g.x = 20;
    g.y = 0;
    run(g, { dir: 2, drop: true }, 60 * 0.5);
    const tip = g.path[g.path.length - 1]!;
    const lives = g.lives;
    g.grid.state[tip + 1] = CellState.BURNING;
    g.grid.burnTimer[tip + 1] = 30;
    g.grid.fuel[tip + 1] = 1;
    run(g, { dir: -1, drop: false }, 1);
    expect(g.lives).toBe(lives - 1);
    expect(g.path.length).toBe(0);
    expect(g.claim[tip]).toBe(0);
    expect(tip % MAP_W).toBe(20);
  });
});
