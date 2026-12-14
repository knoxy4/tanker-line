/**
 * Mouse-tanker sandbox: drag to lay retardant with a limited payload. A preview of the Prompt 3
 * play test, so the numbers are untuned.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createWorld, nextShiftIn, stampSegment, stepWorld, windAt, WORLD_DT, type World } from '../core';
import { asset, fitCanvas, GridPainter } from './gridCanvas';

const SPEED = 3;
const PAYLOAD = 1000;
const REFILL_S = 12;
/** Retardant flow in coverage·cells per real second of drag: fast drags lay thin lines. */
const FLOW = 40;
const GALLONS_PER_COVER_CELL = 7;
const LINE_WIDTH = 4;

interface Hud {
  payload: number;
  refillIn: number | null;
  t: number;
  windFrom: number;
  windKts: number;
  shiftIn: number | null;
  phase: World['phase'];
  townPct: number;
  burned: number;
}

const newSeed = () => (Math.random() * 1e9) >>> 0;

export function Sandbox() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seed, setSeed] = useState(1);
  const [running, setRunning] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const reset = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let world = createWorld(seed);
    let painter = new GridPainter(world.scenario.grid, { townMask: world.scenario.townMask, base: world.scenario.base });
    let payload = PAYLOAD;
    let emptyAt: number | null = null;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let started = running;
    let drag: { x: number; y: number; time: number } | null = null;
    let hudTick = 0;

    reset.current = () => {
      world = createWorld(seed);
      painter = new GridPainter(world.scenario.grid, { townMask: world.scenario.townMask, base: world.scenario.base });
      payload = PAYLOAD;
      emptyAt = null;
      acc = 0;
      started = false;
    };

    const toCell = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * world.scenario.grid.width, y: ((e.clientY - r.top) / r.height) * world.scenario.grid.height };
    };
    const down = (e: PointerEvent) => {
      if (world.phase !== 'ACTIVE') return;
      canvas.setPointerCapture(e.pointerId);
      const c = toCell(e);
      drag = { ...c, time: e.timeStamp };
      if (!started) {
        started = true;
        setRunning(true);
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag || payload <= 0) return;
      const c = toCell(e);
      const dist = Math.hypot(c.x - drag.x, c.y - drag.y);
      const dt = Math.max(1, e.timeStamp - drag.time) / 1000;
      if (dist < 0.75) return;
      const speed = dist / dt; // cells per real second
      const coverage = Math.min(1, FLOW / speed);
      const cost = dist * LINE_WIDTH * coverage * GALLONS_PER_COVER_CELL * 0.25;
      if (cost > payload) return;
      stampSegment(world.scenario.grid, drag.x, drag.y, c.x, c.y, LINE_WIDTH, coverage);
      payload -= cost;
      if (payload < 30) {
        payload = 0;
        emptyAt = world.t;
      }
      drag = { ...c, time: e.timeStamp };
    };
    const up = () => (drag = null);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (started && world.phase === 'ACTIVE') {
        acc += dt * SPEED;
        let n = 0;
        while (acc >= WORLD_DT && n < 600) {
          stepWorld(world);
          acc -= WORLD_DT;
          n++;
        }
      }
      if (emptyAt !== null && world.t - emptyAt >= REFILL_S) {
        payload = PAYLOAD;
        emptyAt = null;
      }
      const { w, h } = fitCanvas(canvas);
      painter.paint(world.t);
      painter.blit(ctx, 0, 0, w, h);

      if (++hudTick % 6 === 0) {
        const k = windAt(world.scenario.windSchedule, world.t);
        setHud({
          payload,
          refillIn: emptyAt === null ? null : Math.max(0, REFILL_S - (world.t - emptyAt)),
          t: world.t,
          windFrom: k.fromDeg,
          windKts: k.kts,
          shiftIn: nextShiftIn(world.scenario.windSchedule, world.t),
          phase: world.phase,
          townPct: (100 * world.stats.townCellsBurned) / world.scenario.townCells,
          burned: world.stats.burnedCells + world.stats.burningCells,
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
    // `running` is read once at mount; restarts go through the seed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const restart = useCallback((s: number) => {
    setRunning(false);
    setSeed(s);
    reset.current();
  }, []);

  const mm = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/40 shadow-2xl">
      <div className="relative aspect-video w-full touch-none select-none">
        <canvas ref={ref} className="absolute inset-0 h-full w-full cursor-crosshair" aria-label="Fire sandbox: drag to lay retardant" />
        {hud && (
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2 font-mono text-[11px] text-emerald-50">
            <Chip label="PAYLOAD" value={hud.refillIn !== null ? `RELOAD ${Math.ceil(hud.refillIn)}s` : `${Math.round(hud.payload)} gal`} warn={hud.refillIn !== null} />
            <Chip
              label="WIND"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <img src={asset('markers/wind-arrow.png')} alt="" className="h-4 w-auto" style={{ transform: `rotate(${hud.windFrom + 180}deg)` }} />
                  {String(hud.windFrom).padStart(3, '0')}° {hud.windKts} kt
                </span>
              }
            />
            {hud.shiftIn !== null && hud.shiftIn <= 15 && <Chip label="WARNING" value={`WIND SHIFT IN ${Math.ceil(hud.shiftIn)}s`} warn />}
            <Chip label="TOWN" value={`${hud.townPct.toFixed(0)}% burned`} warn={hud.townPct > 10} />
            <Chip label="TIME" value={mm(hud.t)} />
          </div>
        )}
        {!running && hud?.phase === 'ACTIVE' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35">
            <div className="rounded-xl bg-black/70 px-5 py-3 text-center font-mono text-sm text-emerald-50">
              <div className="text-base font-semibold">Drag to lay retardant</div>
              <div className="text-emerald-200/70">The clock starts on your first drop. Slow drags lay thick lines.</div>
            </div>
          </div>
        )}
        {hud && hud.phase !== 'ACTIVE' && (
          <div className="absolute inset-0 grid place-items-center bg-black/55">
            <div className="rounded-2xl bg-black/80 px-8 py-6 text-center">
              <div className={`font-mono text-3xl font-bold tracking-widest ${hud.phase === 'CONTAINED' ? 'text-emerald-300' : 'text-orange-400'}`}>{hud.phase}</div>
              <div className="mt-2 font-mono text-sm text-emerald-100/80">
                {mm(hud.t)} · {hud.burned.toLocaleString()} cells burned · town {hud.townPct.toFixed(0)}%
              </div>
              <div className="mt-4 flex justify-center gap-2">
                <button className="rounded-lg bg-white/10 px-4 py-2 font-mono text-sm text-white hover:bg-white/20" onClick={() => restart(seed)}>
                  Same seed
                </button>
                <button className="rounded-lg bg-orange-500 px-4 py-2 font-mono text-sm font-semibold text-black hover:bg-orange-400" onClick={() => restart(newSeed())}>
                  New fire
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2 font-mono text-xs text-emerald-100/60">
        <span>seed {seed} · 3× speed · lose at 25% of town burned · contained after 20s with no new ignitions</span>
        <span className="flex gap-2">
          <button className="rounded bg-white/5 px-2 py-1 hover:bg-white/15" onClick={() => restart(seed)}>restart</button>
          <button className="rounded bg-white/5 px-2 py-1 hover:bg-white/15" onClick={() => restart(newSeed())}>new fire</button>
        </span>
      </div>
    </div>
  );
}

function Chip({ label, value, warn }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className={`rounded-md px-2 py-1 backdrop-blur ${warn ? 'bg-orange-600/80' : 'bg-black/60'}`}>
      <span className="mr-1.5 text-[9px] tracking-[0.2em] opacity-70">{label}</span>
      {value}
    </div>
  );
}
