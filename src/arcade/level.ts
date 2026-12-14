/**
 * Arcade level: one tall fire grid the tanker flies up through. Pure and seeded.
 * Row 0 is the far end of the level; the player starts at the bottom.
 */
import { createGrid, Fuel, type Grid } from '../core/grid';
import { createRng, type Rng } from '../core/rng';

export const VIEW_W = 60;
export const VIEW_H = 80;

export interface House {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 standing, 1 lost (any cell burned), 2 saved (scrolled off intact). */
  fate: 0 | 1 | 2;
}

export interface Level {
  seed: number;
  number: number;
  grid: Grid;
  townMask: Uint8Array;
  houses: House[];
}

export function noise(rng: Rng, w: number, h: number, cell: number): Float32Array {
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rng.next();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = g[y0 * gw + x0]!;
      const b = g[y0 * gw + x0 + 1]!;
      const c = g[(y0 + 1) * gw + x0]!;
      const d = g[(y0 + 1) * gw + x0 + 1]!;
      out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

export function levelLength(number: number): number {
  return 720 + 120 * Math.min(number - 1, 4);
}

export function createLevel(seed: number, number: number): Level {
  const rng = createRng(seed);
  const w = VIEW_W;
  const h = levelLength(number);
  const grid = createGrid(w, h);
  const townMask = new Uint8Array(w * h);
  const houses: House[] = [];
  const coarse = noise(rng.fork('coarse'), w, h, 18);
  const fine = noise(rng.fork('fine'), w, h, 6);
  const rock = noise(rng.fork('rock'), w, h, 9);

  for (let i = 0; i < grid.size; i++) {
    const n = 0.7 * coarse[i]! + 0.3 * fine[i]!;
    grid.fuel[i] = n < 0.38 ? Fuel.GRASS : n < 0.6 ? Fuel.BRUSH : Fuel.TIMBER;
    if (rock[i]! > 0.82) grid.fuel[i] = Fuel.ROCK;
  }
  const set = (x: number, y: number, f: number) => {
    if (x >= 0 && y >= 0 && x < w && y < h) grid.fuel[y * w + x] = f;
  };

  // A meandering river crosses the level now and then, and lakes sit between: water to scoop.
  const feat = rng.fork('features');
  for (let y0 = h - 110; y0 > 40; y0 -= feat.int(90, 130)) {
    if (feat.next() < 0.4) {
      const amp = feat.int(3, 8);
      const ph = feat.next() * 6;
      for (let x = 0; x < w; x++) {
        const cy = y0 + Math.round(amp * Math.sin(x * 0.12 + ph));
        for (let k = -2; k <= 2; k++) set(x, cy + k, Fuel.WATER);
      }
    } else {
      const cx = feat.int(10, w - 10);
      const rx = feat.int(6, 11);
      const ry = feat.int(4, 7);
      for (let y = -ry; y <= ry; y++)
        for (let x = -rx; x <= rx; x++) {
          const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
          if (d <= 1 - 0.15 * fine[((y0 + y) * w + cx + x) % grid.size]!) set(cx + x, y0 + y, Fuel.WATER);
        }
    }
  }

  // A road winds up the whole level.
  let rx = feat.int(15, w - 15);
  for (let y = h - 1; y >= 0; y--) {
    if (y % 6 === 0) rx += feat.int(-1, 1);
    rx = Math.max(4, Math.min(w - 6, rx));
    if (grid.fuel[y * w + rx] !== Fuel.WATER) {
      set(rx, y, Fuel.ROAD);
      set(rx + 1, y, Fuel.ROAD);
    }
  }

  // Towns: blocks of houses (brush roofs) on a street grid. Fire that reaches them costs points.
  for (let ty = h - 200; ty > 30; ty -= feat.int(140, 200)) {
    const cols = feat.int(2, 4);
    const rows = feat.int(2, 3);
    const bw = 6;
    const bh = 5;
    const tw = cols * (bw + 1) + 1;
    const th = rows * (bh + 1) + 1;
    const tx = feat.int(2, w - tw - 2);
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        const i = (ty + y) * w + tx + x;
        townMask[i] = 1;
        grid.fuel[i] = x % (bw + 1) === 0 || y % (bh + 1) === 0 ? Fuel.ROAD : Fuel.BRUSH;
      }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) houses.push({ x: tx + 1 + c * (bw + 1), y: ty + 1 + r * (bh + 1), w: bw, h: bh, fate: 0 });
  }

  return { seed, number, grid, townMask, houses };
}
