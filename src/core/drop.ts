/** Rasterize a drop segment into the grid as a capsule stamp. Implemented in Prompt 3/4. */
import type { Grid } from './grid';

export type StampSegment = (
  grid: Grid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  coverage: number,
) => number;
