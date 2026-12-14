/** The landing-page hero: the scripted demo run, live, with the tanker flying its plan. */
import { useEffect, useRef } from 'react';
import { createDemo, nextShiftIn, stepDemo, windAt, WORLD_DT } from '../core';
import { asset, fitCanvas, GridPainter, loadImage } from './gridCanvas';

const SPEED = 4; // sim seconds per real second
const LOOP_AT = 260; // sim seconds, then restart

export function HeroSim({ onStatus }: { onStatus?: (s: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let demo = createDemo();
    let painter = new GridPainter(demo.world.scenario.grid);
    let tanker: HTMLImageElement | null = null;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastStatus = '';
    let alive = true;
    loadImage(asset('aircraft/tanker.png')).then((im) => alive && (tanker = im));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ?capture: freeze the clock and expose a seek hook, for rendering the README/social media.
    const params = new URLSearchParams(window.location.search);
    const capture = params.has('capture');
    const bare = params.has('bare');
    if (capture) {
      (window as unknown as { __seek: (t: number) => void }).__seek = (t: number) => {
        if (t < demo.world.t) {
          demo = createDemo();
          painter = new GridPainter(demo.world.scenario.grid);
        }
        while (demo.world.t < t) stepDemo(demo);
      };
    }

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += reduced || capture ? 0 : dt * SPEED;
      let n = 0;
      while (acc >= WORLD_DT && n < 600) {
        stepDemo(demo);
        acc -= WORLD_DT;
        n++;
      }
      if (!capture && demo.world.t > LOOP_AT) {
        demo = createDemo();
        painter = new GridPainter(demo.world.scenario.grid);
      }
      const { w, h } = fitCanvas(canvas);
      const { grid, townMask, base } = demo.world.scenario;
      // Wide screens: put the action (ignition at x~90 .. town edge at x~275) right of the headline.
      const wide = !bare && w > h * 1.1;
      const s = wide ? Math.max((w * 0.56) / 185, h / 200) : Math.max(w / grid.width, h / grid.height);
      const mw = grid.width * s;
      const mh = grid.height * s;
      const ox = wide ? w * 0.42 - 90 * s : (w - mw) / 2;
      const oy = (h - mh) / 2;
      ctx.fillStyle = '#0b0f0c';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(ox, oy);
      painter.draw(ctx, mw, mh, { townMask, base });
      const tk = demo.tanker;
      if (tanker && tk.visible) {
        const size = 18 * s;
        const draw = (dx: number, dy: number, alpha: number, shadow: boolean) => {
          ctx.save();
          ctx.translate(tk.x * s + dx, tk.y * s + dy);
          ctx.rotate(tk.heading + Math.PI / 2); // sprite is nose-up
          ctx.globalAlpha = alpha;
          if (shadow) ctx.filter = 'brightness(0) blur(2px)';
          ctx.drawImage(tanker!, -size / 2, -size / 2, size, (size * tanker!.height) / tanker!.width);
          ctx.restore();
        };
        draw(3 * s, 4 * s, 0.35, true);
        draw(0, 0, 1, false);
      }
      ctx.restore();

      if (onStatus) {
        const t = demo.world.t;
        const k = windAt(demo.world.scenario.windSchedule, t);
        const shift = nextShiftIn(demo.world.scenario.windSchedule, t);
        const mm = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
        const st = `T+${mm} · WIND ${String(k.fromDeg).padStart(3, '0')}° ${k.kts} KT${shift !== null && shift <= 15 ? ` · SHIFT IN ${Math.ceil(shift)}s` : ''}${tk.dropping ? ' · DOORS OPEN' : ''}`;
        if (st !== lastStatus) {
          lastStatus = st;
          onStatus(st);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [onStatus]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-label="Live fire simulation with a tanker laying retardant lines" />;
}
