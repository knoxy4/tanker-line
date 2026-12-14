/** Balance check for capture mode: a bot cuts rectangles off the claimed edge, away from the fire. `npx tsx tools/capture-bot.ts` */
import { createGame, MAP_H, MAP_W, press, update, type Game, type Input } from '../src/capture/game';
import { CellState } from '../src/core/grid';

type Pt = [number, number];
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

function fireNear(g: Game, x0: number, y0: number, x1: number, y1: number, m: number): boolean {
  for (let y = Math.max(0, y0 - m); y <= Math.min(MAP_H - 1, y1 + m); y++)
    for (let x = Math.max(0, x0 - m); x <= Math.min(MAP_W - 1, x1 + m); x++) if (g.grid.state[y * MAP_W + x] === CellState.BURNING) return true;
  return false;
}

/** BFS over claimed cells from the tanker to (tx, ty); returns the direction of the first step. */
function stepToward(g: Game, tx: number, ty: number): number {
  const start = g.y * MAP_W + g.x;
  const goal = ty * MAP_W + tx;
  if (start === goal) return -1;
  const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
  const q = [start];
  prev[start] = start;
  while (q.length) {
    const i = q.shift()!;
    if (i === goal) break;
    for (let k = 0; k < 4; k++) {
      const x = (i % MAP_W) + DX[k]!;
      const y = Math.floor(i / MAP_W) + DY[k]!;
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
      const j = y * MAP_W + x;
      if (prev[j]! >= 0 || g.claim[j] !== 1) continue;
      prev[j] = i;
      q.push(j);
    }
  }
  if (prev[goal]! < 0) return -1;
  let c = goal;
  while (prev[c] !== start) c = prev[c]!;
  const dx = (c % MAP_W) - g.x;
  const dy = Math.floor(c / MAP_W) - g.y;
  return dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
}

/** Find an open rectangle touching claimed ground, clear of fire. Returns the waypoint path. */
function plan(g: Game, rng: () => number): Pt[] | null {
  for (let tries = 0; tries < 300; tries++) {
    const w = 4 + Math.floor(rng() * 14);
    const h = 4 + Math.floor(rng() * 14);
    const x0 = Math.floor(rng() * (MAP_W - w));
    const y0 = Math.floor(rng() * (MAP_H - h));
    const x1 = x0 + w;
    const y1 = y0 + h;
    if (fireNear(g, x0, y0, x1, y1, 4)) continue;
    // Top edge must be claimed (entry/exit), the box below must have open ground.
    const ok = g.claim[y0 * MAP_W + x0] === 1 && g.claim[y0 * MAP_W + x1] === 1;
    if (!ok) continue;
    let open = 0;
    for (let y = y0 + 1; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.claim[y * MAP_W + x] === 0) open++;
    if (open < w * h * 0.6) continue;
    return [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
  }
  return null;
}

for (const seed of [1, 2, 3, 4, 5, 6]) {
  const g = createGame(seed);
  press(g);
  let s = seed;
  const rng = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff);
  const input: Input = { dir: -1, drop: false };
  let route: Pt[] | null = null;
  let leg = 0;
  let t = 0;
  while (g.phase === 'PLAY' && t < 400) {
    if (!route || leg >= route.length) {
      route = plan(g, rng);
      leg = 0;
    }
    input.dir = -1;
    input.drop = false;
    if (route) {
      const [tx, ty] = route[leg]!;
      if (leg === 0) {
        input.dir = stepToward(g, tx, ty) as Input['dir'];
        if (input.dir < 0 && g.x === tx && g.y === ty) leg++;
        else if (input.dir < 0) route = null;
      } else {
        if (g.x === tx && g.y === ty) leg++;
        else {
          input.dir = (tx > g.x ? 1 : tx < g.x ? 3 : ty > g.y ? 2 : 0) as Input['dir'];
          input.drop = true;
        }
        if (g.path.length === 0 && leg > 1 && g.claim[g.y * MAP_W + g.x] === 1 && !(g.x === tx && g.y === ty)) route = null;
      }
    }
    update(g, input, 1 / 60);
    t += 1 / 60;
  }
  console.log(JSON.stringify({ seed, phase: g.phase, t: Math.round(t), claimed: g.claimedFrac.toFixed(2), burned: g.burnedFrac.toFixed(2), lives: g.lives, score: g.score }));
}
