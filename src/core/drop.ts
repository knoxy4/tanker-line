/** Rasterize a drop segment into the grid as a capsule stamp of retardant coverage. */
import type { Grid } from './grid';

/**
 * Stamp a capsule (segment x0,y0 -> x1,y1 in cell units, total width `width` cells) into grid.retardant.
 * Coverage adds to what is already there and caps at 1. Returns the number of cells touched.
 */
export function stampSegment(
  grid: Grid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  coverage: number,
): number {
  const r = width / 2;
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r));
  const maxX = Math.min(grid.width - 1, Math.ceil(Math.max(x0, x1) + r));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r));
  const maxY = Math.min(grid.height - 1, Math.ceil(Math.max(y0, y1) + r));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const r2 = r * r;
  let touched = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      // Distance from the cell center to the segment.
      const px = x + 0.5 - x0;
      const py = y + 0.5 - y0;
      let t = len2 > 0 ? (px * dx + py * dy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - t * dx;
      const ey = py - t * dy;
      if (ex * ex + ey * ey > r2) continue;
      const i = y * grid.width + x;
      const v = grid.retardant[i]! + coverage;
      grid.retardant[i] = v > 1 ? 1 : v;
      touched++;
    }
  }
  return touched;
}
