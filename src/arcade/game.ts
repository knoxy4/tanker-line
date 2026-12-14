/**
 * Arcade rules: a vertical scroller where the fire is the enemy. Pure (no DOM): input in, state out.
 * Units are grid cells; y grows down the screen, the camera climbs toward row 0.
 */
import { CellState, Fuel, ignite, isBurnable, step, type Grid } from '../core/grid';
import { stampSegment } from '../core/drop';
import { createRng, type Rng } from '../core/rng';
import { createLevel, VIEW_H, VIEW_W, type Level } from './level';

export const SCROLL = 5; // cells per second
const PLAYER_SPEED = 28;
const FIRE_DT = 0.1;
const FIRE_SPEED = 2; // fire runs at 2x sim speed: arcade pace
const TANK_MAX = 100;
const DROP_USE = 34; // tank per second
const SCOOP = 70; // tank per second over water
const DROP_WIDTH = 5;
const HULL_MAX = 3;
const INVULN = 1.6;

export interface Input {
  /** -1..1 per axis from keys, or null. */
  dx: number;
  dy: number;
  /** Pointer target in view cells, or null when not steering by pointer. */
  target: { x: number; y: number } | null;
  drop: boolean;
}

export interface Whirl {
  x: number;
  y: number;
  vx: number;
  hp: number;
  fireIn: number;
  igniteIn: number;
  spin: number;
}

export interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Puff {
  x: number;
  y: number;
  t: number;
  kind: 'steam' | 'smoke';
}

export interface Popup {
  x: number;
  y: number;
  t: number;
  text: string;
}

export type Phase = 'TITLE' | 'PLAY' | 'CLEAR' | 'OVER';

export interface Game {
  phase: Phase;
  phaseT: number;
  level: Level;
  rng: Rng;
  t: number;
  camY: number;
  /** Player position in view cells (0..VIEW_W, 0..VIEW_H). */
  px: number;
  py: number;
  lastDrop: { x: number; y: number } | null;
  dropping: boolean;
  scooping: boolean;
  tank: number;
  hull: number;
  heat: number;
  invuln: number;
  score: number;
  hiScore: number;
  whirls: Whirl[];
  embers: Ember[];
  puffs: Puff[];
  popups: Popup[];
  fireAcc: number;
  spawnAcc: number;
  whirlAcc: number;
  stats: { knocked: number; whirls: number; saved: number; lost: number };
}

export function createGame(seed: number, hiScore = 0): Game {
  const level = createLevel(seed, 1);
  return {
    phase: 'TITLE',
    phaseT: 0,
    level,
    rng: createRng(seed ^ 0x5eed),
    t: 0,
    camY: level.grid.height - VIEW_H,
    px: VIEW_W / 2,
    py: VIEW_H - 14,
    lastDrop: null,
    dropping: false,
    scooping: false,
    tank: TANK_MAX,
    hull: HULL_MAX,
    heat: 0,
    invuln: 0,
    score: 0,
    hiScore,
    whirls: [],
    embers: [],
    puffs: [],
    popups: [],
    fireAcc: 0,
    spawnAcc: 0,
    whirlAcc: 0,
    stats: { knocked: 0, whirls: 0, saved: 0, lost: 0 },
  };
}

function startLevel(g: Game, number: number): void {
  g.level = createLevel(g.level.seed + 7919, number);
  g.camY = g.level.grid.height - VIEW_H;
  g.px = VIEW_W / 2;
  g.py = VIEW_H - 14;
  g.lastDrop = null;
  g.tank = TANK_MAX;
  g.whirls = [];
  g.embers = [];
  g.puffs = [];
  g.popups = [];
  g.stats = { knocked: 0, whirls: 0, saved: 0, lost: 0 };
}

/** Title / clear / game-over screens: any press continues. */
export function press(g: Game): void {
  if (g.phase === 'TITLE') {
    g.phase = 'PLAY';
    g.phaseT = 0;
  } else if (g.phase === 'CLEAR' && g.phaseT > 1) {
    startLevel(g, g.level.number + 1);
    g.phase = 'PLAY';
    g.phaseT = 0;
  } else if (g.phase === 'OVER' && g.phaseT > 1.2) {
    const fresh = createGame(g.level.seed + 104729, Math.max(g.hiScore, g.score));
    Object.assign(g, fresh, { phase: 'PLAY' });
  }
}

const difficulty = (g: Game) => 1 + 0.3 * (g.level.number - 1);
const progress = (g: Game) => 1 - g.camY / (g.level.grid.height - VIEW_H);

function addScore(g: Game, n: number, x?: number, y?: number, text?: string): void {
  g.score = Math.max(0, g.score + n);
  if (x !== undefined && y !== undefined) g.popups.push({ x, y, t: 0, text: text ?? String(n) });
}

function cellAt(grid: Grid, x: number, y: number): number {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= grid.width || cy >= grid.height) return -1;
  return cy * grid.width + cx;
}

/** What last cost hull (for tools/arcade-bot.ts). */
export let lastHurt = '';
function hurt(g: Game, why = ""): void {
  if (g.invuln > 0) return;
  g.hull--;
  lastHurt = why;
  g.invuln = INVULN;
  g.puffs.push({ x: g.px, y: g.camY + g.py, t: 0, kind: 'smoke' });
  if (g.hull <= 0) {
    g.phase = 'OVER';
    g.phaseT = 0;
    g.hiScore = Math.max(g.hiScore, g.score);
  }
}

/** Retardant capsule under the aircraft: wets the ground and knocks down fire it lands on. */
function drop(g: Game, x0: number, y0: number, x1: number, y1: number): void {
  const grid = g.level.grid;
  stampSegment(grid, x0, y0, x1, y1, DROP_WIDTH, 0.7);
  const r = DROP_WIDTH / 2;
  let knocked = 0;
  for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.ceil(Math.max(y0, y1) + r); y++)
    for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.ceil(Math.max(x0, x1) + r); x++) {
      const i = cellAt(grid, x, y);
      if (i < 0 || grid.state[i] !== CellState.BURNING || grid.retardant[i]! < 0.3) continue;
      grid.state[i] = CellState.BURNED;
      grid.burnTimer[i] = 0;
      knocked++;
    }
  if (knocked) {
    g.stats.knocked += knocked;
    addScore(g, knocked * 5);
    if (knocked > 4 && g.rng.next() < 0.5) g.puffs.push({ x: x1, y: y1 + 2, t: 0, kind: 'steam' });
  }
}

/** Light a small cluster of spot fires (the enemy wave) around (x, y). */
function spotFire(g: Game, x: number, y: number, n: number): void {
  const grid = g.level.grid;
  for (let k = 0; k < n; k++) {
    const i = cellAt(grid, x + g.rng.int(-1, 1), y + g.rng.int(-1, 1));
    if (i >= 0 && isBurnable(grid.fuel[i]!) && grid.retardant[i]! < 0.2) ignite(grid, i);
  }
}

export function update(g: Game, input: Input, dt: number): void {
  g.phaseT += dt;
  for (const p of g.puffs) p.t += dt;
  g.puffs = g.puffs.filter((p) => p.t < 0.8);
  for (const p of g.popups) p.t += dt;
  g.popups = g.popups.filter((p) => p.t < 0.9);
  if (g.phase !== 'PLAY') return;

  const grid = g.level.grid;
  g.t += dt;
  g.camY = Math.max(0, g.camY - SCROLL * dt);
  g.invuln = Math.max(0, g.invuln - dt);

  // Steering: keys move at full speed; a pointer pulls the plane toward it.
  let mx = input.dx;
  let my = input.dy;
  if (input.target) {
    const ex = input.target.x - g.px;
    const ey = input.target.y - g.py;
    const d = Math.hypot(ex, ey);
    if (d > 0.3) {
      mx = (ex / d) * Math.min(1, d / 4);
      my = (ey / d) * Math.min(1, d / 4);
    } else mx = my = 0;
  }
  g.px = Math.max(4, Math.min(VIEW_W - 4, g.px + mx * PLAYER_SPEED * dt));
  g.py = Math.max(8, Math.min(VIEW_H - 5, g.py + my * PLAYER_SPEED * dt));
  const wx = g.px;
  const wy = g.camY + g.py;

  // Drop or scoop. The curtain lands just behind the aircraft.
  const here = cellAt(grid, wx, wy);
  g.scooping = !input.drop && here >= 0 && grid.fuel[here] === Fuel.WATER && g.tank < TANK_MAX;
  if (g.scooping) g.tank = Math.min(TANK_MAX, g.tank + SCOOP * dt);
  g.dropping = input.drop && g.tank > 0;
  if (g.dropping) {
    const tx = wx;
    const ty = wy + 1.5;
    const from = g.lastDrop ?? { x: tx, y: ty + 0.5 };
    drop(g, from.x, from.y, tx, ty);
    g.lastDrop = { x: tx, y: ty };
    g.tank = Math.max(0, g.tank - DROP_USE * dt);
  } else g.lastDrop = null;

  // The fire: spot fires appear in the band just ahead, then the sim spreads them downwind (down-screen).
  const diff = difficulty(g);
  g.spawnAcc += dt * (0.25 + 0.6 * progress(g)) * diff;
  while (g.spawnAcc >= 1) {
    g.spawnAcc -= 1;
    spotFire(g, g.rng.int(3, VIEW_W - 4), g.camY - g.rng.int(2, 14), 4);
  }
  g.fireAcc += dt;
  while (g.fireAcc >= FIRE_DT) {
    g.fireAcc -= FIRE_DT;
    step(grid, { dx: 0.15, dy: 1, kts: 6 + 4 * progress(g) }, g.rng, FIRE_DT * FIRE_SPEED);
  }

  // Fire whirls rise out of big burns ahead and hunt the tanker.
  g.whirlAcc += dt * (0.1 + 0.2 * progress(g)) * diff;
  if (g.whirlAcc >= 1 && g.whirls.length < 1 + g.level.number) {
    g.whirlAcc = 0;
    const x = g.rng.int(6, VIEW_W - 7);
    g.whirls.push({ x, y: g.camY - 2, vx: 0, hp: 1, fireIn: 1.2, igniteIn: 0.3, spin: 0 });
  }
  for (const w of g.whirls) {
    w.spin += dt;
    w.y += (SCROLL * 0.35 + 2) * dt; // drift down the screen slower than the ground
    w.vx += Math.sign(wx - w.x) * 3 * dt + (g.rng.next() - 0.5) * 8 * dt;
    w.vx = Math.max(-4, Math.min(4, w.vx));
    w.x = Math.max(2, Math.min(VIEW_W - 3, w.x + w.vx * dt));
    if ((w.igniteIn -= dt) <= 0) {
      w.igniteIn = 0.35;
      spotFire(g, w.x, w.y, 2);
    }
    const onView = w.y > g.camY + 2 && w.y < g.camY + VIEW_H - 6;
    if (onView && (w.fireIn -= dt) <= 0) {
      w.fireIn = (3.5 + g.rng.next()) / Math.sqrt(diff);
      const dx = wx - w.x;
      const dy = wy - w.y;
      const a = Math.atan2(dy, dx) + (g.rng.next() - 0.5) * 0.5; // a loose aim, so a moving tanker gets missed
      const sp = 10;
      g.embers.push({ x: w.x, y: w.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 2.4 });
    }
    const i = cellAt(grid, w.x, w.y);
    if (i >= 0 && grid.retardant[i]! > 0.25) w.hp -= 3 * dt;
    // Flying straight through a whirl with the doors open smothers it; without retardant it bites.
    if (Math.hypot(w.x - wx, w.y - wy) < 2.4) {
      if (g.dropping) w.hp -= 4 * dt;
      else hurt(g, 'whirl');
    }
  }
  for (const w of g.whirls)
    if (w.hp <= 0) {
      g.stats.whirls++;
      addScore(g, 200, w.x, w.y);
      g.puffs.push({ x: w.x, y: w.y, t: 0, kind: 'steam' });
    }
  g.whirls = g.whirls.filter((w) => w.hp > 0 && w.y < g.camY + VIEW_H + 4);

  // Embers: hit the tanker, or land and start a spot fire.
  for (const e of g.embers) {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.life -= dt;
    if (Math.hypot(e.x - wx, e.y - wy) < 1.8) {
      e.life = -1;
      hurt(g, 'ember');
    } else if (e.life <= 0) spotFire(g, e.x, e.y, 3);
  }
  g.embers = g.embers.filter((e) => e.life > 0);

  // Heat: flying low over open flame cooks the airframe.
  let burning = 0;
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const i = cellAt(grid, wx + x, wy + y);
      if (i >= 0 && grid.state[i] === CellState.BURNING) burning++;
    }
  g.heat = Math.max(0, g.heat + (burning * (g.dropping ? 0.012 : 0.025) - 0.3) * dt);
  if (g.heat >= 1) {
    g.heat = 0;
    hurt(g, 'heat');
  }

  // Houses: lost if fire touches them, saved once they scroll off intact.
  for (const h of g.level.houses) {
    if (h.fate !== 0) continue;
    let burnt = false;
    for (let y = h.y; y < h.y + h.h && !burnt; y++)
      for (let x = h.x; x < h.x + h.w; x++) if (grid.state[y * grid.width + x] !== CellState.UNBURNED) burnt = true;
    if (burnt) {
      h.fate = 1;
      g.stats.lost++;
      addScore(g, -100, h.x + h.w / 2, h.y, '-100');
    } else if (h.y > g.camY + VIEW_H) {
      h.fate = 2;
      g.stats.saved++;
      addScore(g, 100);
      // Every third house saved patches one hull point.
      if (g.stats.saved % 3 === 0 && g.hull < HULL_MAX) {
        g.hull++;
        g.popups.push({ x: g.px, y: g.camY + g.py - 4, t: 0, text: 'HULL +1' });
      }
    }
  }

  if (g.camY <= 0 && g.phase === 'PLAY') {
    g.phase = 'CLEAR';
    g.phaseT = 0;
    addScore(g, 500 * g.hull);
    g.hiScore = Math.max(g.hiScore, g.score);
  }
}

export { TANK_MAX, HULL_MAX };
