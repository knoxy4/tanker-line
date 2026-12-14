/**
 * Fire grid -> 1280x720 pixel-art frame (PX art pixels per cell). Pure (no pixi, no DOM) so the
 * landing page, the sandbox and the node media tool all draw the same pixels.
 *
 * Terrain comes from 128x128 tile level maps (tiles.gen.ts, baked from local renders by
 * tools/art/bake.py): each texel is a 0..4 step into its fuel's 5-color ramp, nudged by hillshade
 * and fuel load. The unburned map is painted once; paint() only repaints cells whose look changed
 * (burning cells every call, so they flicker).
 */
import { CellState, FIRE_TUNING, Fuel, type Grid } from '../core/grid';
import { BASE_RING, OUTLINE, PX, RAMPS, ROOFS, type Ramp, type RGB } from './pixelPalette';
import { TILE_SIZE, TILES } from './tiles.gen';

export interface TerrainOptions {
  townMask?: Uint8Array;
  base?: { x: number; y: number; r: number };
  /** Arcade look: flatter tiles (3 of 5 ramp steps), no hillshade. */
  retro?: boolean;
}

/** Retro: squeeze the 5 tile levels onto the middle 3 ramp steps, so ground reads flat behind sprites. */
const RETRO_LEVEL = [1, 2, 2, 2, 3];

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const pack = ([r, g, b]: RGB): number =>
  LITTLE_ENDIAN ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;
const packRamp = (ramp: Ramp): Uint32Array => Uint32Array.from(ramp, pack);

/** Decode a base64 string of packed 4-bit levels into one byte per texel. */
function decodeTile(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(TILE_SIZE * TILE_SIZE);
  for (let i = 0; i < bin.length; i++) {
    const v = bin.charCodeAt(i);
    out[i * 2] = v >> 4;
    out[i * 2 + 1] = v & 15;
  }
  return out;
}

let decoded: Record<keyof typeof TILES, Uint8Array> | null = null;
function tiles() {
  if (!decoded) {
    decoded = Object.fromEntries(Object.entries(TILES).map(([k, v]) => [k, decodeTile(v)])) as Record<keyof typeof TILES, Uint8Array>;
  }
  return decoded;
}

const FUEL_TILE = ['rock', 'grass', 'brush', 'timber', 'road', 'water'] as const;
const FUEL_RAMP = [RAMPS.rock, RAMPS.grass, RAMPS.brush, RAMPS.timber, RAMPS.road, RAMPS.water].map(packRamp);
const CHAR = packRamp(RAMPS.char);
const FIRE = packRamp(RAMPS.fire);
const RET = packRamp(RAMPS.retardant);
const STREET = packRamp(RAMPS.street);
const ROOF = ROOFS.map(packRamp);
const RING = pack(BASE_RING);
const OUTLINE_PX = pack(OUTLINE);

/** 4x4 Bayer matrix, 0..15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function h3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const FORCE = 255;

export class PixelTerrain {
  readonly width: number;
  readonly height: number;
  /** RGBA bytes, width*height*4. Ready for ImageData / a PNG encoder. */
  readonly pixels: Uint8ClampedArray;
  private readonly out: Uint32Array;
  private readonly base: Uint32Array;
  private readonly lastSig: Uint8Array;
  private readonly ring: Uint32Array;

  constructor(
    private readonly grid: Grid,
    opts: TerrainOptions = {},
  ) {
    this.width = grid.width * PX;
    this.height = grid.height * PX;
    this.pixels = new Uint8ClampedArray(this.width * this.height * 4);
    this.out = new Uint32Array(this.pixels.buffer);
    this.base = new Uint32Array(this.out.length);
    this.lastSig = new Uint8Array(grid.size).fill(FORCE);
    this.ring = this.paintBase(opts);
  }

  /** Static unburned terrain, plus the list of base-ring pixel indices. */
  private paintBase({ townMask, base, retro }: TerrainOptions): Uint32Array {
    const { width: gw, height: gh, fuel, elevation, load } = this.grid;
    const W = this.width;
    const T = tiles();
    const street = T.road;
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        const i = cy * gw + cx;
        const f = fuel[i]!;
        // Hillshade (light from the northwest) + fuel load -> a whole-step ramp offset.
        const ex = (elevation[cx > 0 ? i - 1 : i]! - elevation[cx < gw - 1 ? i + 1 : i]!) * 0.5;
        const ey = (elevation[cy > 0 ? i - gw : i]! - elevation[cy < gh - 1 ? i + gw : i]!) * 0.5;
        let shade = f === Fuel.WATER || retro ? 0 : 2.4 * (ex + ey);
        if (!retro && (f === Fuel.GRASS || f === Fuel.BRUSH || f === Fuel.TIMBER)) shade += (load[i]! - 1) * 1.2;
        const town = townMask !== undefined && townMask[i] === 1;
        const roof = town && f === Fuel.BRUSH;
        const tile = town ? street : T[FUEL_TILE[f] ?? 'rock'];
        const ramp = town ? STREET : FUEL_RAMP[f]!;
        // Roofs: each block of town brush cells is one house (outline, lit and shaded roof planes, ridge).
        let rx0 = 0, rx1 = 0, ry0 = 0, ry1 = 0, roofRamp = ROOF[0]!;
        if (roof) {
          const isRoof = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && townMask![y * gw + x] === 1 && fuel[y * gw + x] === Fuel.BRUSH;
          while (isRoof(cx - rx0 - 1, cy)) rx0++;
          while (isRoof(cx + rx1 + 1, cy)) rx1++;
          while (isRoof(cx, cy - ry0 - 1)) ry0++;
          while (isRoof(cx, cy + ry1 + 1)) ry1++;
          roofRamp = ROOF[Math.floor(h3(cx - rx0, cy - ry0, 7) * ROOF.length)]!;
        }
        const bw = (rx0 + rx1 + 1) * PX;
        const bh = (ry0 + ry1 + 1) * PX;
        for (let dy = 0; dy < PX; dy++) {
          const py = cy * PX + dy;
          for (let dx = 0; dx < PX; dx++) {
            const px = cx * PX + dx;
            let c: number;
            if (roof) {
              const lx = rx0 * PX + dx;
              const ly = ry0 * PX + dy;
              const ridgeVertical = bh > bw;
              const along = ridgeVertical ? lx : ly; // across the ridge
              const span = ridgeVertical ? bw : bh;
              const mid = (span - 1) / 2;
              if (lx === 0 || ly === 0 || lx === bw - 1 || ly === bh - 1) c = OUTLINE_PX;
              else if (Math.abs(along - mid) < 0.6) c = roofRamp[2]!;
              else c = along < mid ? roofRamp[2]! : roofRamp[0]!;
              if (c !== OUTLINE_PX && Math.abs(along - mid) >= 1 && (ridgeVertical ? ly : lx) % 3 === 0) c = roofRamp[1]!;
            } else {
              const t0 = tile[(py % TILE_SIZE) * TILE_SIZE + (px % TILE_SIZE)]!;
              const lv = (retro ? RETRO_LEVEL[t0]! : t0) + shade;
              const k = lv < 0 ? 0 : lv > 4 ? 4 : Math.round(lv);
              c = ramp[k]!;
            }
            this.base[py * W + px] = c;
          }
        }
      }
    }
    this.out.set(this.base);

    const ringPx: number[] = [];
    if (base) {
      const cx = base.x * PX + PX / 2;
      const cy = base.y * PX + PX / 2;
      const r = base.r * PX;
      const steps = Math.ceil(2 * Math.PI * r);
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * 2 * Math.PI;
        if (Math.floor((s / steps) * 32) % 2 === 1) continue; // dashed
        for (const rr of [r, r - 1]) {
          const x = Math.round(cx + Math.cos(a) * rr);
          const y = Math.round(cy + Math.sin(a) * rr);
          if (x >= 0 && y >= 0 && x < W && y < this.height) ringPx.push(y * W + x);
        }
      }
    }
    return Uint32Array.from(ringPx);
  }

  /** Repaint changed cells. `t` (sim seconds) drives the fire flicker. Returns `pixels`. */
  paint(t = 0): Uint8ClampedArray {
    const { width: gw, height: gh, fuel, state, burnTimer, retardant, load } = this.grid;
    const W = this.width;
    const out = this.out;
    const flick = Math.floor(t * 6);
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        const i = cy * gw + cx;
        const st = state[i]!;
        const ret = retardant[i]!;
        const retQ = ret > 0.02 ? Math.min(6, 1 + Math.floor(ret * 6)) : 0;
        const sig = st === CellState.BURNING ? FORCE - 1 : st * 8 + retQ;
        if (sig === this.lastSig[i] && sig !== FORCE - 1) continue;
        this.lastSig[i] = sig;

        let heat = 0;
        if (st === CellState.BURNING) {
          const total = FIRE_TUNING.burnSeconds[fuel[i]!]! * load[i]! || 1;
          const frac = Math.max(0, Math.min(1, burnTimer[i]! / total));
          heat = frac * frac;
        }
        for (let dy = 0; dy < PX; dy++) {
          const py = cy * PX + dy;
          for (let dx = 0; dx < PX; dx++) {
            const px = cx * PX + dx;
            const o = py * W + px;
            let c: number;
            if (st === CellState.BURNING) {
              const n = h3(px, py, flick);
              const k = Math.floor(0.6 + heat * 4.2 + n * 1.6);
              c = heat < 0.25 && n < 0.35 ? CHAR[1 + ((px ^ py) & 1)]! : FIRE[k < 0 ? 0 : k > 5 ? 5 : k]!;
            } else if (st === CellState.BURNED) {
              const lv = TILES_CHAR()[(py % TILE_SIZE) * TILE_SIZE + (px % TILE_SIZE)]!;
              c = CHAR[lv]!;
            } else {
              c = this.base[o]!;
            }
            // Retardant: ordered dither over a diagonal hatch, so it never reads as fire.
            if (retQ > 0 && st !== CellState.BURNING) {
              const b = BAYER[(py & 3) * 4 + (px & 3)]!;
              const hatch = (px + py) % 4 === 0;
              if ((hatch && retQ >= 1) || b < retQ * 2) c = RET[hatch ? 2 : st === CellState.BURNED ? 0 : 1]!;
            }
            out[o] = c;
          }
        }
      }
    }
    for (let k = 0; k < this.ring.length; k++) out[this.ring[k]!] = RING;
    return this.pixels;
  }
}

const TILES_CHAR = () => tiles().char;
