/**
 * Pixel-art frame for a core grid: terrain is painted at art resolution (PX art pixels per cell) into
 * an offscreen canvas, sprites are drawn on top in art pixels, then the whole frame is scaled up with
 * nearest-neighbour so every art pixel stays square.
 */
import type { Grid } from '../core';
import { PX } from '../render/pixelPalette';
import { PixelTerrain, type TerrainOptions } from '../render/pixelTerrain';

export { PX };

export class GridPainter {
  readonly art: HTMLCanvasElement;
  readonly artCtx: CanvasRenderingContext2D;
  private readonly terrain: PixelTerrain;
  private readonly img: ImageData;

  constructor(grid: Grid, opts: TerrainOptions = {}) {
    this.terrain = new PixelTerrain(grid, opts);
    this.art = document.createElement('canvas');
    this.art.width = this.terrain.width;
    this.art.height = this.terrain.height;
    this.artCtx = this.art.getContext('2d')!;
    this.artCtx.imageSmoothingEnabled = false;
    this.img = new ImageData(this.terrain.pixels as Uint8ClampedArray<ArrayBuffer>, this.terrain.width, this.terrain.height);
  }

  /** Paint the terrain for sim time `t`; returns the art-space context for sprites. */
  paint(t: number): CanvasRenderingContext2D {
    this.terrain.paint(t);
    this.artCtx.putImageData(this.img, 0, 0);
    return this.artCtx;
  }

  /** Blit the art canvas to `ctx` at (x, y) with size w x h, nearest-neighbour. */
  blit(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.art, x, y, w, h);
  }
}

/** Black silhouette of a sprite, for drop shadows that stay pixel-crisp. */
export function silhouette(im: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const x = c.getContext('2d')!;
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

export const asset = (p: string) => `${import.meta.env.BASE_URL}assets/${p}`;

/** Size a canvas's backing store to its CSS box at device pixel ratio. Returns CSS width/height. */
export function fitCanvas(c: HTMLCanvasElement): { w: number; h: number; dpr: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = c.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return { w, h, dpr };
}
