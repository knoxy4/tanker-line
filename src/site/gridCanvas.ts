/** Paint a core grid onto a 2D canvas, one texel per cell, scaled with nearest-neighbour. */
import type { Grid } from '../core';
import { paintGrid, type PaintOptions } from '../render/palette';

export class GridPainter {
  private readonly off: HTMLCanvasElement;
  private readonly offCtx: CanvasRenderingContext2D;
  private readonly img: ImageData;

  constructor(private readonly grid: Grid) {
    this.off = document.createElement('canvas');
    this.off.width = grid.width;
    this.off.height = grid.height;
    this.offCtx = this.off.getContext('2d')!;
    this.img = this.offCtx.createImageData(grid.width, grid.height);
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, opts: PaintOptions): void {
    paintGrid(this.grid, this.img.data, opts);
    this.offCtx.putImageData(this.img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, w, h);
  }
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
