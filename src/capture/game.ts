/**
 * Capture mode: territory capture against a live wildfire. Pure (no DOM).
 *
 * The map starts claimed only around its rim. The tanker flies freely over claimed ground; holding
 * drop and flying out onto open ground lays a retardant line behind it. Close the line back onto
 * claimed ground and every open pocket with no fire in it becomes yours. Fire touching an open line
 * burns it over (a life). Claimed ground never burns. Win by claiming TARGET of the map before the
 * fire burns LOSE_AT of it.
 */
import { CellState, createGrid, Fuel, ignite, isBurnable, step, type Grid } from '../core/grid';
import { createRng, type Rng } from '../core/rng';
import { noise } from '../arcade/level';

export const MAP_W = 64;
export const MAP_H = 56;
export const TARGET = 0.75;
export const LOSE_AT = 0.35;
const FIRE_DT = 0.1;
const FIRE_SPEED = 1.6;
const MOVE_EVERY = 1 / 16; // seconds per cell on claimed ground
const DRAW_EVERY = 1 / 11; // slower while laying a line
const LIVES = 3;

export interface Input {
  dir: 0 | 1 | 2 | 3 | -1; // up, right, down, left, none
  drop: boolean;
}

export type Phase = 'TITLE' | 'PLAY' | 'CLEAR' | 'OVER';

export interface House {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Game {
  phase: Phase;
  phaseT: number;
  level: number;
  seed: number;
  rng: Rng;
  t: number;
  grid: Grid;
  townMask: Uint8Array;
  houses: House[];
  /** 1 = claimed (safe), 2 = open line being drawn. */
  claim: Uint8Array;
  /** Bumped whenever `claim` changes, so renderers can cache. */
  claimVersion: number;
  x: number;
  y: number;
  moveAcc: number;
  path: number[];
  lives: number;
  score: number;
  hiScore: number;
  claimedFrac: number;
  burnedFrac: number;
  wind: { dx: number; dy: number; kts: number };
  windShiftIn: number;
  fireAcc: number;
  emberAcc: number;
  flash: number;
  lastClaim: { frac: number; t: number } | null;
}

function buildMap(seed: number, level: number) {
  const rng = createRng(seed);
  const grid = createGrid(MAP_W, MAP_H);
  const townMask = new Uint8Array(grid.size);
  const houses: House[] = [];
  const coarse = noise(rng.fork('c'), MAP_W, MAP_H, 14);
  const fine = noise(rng.fork('f'), MAP_W, MAP_H, 5);
  const rock = noise(rng.fork('r'), MAP_W, MAP_H, 8);
  for (let i = 0; i < grid.size; i++) {
    const n = 0.7 * coarse[i]! + 0.3 * fine[i]!;
    grid.fuel[i] = n < 0.4 ? Fuel.GRASS : n < 0.62 ? Fuel.BRUSH : Fuel.TIMBER;
    if (rock[i]! > 0.84) grid.fuel[i] = Fuel.ROCK;
  }
  const f = rng.fork('feat');
  // A lake.
  const lx = f.int(10, MAP_W - 10);
  const ly = f.int(10, MAP_H - 10);
  const rx = f.int(4, 7);
  const ry = f.int(3, 5);
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) grid.fuel[(ly + y) * MAP_W + lx + x] = Fuel.WATER;
  // A small town: houses are worth points if you claim them before they burn.
  const cols = 3;
  const rows = 2;
  const tw = cols * 6 + 1;
  const th = rows * 5 + 1;
  const tx = f.int(4, MAP_W - tw - 4);
  const ty = f.int(4, MAP_H - th - 4);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const i = (ty + y) * MAP_W + tx + x;
      townMask[i] = 1;
      grid.fuel[i] = x % 6 === 0 || y % 5 === 0 ? Fuel.ROAD : Fuel.BRUSH;
    }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) houses.push({ x: tx + 1 + c * 6, y: ty + 1 + r * 5, w: 5, h: 4 });

  // Ignitions: away from the rim and the town.
  const n = 1 + Math.min(3, level);
  for (let k = 0, tries = 0; k < n && tries < 500; tries++) {
    const x = f.int(12, MAP_W - 13);
    const y = f.int(12, MAP_H - 13);
    const i = y * MAP_W + x;
    if (townMask[i] || !isBurnable(grid.fuel[i]!)) continue;
    if (Math.abs(x - (tx + tw / 2)) < tw / 2 + 6 && Math.abs(y - (ty + th / 2)) < th / 2 + 6) continue;
    ignite(grid, i);
    k++;
  }
  return { grid, townMask, houses };
}

function windFor(rng: Rng, level: number) {
  const a = rng.next() * Math.PI * 2;
  return { dx: Math.cos(a), dy: Math.sin(a), kts: 4 + 2 * Math.min(level, 4) };
}

function freshLevel(g: Game, level: number): void {
  const seed = g.seed + level * 7919;
  const { grid, townMask, houses } = buildMap(seed, level);
  g.level = level;
  g.grid = grid;
  g.townMask = townMask;
  g.houses = houses;
  g.claim = new Uint8Array(grid.size);
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) g.claim[y * MAP_W + x] = 1;
  g.claimVersion++;
  g.x = Math.floor(MAP_W / 2);
  g.y = MAP_H - 1;
  g.path = [];
  g.moveAcc = 0;
  g.rng = createRng(seed ^ 0xf1e);
  g.wind = windFor(g.rng, level);
  g.windShiftIn = 25;
  g.fireAcc = 0;
  g.emberAcc = 0;
  g.t = 0;
  g.lastClaim = null;
  measure(g);
}

export function createGame(seed: number, hiScore = 0): Game {
  const g = {
    phase: 'TITLE',
    phaseT: 0,
    seed,
    lives: LIVES,
    score: 0,
    hiScore,
    claimVersion: 0,
    flash: 0,
  } as Game;
  freshLevel(g, 1);
  return g;
}

export function press(g: Game): void {
  if (g.phase === 'TITLE') {
    g.phase = 'PLAY';
    g.phaseT = 0;
  } else if (g.phase === 'CLEAR' && g.phaseT > 1) {
    freshLevel(g, g.level + 1);
    g.phase = 'PLAY';
    g.phaseT = 0;
  } else if (g.phase === 'OVER' && g.phaseT > 1.2) {
    const hi = Math.max(g.hiScore, g.score);
    Object.assign(g, createGame(g.seed + 104729, hi), { phase: 'PLAY' });
  }
}

function measure(g: Game): void {
  const { grid, claim } = g;
  let claimed = 0;
  let burned = 0;
  for (let i = 0; i < grid.size; i++) {
    if (claim[i] === 1) claimed++;
    if (grid.state[i] !== CellState.UNBURNED) burned++;
  }
  g.claimedFrac = claimed / grid.size;
  g.burnedFrac = burned / grid.size;
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

function burnover(g: Game): void {
  for (const i of g.path) {
    g.claim[i] = 0;
    g.grid.retardant[i] = 0;
  }
  const start = g.path[0];
  g.path = [];
  g.claimVersion++;
  g.lives--;
  g.flash = 0.6;
  if (start !== undefined) {
    // Back to the claimed cell the line left from.
    const sx = start % MAP_W;
    const sy = Math.floor(start / MAP_W);
    for (let k = 0; k < 4; k++) {
      const nx = sx + DX[k]!;
      const ny = sy + DY[k]!;
      if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H && g.claim[ny * MAP_W + nx] === 1) {
        g.x = nx;
        g.y = ny;
        break;
      }
    }
  }
  if (g.lives <= 0) {
    g.phase = 'OVER';
    g.phaseT = 0;
    g.hiScore = Math.max(g.hiScore, g.score);
  }
}

/** Close the line: claim it, then claim every open pocket with no fire in it. */
function closeLine(g: Game): void {
  const { grid, claim } = g;
  for (const i of g.path) claim[i] = 1;
  g.path = [];
  const seen = new Uint8Array(grid.size);
  const stack: number[] = [];
  const region: number[] = [];
  for (let s = 0; s < grid.size; s++) {
    if (claim[s] !== 0 || seen[s]) continue;
    region.length = 0;
    let fire = false;
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      region.push(i);
      if (grid.state[i] === CellState.BURNING) fire = true;
      const x = i % MAP_W;
      const y = (i / MAP_W) | 0;
      const visit = (j: number) => {
        if (!seen[j] && claim[j] === 0) {
          seen[j] = 1;
          stack.push(j);
        }
      };
      if (x > 0) visit(i - 1);
      if (x < MAP_W - 1) visit(i + 1);
      if (y > 0) visit(i - MAP_W);
      if (y < MAP_H - 1) visit(i + MAP_W);
    }
    if (!fire) {
      for (const i of region) claim[i] = 1;
    }
  }
  g.claimVersion++;
  const before = g.claimedFrac;
  measure(g);
  // Bigger single cuts score more than nibbling: points grow with the square of the pocket.
  const pct = (g.claimedFrac - before) * 100;
  g.score += Math.round(10 * pct + 2 * pct * pct);
  g.lastClaim = { frac: g.claimedFrac - before, t: 0 };
  if (g.claimedFrac >= TARGET) {
    let saved = 0;
    for (const h of g.houses) {
      let ok = true;
      for (let y = h.y; y < h.y + h.h && ok; y++)
        for (let x = h.x; x < h.x + h.w; x++) if (grid.state[y * MAP_W + x] !== CellState.UNBURNED) ok = false;
      if (ok) saved++;
    }
    g.score += saved * 250 + Math.round((1 - g.burnedFrac) * 1000);
    g.phase = 'CLEAR';
    g.phaseT = 0;
    g.hiScore = Math.max(g.hiScore, g.score);
  }
}

export function update(g: Game, input: Input, dt: number): void {
  g.phaseT += dt;
  g.flash = Math.max(0, g.flash - dt);
  if (g.lastClaim) g.lastClaim.t += dt;
  if (g.phase !== 'PLAY') return;
  const { grid, claim } = g;
  g.t += dt;

  // Movement: one cell at a time, four directions, like drawing on graph paper.
  const drawing = g.path.length > 0;
  g.moveAcc += dt;
  const every = drawing ? DRAW_EVERY : MOVE_EVERY;
  if (input.dir >= 0 && g.moveAcc >= every) {
    g.moveAcc = 0;
    const nx = g.x + DX[input.dir]!;
    const ny = g.y + DY[input.dir]!;
    if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H) {
      const j = ny * MAP_W + nx;
      if (claim[j] === 1) {
        g.x = nx;
        g.y = ny;
        if (drawing) closeLine(g);
      } else if (claim[j] === 0 && (drawing || input.drop) && grid.state[j] !== CellState.BURNING) {
        g.x = nx;
        g.y = ny;
        claim[j] = 2;
        grid.retardant[j] = 1;
        g.path.push(j);
        g.claimVersion++;
      }
    }
  } else if (input.dir < 0) g.moveAcc = Math.min(g.moveAcc, every);

  // Fire. Claimed ground can't burn: anything that lights there goes straight out.
  g.fireAcc += dt;
  while (g.fireAcc >= FIRE_DT) {
    g.fireAcc -= FIRE_DT;
    step(grid, g.wind, g.rng, FIRE_DT * FIRE_SPEED);
    for (let i = 0; i < grid.size; i++) if (claim[i] === 1 && grid.state[i] === CellState.BURNING) grid.state[i] = CellState.UNBURNED;
  }
  // Embers jump downwind: spot fires on open ground (they can jump an unfinished line).
  g.emberAcc += dt * (0.25 + 0.12 * g.level);
  if (g.emberAcc >= 1) {
    g.emberAcc = 0;
    const burning: number[] = [];
    for (let i = 0; i < grid.size; i++) if (grid.state[i] === CellState.BURNING) burning.push(i);
    if (burning.length) {
      const s = burning[g.rng.int(0, burning.length - 1)]!;
      const d = 3 + g.rng.next() * 6;
      const x = Math.round((s % MAP_W) + g.wind.dx * d + (g.rng.next() - 0.5) * 3);
      const y = Math.round(Math.floor(s / MAP_W) + g.wind.dy * d + (g.rng.next() - 0.5) * 3);
      if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && claim[y * MAP_W + x] === 0) ignite(grid, y * MAP_W + x);
    }
  }
  // The wind swings every so often.
  if ((g.windShiftIn -= dt) <= 0) {
    g.windShiftIn = 20 + g.rng.next() * 10;
    const a = Math.atan2(g.wind.dy, g.wind.dx) + (g.rng.next() < 0.5 ? 1 : -1) * (Math.PI / 2);
    g.wind = { dx: Math.cos(a), dy: Math.sin(a), kts: g.wind.kts };
  }

  // Burnover: fire next to the open line (or under the tanker) takes it.
  if (g.path.length) {
    let hit = false;
    for (const i of g.path) {
      const x = i % MAP_W;
      const y = (i / MAP_W) | 0;
      for (let k = 0; k < 4 && !hit; k++) {
        const nx = x + DX[k]!;
        const ny = y + DY[k]!;
        if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H && grid.state[ny * MAP_W + nx] === CellState.BURNING) hit = true;
      }
      if (hit) break;
    }
    if (hit) burnover(g);
  }

  measure(g);
  if (g.phase === 'PLAY' && g.burnedFrac >= LOSE_AT) {
    g.phase = 'OVER';
    g.phaseT = 0;
    g.hiScore = Math.max(g.hiScore, g.score);
  }
}
