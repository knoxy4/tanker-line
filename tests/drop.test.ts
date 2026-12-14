import { describe, expect, it } from 'vitest';
import { createGrid, stampSegment } from '../src/core';

describe('stampSegment', () => {
  it('rasterizes a horizontal capsule into the expected cells', () => {
    const g = createGrid(20, 10);
    const n = stampSegment(g, 2, 5, 12, 5, 3, 0.5);
    expect(n).toBeGreaterThan(0);
    // On the line: covered. Well off the line: untouched.
    expect(g.retardant[5 * 20 + 7]).toBeCloseTo(0.5);
    expect(g.retardant[0 * 20 + 7]).toBe(0);
    expect(g.retardant[5 * 20 + 18]).toBe(0);
    // Width 3 => rows 4..5 (cell centers within 1.5 of y=5) are covered; row 7 is not.
    expect(g.retardant[4 * 20 + 7]).toBeCloseTo(0.5);
    expect(g.retardant[7 * 20 + 7]).toBe(0);
  });

  it('adds coverage and caps at 1', () => {
    const g = createGrid(10, 10);
    for (let k = 0; k < 5; k++) stampSegment(g, 1, 5, 8, 5, 2, 0.3);
    expect(g.retardant[5 * 10 + 4]).toBe(1);
  });

  it('a fast pass lays a thinner line than a slow pass (coverage = flow / speed)', () => {
    const FLOW = 1;
    const slow = createGrid(40, 10);
    const fast = createGrid(40, 10);
    stampSegment(slow, 2, 5, 12, 5, 3, FLOW / 2);
    stampSegment(fast, 2, 5, 32, 5, 3, FLOW / 6);
    expect(slow.retardant[5 * 40 + 6]!).toBeGreaterThan(fast.retardant[5 * 40 + 6]!);
  });

  it('clips at the grid edges', () => {
    const g = createGrid(10, 10);
    expect(() => stampSegment(g, -5, -5, 15, 15, 4, 1)).not.toThrow();
  });
});
