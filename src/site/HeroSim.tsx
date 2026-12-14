/** The landing-page hero: the scripted demo run, live, with the tanker flying its plan. */
import { useEffect, useRef } from 'react';
import { createDemo, nextShiftIn, stepDemo, windAt, WORLD_DT } from '../core';
import { asset, fitCanvas, GridPainter, loadImage, PX, silhouette } from './gridCanvas';

const SPEED = 4; // sim seconds per real second
const LOOP_AT = 260; // sim seconds, then restart

export function HeroSim({ onStatus }: { onStatus?: (s: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let demo = createDemo();
    const newPainter = () => new GridPainter(demo.world.scenario.grid, { townMask: demo.world.scenario.townMask, base: demo.world.scenario.base });
    let painter = newPainter();
    let tanker: HTMLImageElement | null = null;
    let shadow: HTMLCanvasElement | null = null;
    const curtains: HTMLImageElement[] = [];
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastStatus = '';
    let alive = true;
    loadImage(asset('aircraft/tanker.png')).then((im) => {
      if (!alive) return;
      tanker = im;
      shadow = silhouette(im);
    });
    for (const n of [1, 2, 3]) loadImage(asset(`fx/drop-curtain-${n}.png`)).then((im) => alive && curtains.push(im));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ?capture: freeze the clock and expose a seek hook, for rendering the README/social media.
    const params = new URLSearchParams(window.location.search);
    const capture = params.has('capture');
    const bare = params.has('bare');
    if (capture) {
      (window as unknown as { __seek: (t: number) => void }).__seek = (t: number) => {
        if (t < demo.world.t) {
          demo = createDemo();
          painter = newPainter();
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
        painter = newPainter();
      }
      const { w, h } = fitCanvas(canvas);
      const { grid } = demo.world.scenario;
      // Wide screens: put the action (ignition at x~90 .. town edge at x~275) right of the headline.
      const wide = !bare && w > h * 1.1;
      const s = wide ? Math.max((w * 0.56) / 185, h / 200) : Math.max(w / grid.width, h / grid.height);
      const mw = grid.width * s;
      const mh = grid.height * s;
      const ox = Math.round(wide ? w * 0.42 - 90 * s : (w - mw) / 2);
      const oy = Math.round((h - mh) / 2);
      ctx.fillStyle = '#0b0f0c';
      ctx.fillRect(0, 0, w, h);
      const art = painter.paint(demo.world.t);
      const tk = demo.tanker;
      if (tanker && shadow && tk.visible) {
        const tw = tanker.width;
        const th = tanker.height;
        const x = Math.round(tk.x * PX);
        const y = Math.round(tk.y * PX);
        const rot = tk.heading + Math.PI / 2; // sprites are nose-up
        const sprite = (img: CanvasImageSource, dx: number, dy: number, iw: number, ih: number, alpha: number, ax = iw / 2, ay = ih / 2) => {
          art.save();
          art.translate(x + dx, y + dy);
          art.rotate(rot);
          art.globalAlpha = alpha;
          art.drawImage(img, -Math.round(ax), -Math.round(ay), iw, ih);
          art.restore();
        };
        sprite(shadow, 3 * PX, 4 * PX, tw, th, 0.3);
        if (tk.dropping && curtains.length) {
          const c = curtains[Math.floor(demo.world.t * 5) % curtains.length]!;
          sprite(c, 0, 0, c.width, c.height, 0.95, c.width / 2, -th * 0.1);
        }
        sprite(tanker, 0, 0, tw, th, 1);
      }
      painter.blit(ctx, ox, oy, mw, mh);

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
