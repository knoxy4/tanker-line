/** Balance check: a crude bot plays level 1 on a few seeds (idle vs chasing fires). `npx tsx tools/arcade-bot.ts` */
import { lastHurt, createGame, press, update, type Input } from '../src/arcade/game';
import { CellState } from '../src/core/grid';
import { VIEW_H, VIEW_W } from '../src/arcade/level';
for (const seed of [1, 2, 3, 4, 5]) for (const smart of [false, true]) {
  const g = createGame(seed); press(g);
  const input: Input = { dx: 0, dy: 0, target: null, drop: false };
  let t = 0, maxBurn = 0; const causes: string[] = [];
  while (g.phase === 'PLAY' && t < 400) {
    if (smart) {
      // aim at nearest burning cell in view, drop when close; scoop if low
      const grid = g.level.grid; let best: { x: number; y: number; d: number } | null = null;
      for (let y = Math.floor(g.camY); y < g.camY + VIEW_H - 10; y++) for (let x = 0; x < VIEW_W; x++)
        if (grid.state[y * grid.width + x] === CellState.BURNING) { const d = Math.abs(x - g.px) + Math.abs(y - g.camY - g.py); if (!best || d < best.d) best = { x, y: y - g.camY, d }; }
      input.target = best ? { x: best.x, y: Math.min(VIEW_H - 8, best.y + 1) } : { x: VIEW_W / 2, y: VIEW_H - 14 };
      input.drop = !!best && best.d < 6 && g.tank > 0;
      for (const e of g.embers) { const ex = e.x - g.px, ey = e.y - g.camY - g.py; if (Math.hypot(ex, ey) < 9) input.target = { x: g.px - Math.sign(ex || 1) * 6, y: g.py }; }
      for (const w of g.whirls) { const ex = w.x - g.px, ey = w.y - g.camY - g.py; if (w.y - g.camY > 5 && g.tank > 25) { input.target = { x: w.x, y: w.y - g.camY + 1 }; input.drop = Math.hypot(ex, ey) < 7; } else if (Math.hypot(ex, ey) < 7) input.target = { x: g.px - Math.sign(ex || 1) * 6, y: g.py + 4 }; }
      for (const e of g.embers) { const ex = e.x - g.px, ey = e.y - g.camY - g.py; if (Math.hypot(ex, ey) < 9) input.target = { x: g.px + (e.vy * ex - e.vx * ey > 0 ? -1 : 1) * Math.sign(e.vy || 1) * 6, y: g.py }; }
      if (g.tank < 10) { /* look for water */ const grid = g.level.grid; let bw: { x: number; y: number; d: number } | null = null; for (let y = Math.floor(g.camY); y < g.camY + VIEW_H - 8; y++) for (let x = 0; x < VIEW_W; x++) if (grid.fuel[y * grid.width + x] === 5) { const d = Math.abs(x - g.px) + Math.abs(y - g.camY - g.py); if (!bw || d < bw.d) bw = { x, y: y - g.camY, d }; } if (bw) input.target = { x: bw.x, y: bw.y }; }
    }
    const hb = g.hull; update(g, input, 1 / 60); t += 1 / 60; if (g.hull < hb) causes.push(lastHurt);
    let b = 0; const grid = g.level.grid; for (let i = 0; i < grid.size; i++) if (grid.state[i] === CellState.BURNING) b++; if (b > maxBurn) maxBurn = b;
  }
  console.log(JSON.stringify({ seed, smart, phase: g.phase, t: Math.round(t), score: g.score, hull: g.hull, maxBurn, causes }));
}
