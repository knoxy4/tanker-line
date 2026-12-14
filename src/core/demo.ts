/**
 * Scripted "attract mode" run: a seed, a flight plan and a few retardant lines, deterministic.
 * Used by the landing-page hero and by tools/media.ts, so the README GIF and the live page match.
 */
import { stampSegment } from './drop';
import { stepWorld, createWorld, WORLD_DT, type World } from './world';

export interface DemoDrop {
  /** Sim second the doors open. */
  t: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  coverage: number;
}

export const DEMO_SEED = 1;
/** Cells per sim second while dropping. */
export const DEMO_DROP_SPEED = 22;

export const DEMO_DROPS: readonly DemoDrop[] = [
  { t: 30, x0: 150, y0: 86, x1: 150, y1: 134, width: 5, coverage: 1 },
  { t: 45, x0: 150, y0: 134, x1: 128, y1: 150, width: 5, coverage: 1 },
  { t: 100, x0: 150, y0: 86, x1: 196, y1: 66, width: 5, coverage: 1 },
  { t: 112, x0: 196, y0: 66, x1: 222, y1: 70, width: 5, coverage: 1 },
];

export interface TankerPose {
  x: number;
  y: number;
  /** Radians, 0 = east, grid space (+y south). */
  heading: number;
  dropping: boolean;
  visible: boolean;
}

export interface Demo {
  world: World;
  tanker: TankerPose;
  /** Progress (cells along the segment) already stamped for each drop. */
  stamped: number[];
}

export function createDemo(seed = DEMO_SEED): Demo {
  const world = createWorld(seed);
  const b = world.scenario.base;
  return {
    world,
    tanker: { x: b.x, y: b.y, heading: 0, dropping: false, visible: true },
    stamped: DEMO_DROPS.map(() => 0),
  };
}

const segLen = (d: DemoDrop) => Math.hypot(d.x1 - d.x0, d.y1 - d.y0);
const dropEnd = (d: DemoDrop) => d.t + segLen(d) / DEMO_DROP_SPEED;

/** Point at distance-fraction u along a polyline. */
function along(pts: readonly [number, number][], u: number): [number, number, number] {
  let total = 0;
  for (let k = 1; k < pts.length; k++) total += Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]);
  let d = Math.max(0, Math.min(1, u)) * total;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1]!;
    const [bx, by] = pts[k]!;
    const l = Math.hypot(bx - ax, by - ay);
    if (d <= l || k === pts.length - 1) {
      const f = l > 0 ? Math.min(1, d / l) : 0;
      return [ax + (bx - ax) * f, ay + (by - ay) * f, Math.atan2(by - ay, bx - ax)];
    }
    d -= l;
  }
  const last = pts[pts.length - 1]!;
  return [last[0], last[1], 0];
}

/** Advance one world tick: fly the plan, stamp retardant progressively, step the fire. */
export function stepDemo(demo: Demo): void {
  const { world, tanker } = demo;
  const t = world.t;
  const base = world.scenario.base;
  const home: [number, number] = [base.x, base.y];

  let posed = false;
  for (let k = 0; k < DEMO_DROPS.length; k++) {
    const d = DEMO_DROPS[k]!;
    const end = dropEnd(d);
    const prevEnd = k === 0 ? 0 : dropEnd(DEMO_DROPS[k - 1]!);
    const prevPt: [number, number] = k === 0 ? home : [DEMO_DROPS[k - 1]!.x1, DEMO_DROPS[k - 1]!.y1];
    if (t < d.t && t >= prevEnd) {
      // Ferry leg: previous end -> (base if the gap is long) -> this start.
      const gap = d.t - prevEnd;
      const pts: [number, number][] = gap > 25 && k > 0 ? [prevPt, home, [d.x0, d.y0]] : [prevPt, [d.x0, d.y0]];
      const [x, y, h] = along(pts, (t - prevEnd) / gap);
      Object.assign(tanker, { x, y, heading: h, dropping: false, visible: true });
      posed = true;
      break;
    }
    if (t >= d.t && t < end) {
      const len = segLen(d);
      const s = Math.min(len, (t - d.t) * DEMO_DROP_SPEED);
      const s0 = demo.stamped[k]!;
      if (s > s0) {
        const ux = (d.x1 - d.x0) / len;
        const uy = (d.y1 - d.y0) / len;
        stampSegment(world.scenario.grid, d.x0 + ux * s0, d.y0 + uy * s0, d.x0 + ux * s, d.y0 + uy * s, d.width, d.coverage);
        demo.stamped[k] = s;
      }
      Object.assign(tanker, { x: d.x0 + ((d.x1 - d.x0) * s) / len, y: d.y0 + ((d.y1 - d.y0) * s) / len, heading: Math.atan2(d.y1 - d.y0, d.x1 - d.x0), dropping: true, visible: true });
      posed = true;
      break;
    }
  }
  if (!posed) {
    // After the last drop: fly home and park.
    const last = DEMO_DROPS[DEMO_DROPS.length - 1]!;
    const u = (t - dropEnd(last)) / 20;
    const [x, y, h] = along([[last.x1, last.y1], home], u);
    Object.assign(tanker, { x, y, heading: h, dropping: false, visible: u < 1 });
  }

  if (world.phase === 'ACTIVE') stepWorld(world);
  else {
    world.tick++;
    world.t = world.tick * WORLD_DT;
  }
}
