/**
 * Grid -> RGBA palette. Pure (no pixi, no DOM) so the headless tools, the landing page and the
 * Pixi grid texture all draw the fire the same way. Zero allocations per call.
 */
import { CellState, FIRE_TUNING, Fuel, type Grid } from '../core/grid';

type RGB = readonly [number, number, number];

const FUEL_RGB: readonly RGB[] = [
  [112, 106, 96], // ROCK
  [184, 176, 98], // GRASS
  [118, 136, 70], // BRUSH
  [48, 88, 56], // TIMBER
  [74, 74, 80], // ROAD
  [46, 96, 150], // WATER
];
const ROOFS: readonly RGB[] = [
  [178, 92, 64],
  [150, 120, 96],
  [118, 124, 138],
  [190, 150, 104],
  [98, 112, 92],
];
const STREET: RGB = [156, 150, 138];
const CHAR: RGB = [30, 26, 24];
const RETARDANT: RGB = [228, 64, 132];
const BASE_RING: RGB = [236, 196, 72];

/** Cheap integer hash for per-cell variation. */
function h2(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface PaintOptions {
  townMask?: Uint8Array;
  base?: { x: number; y: number; r: number };
}

/** Write width*height RGBA pixels for the grid into `out`. */
export function paintGrid(grid: Grid, out: Uint8Array | Uint8ClampedArray, opts: PaintOptions = {}): void {
  const { width, height, fuel, state, burnTimer, retardant, elevation, load } = grid;
  const { townMask, base } = opts;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const f = fuel[i]!;
      const n = h2(x, y);
      let r: number, g: number, b: number;

      const st = state[i];
      if (st === CellState.BURNING) {
        // Fresh ignitions (most burn time left) glow hottest: that's the head.
        const total = FIRE_TUNING.burnSeconds[f]! * load[i]! || 1;
        const frac = Math.max(0, Math.min(1, burnTimer[i]! / total));
        const flick = 0.85 + 0.15 * n;
        r = 255 * flick;
        g = (60 + 190 * frac * frac) * flick;
        b = (10 + 120 * frac * frac * frac) * flick;
      } else if (st === CellState.BURNED) {
        const v = 0.8 + 0.4 * n;
        r = CHAR[0] * v;
        g = CHAR[1] * v;
        b = CHAR[2] * v;
      } else {
        let c: RGB = FUEL_RGB[f] ?? FUEL_RGB[0]!;
        if (townMask && townMask[i] === 1) {
          c = f === Fuel.BRUSH ? ROOFS[Math.floor(h2(x >> 3, y >> 3) * ROOFS.length)]! : STREET;
        }
        // Hillshade from the elevation gradient (light from the northwest) + fuel load + grain.
        const ex = (elevation[x > 0 ? i - 1 : i]! - elevation[x < width - 1 ? i + 1 : i]!) * 0.5;
        const ey = (elevation[y > 0 ? i - width : i]! - elevation[y < height - 1 ? i + width : i]!) * 0.5;
        let shade = 1 + 0.9 * (ex + ey);
        if (f === Fuel.GRASS || f === Fuel.BRUSH || f === Fuel.TIMBER) shade *= 0.92 + 0.16 * (load[i]! - 0.7) / 0.6;
        shade *= 0.94 + 0.12 * n;
        if (f === Fuel.WATER) shade = 0.9 + 0.2 * Math.sin((x + y * 0.5) * 0.7) * n;
        r = c[0] * shade;
        g = c[1] * shade;
        b = c[2] * shade;
      }

      // Retardant: diagonal hatch, so it never reads as fire even for colorblind players.
      const ret = retardant[i]!;
      if (ret > 0.02) {
        const hatch = (x + y) % 3 === 0 ? 0.85 : 0.3;
        const a = Math.min(1, ret) * hatch;
        r += (RETARDANT[0] - r) * a;
        g += (RETARDANT[1] - g) * a;
        b += (RETARDANT[2] - b) * a;
      }

      if (base) {
        const d = Math.hypot(x - base.x, y - base.y);
        if (d <= base.r && d > base.r - 1.5) {
          r = BASE_RING[0];
          g = BASE_RING[1];
          b = BASE_RING[2];
        }
      }

      const o = i * 4;
      out[o] = r > 255 ? 255 : r;
      out[o + 1] = g > 255 ? 255 : g;
      out[o + 2] = b > 255 ? 255 : b;
      out[o + 3] = 255;
    }
  }
}
