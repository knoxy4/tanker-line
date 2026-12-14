import { describe, expect, it } from 'vitest';
import { CellState, createScenario } from '../src/core';
import { PX } from '../src/render/pixelPalette';
import { PixelTerrain } from '../src/render/pixelTerrain';

describe('pixel terrain', () => {
  it('paints PX art pixels per cell, deterministically', () => {
    const a = createScenario(7);
    const b = createScenario(7);
    const ta = new PixelTerrain(a.grid, { townMask: a.townMask, base: a.base });
    const tb = new PixelTerrain(b.grid, { townMask: b.townMask, base: b.base });
    expect(ta.width).toBe(a.grid.width * PX);
    expect(ta.height).toBe(a.grid.height * PX);
    expect(Buffer.from(ta.paint(0)).equals(Buffer.from(tb.paint(0)))).toBe(true);
  });

  it('repaints a cell when it burns and when it takes retardant', () => {
    const s = createScenario(7);
    const t = new PixelTerrain(s.grid, { townMask: s.townMask, base: s.base });
    const cell = (cx: number, cy: number) => {
      const out: number[] = [];
      const px = t.paint(1);
      for (let dy = 0; dy < PX; dy++) for (let dx = 0; dx < PX; dx++) out.push(...px.slice(((cy * PX + dy) * t.width + cx * PX + dx) * 4, ((cy * PX + dy) * t.width + cx * PX + dx) * 4 + 4));
      return out.join(',');
    };
    const i = 40 * s.grid.width + 40;
    const before = cell(40, 40);
    s.grid.retardant[i] = 1;
    const wet = cell(40, 40);
    expect(wet).not.toBe(before);
    s.grid.retardant[i] = 0;
    s.grid.state[i] = CellState.BURNED;
    expect(cell(40, 40)).not.toBe(before);
  });
});
