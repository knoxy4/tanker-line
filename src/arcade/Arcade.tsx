/** Arcade mode: retro top scroller. Renders at 240x320 art pixels, scaled up by a whole number. */
import { useEffect, useRef, useState } from 'react';
import { CellState } from '../core/grid';
import { PixelTerrain } from '../render/pixelTerrain';
import { PX } from '../render/pixelPalette';
import { asset, loadImage, silhouette } from '../site/gridCanvas';
import { drawText, textWidth } from './font';
import { createGame, HULL_MAX, press, TANK_MAX, update, type Game, type Input } from './game';
import { VIEW_H, VIEW_W } from './level';

const W = VIEW_W * PX; // 240
const H = VIEW_H * PX; // 320
const STEP = 1 / 60;
const HI_KEY = 'tanker-line-arcade-hi';

interface Sprites {
  tanker: HTMLImageElement;
  shadow: HTMLCanvasElement;
  curtains: HTMLImageElement[];
  whirl: HTMLImageElement;
  fireball: HTMLImageElement;
  puff: HTMLImageElement;
  steam: HTMLImageElement;
}

async function loadSprites(): Promise<Sprites> {
  const [tanker, c1, c2, c3, whirl, fireball, puff, steam] = await Promise.all(
    ['aircraft/tanker-retro.png', 'fx/drop-curtain-1.png', 'fx/drop-curtain-2.png', 'fx/drop-curtain-3.png', 'fx/whirl.png', 'fx/fireball.png', 'fx/smoke-dark.png', 'fx/smoke-puff.png'].map((p) =>
      loadImage(asset(p)),
    ),
  );
  return { tanker: tanker!, shadow: silhouette(tanker!), curtains: [c1!, c2!, c3!], whirl: whirl!, fireball: fireball!, puff: puff!, steam: steam! };
}

class TerrainView {
  readonly terrain: PixelTerrain;
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  constructor(game: Game) {
    const { grid, townMask } = game.level;
    this.terrain = new PixelTerrain(grid, { townMask, retro: true });
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.terrain.width;
    this.canvas.height = this.terrain.height;
    this.ctx = this.canvas.getContext('2d')!;
    this.img = new ImageData(this.terrain.pixels as Uint8ClampedArray<ArrayBuffer>, this.terrain.width, this.terrain.height);
  }
  draw(ctx: CanvasRenderingContext2D, t: number, camY: number) {
    this.terrain.paint(t);
    const sy = Math.round(camY * PX);
    this.ctx.putImageData(this.img, 0, 0, 0, sy, W, Math.min(H, this.terrain.height - sy));
    ctx.drawImage(this.canvas, 0, sy, W, H, 0, 0, W, H);
  }
}

function centered(ctx: CanvasRenderingContext2D, text: string, y: number, color: string, s = 1) {
  drawText(ctx, text, Math.round((W - textWidth(text, s)) / 2), y, color, s);
}

function render(ctx: CanvasRenderingContext2D, g: Game, view: TerrainView, sp: Sprites | null) {
  view.draw(ctx, g.t, g.camY);
  const sx = (x: number) => Math.round(x * PX);
  const sy = (y: number) => Math.round((y - g.camY) * PX);
  if (!sp) return;

  for (const w of g.whirls) {
    const k = Math.floor(w.spin * 10) % 4;
    ctx.save();
    ctx.translate(sx(w.x), sy(w.y));
    ctx.rotate((k * Math.PI) / 2);
    ctx.drawImage(sp.whirl, -Math.floor(sp.whirl.width / 2), -Math.floor(sp.whirl.height / 2));
    ctx.restore();
  }
  for (const p of g.puffs) {
    const img = p.kind === 'steam' ? sp.steam : sp.puff;
    ctx.globalAlpha = p.t < 0.4 ? 1 : p.t < 0.6 ? 0.6 : 0.3;
    ctx.drawImage(img, sx(p.x) - (img.width >> 1), sy(p.y) - (img.height >> 1) - Math.round(p.t * 10));
    ctx.globalAlpha = 1;
  }

  // Player: shadow, curtain, aircraft (blinks while invulnerable).
  if (g.phase !== 'OVER') {
    const x = sx(g.px) - (sp.tanker.width >> 1);
    const y = Math.round(g.py * PX) - (sp.tanker.height >> 1);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(sp.shadow, x + 8, y + 12);
    ctx.globalAlpha = 1;
    if (g.dropping) {
      const c = sp.curtains[Math.floor(g.t * 12) % 3]!;
      ctx.drawImage(c, sx(g.px) - (c.width >> 1), y + (sp.tanker.height >> 1) - 2);
    }
    if (g.scooping && Math.floor(g.t * 16) % 2 === 0) {
      ctx.fillStyle = '#e8f4ff';
      for (let k = -1; k <= 1; k++) ctx.fillRect(sx(g.px) + k * 6, y + sp.tanker.height - 4 + ((k + 1) & 1) * 2, 2, 2);
    }
    if (g.invuln <= 0 || Math.floor(g.invuln * 12) % 2 === 0) ctx.drawImage(sp.tanker, x, y);
  }

  for (const e of g.embers) {
    const f = sp.fireball;
    ctx.drawImage(f, sx(e.x) - (f.width >> 1), sy(e.y) - (f.height >> 1));
  }
  for (const p of g.popups) drawText(ctx, p.text, sx(p.x) - (textWidth(p.text) >> 1), sy(p.y) - 6 - Math.round(p.t * 12), '#fff3a0');

  // HUD
  ctx.fillStyle = 'rgba(14,12,16,0.72)';
  ctx.fillRect(0, 0, W, 9);
  drawText(ctx, `SCORE ${String(g.score).padStart(6, '0')}`, 2, 2, '#f8f4e8');
  const hi = `HI ${String(Math.max(g.hiScore, g.score)).padStart(6, '0')}`;
  drawText(ctx, hi, W - textWidth(hi) - 2, 2, '#ecc448');
  ctx.fillStyle = 'rgba(14,12,16,0.72)';
  ctx.fillRect(0, H - 9, W, 9);
  drawText(ctx, 'TANK', 2, H - 7, g.scooping ? '#78a8ff' : '#f8f4e8');
  ctx.fillStyle = '#3a3640';
  ctx.fillRect(19, H - 7, 50, 5);
  ctx.fillStyle = g.tank < 20 ? '#ec6824' : '#ec68a4';
  ctx.fillRect(19, H - 7, Math.round((50 * g.tank) / TANK_MAX), 5);
  drawText(ctx, 'HULL', 76, H - 7, '#f8f4e8');
  for (let k = 0; k < HULL_MAX; k++) {
    ctx.fillStyle = k < g.hull ? '#34a8b0' : '#3a3640';
    ctx.fillRect(93 + k * 7, H - 7, 5, 5);
  }
  if (g.heat > 0.05) {
    drawText(ctx, 'HEAT', 118, H - 7, '#fca028');
    ctx.fillStyle = '#3a3640';
    ctx.fillRect(135, H - 7, 30, 5);
    ctx.fillStyle = '#ec6024';
    ctx.fillRect(135, H - 7, Math.round(30 * Math.min(1, g.heat)), 5);
  }
  const prog = 1 - g.camY / (g.level.grid.height - VIEW_H);
  drawText(ctx, `L${g.level.number}`, W - 34, H - 7, '#f8f4e8');
  ctx.fillStyle = '#3a3640';
  ctx.fillRect(W - 24, H - 7, 22, 5);
  ctx.fillStyle = '#ecc448';
  ctx.fillRect(W - 24, H - 7, Math.round(22 * prog), 5);

  const blink = Math.floor(g.phaseT * 2.5) % 2 === 0;
  if (g.phase === 'TITLE') {
    ctx.fillStyle = 'rgba(14,12,16,0.55)';
    ctx.fillRect(0, 40, W, 150);
    centered(ctx, 'TANKER LINE', 54, '#ecc448', 3);
    centered(ctx, 'THE FIRE IS THE ENEMY', 82, '#fca028');
    centered(ctx, 'MOVE   ARROWS / WASD / MOUSE', 104, '#f8f4e8');
    centered(ctx, 'DROP   HOLD SPACE OR CLICK', 114, '#f8f4e8');
    centered(ctx, 'SCOOP  FLY OVER WATER', 124, '#78a8ff');
    centered(ctx, 'DOUSE FIRE WHIRLS - DODGE EMBERS', 138, '#f8f4e8');
    centered(ctx, 'SAVE THE HOUSES', 148, '#f8f4e8');
    if (blink) centered(ctx, 'PRESS SPACE OR CLICK', 170, '#ffffff');
  } else if (g.phase === 'CLEAR') {
    ctx.fillStyle = 'rgba(14,12,16,0.7)';
    ctx.fillRect(0, 90, W, 110);
    centered(ctx, `LEVEL ${g.level.number} CLEAR`, 102, '#ecc448', 2);
    centered(ctx, `FIRE CELLS DOUSED ${g.stats.knocked}`, 126, '#f8f4e8');
    centered(ctx, `WHIRLS ${g.stats.whirls}   HOUSES SAVED ${g.stats.saved} LOST ${g.stats.lost}`, 138, '#f8f4e8');
    centered(ctx, `HULL BONUS ${500 * g.hull}`, 150, '#f8f4e8');
    if (blink && g.phaseT > 1) centered(ctx, 'PRESS TO CONTINUE', 176, '#ffffff');
  } else if (g.phase === 'OVER') {
    ctx.fillStyle = 'rgba(14,12,16,0.7)';
    ctx.fillRect(0, 110, W, 80);
    centered(ctx, 'GAME OVER', 122, '#ec6024', 3);
    centered(ctx, `SCORE ${g.score}`, 150, '#f8f4e8');
    if (blink && g.phaseT > 1.2) centered(ctx, 'PRESS TO TRY AGAIN', 170, '#ffffff');
  }
}

export function Arcade() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(2);

  useEffect(() => {
    const fit = () => setScale(Math.max(1, Math.floor(Math.min(window.innerWidth / W, (window.innerHeight - 8) / H))));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const params = new URLSearchParams(window.location.search);
    const seed = Number(params.get('seed')) || (Math.random() * 1e9) >>> 0;
    const g = createGame(seed, Number(localStorage.getItem(HI_KEY)) || 0);
    let view = new TerrainView(g);
    let levelRef = g.level;
    let sprites: Sprites | null = null;
    let alive = true;
    loadSprites().then((s) => alive && (sprites = s));

    const keys = new Set<string>();
    const input: Input = { dx: 0, dy: 0, target: null, drop: false };
    let pointerDrop = false;
    const DROP_KEYS = new Set([' ', 'z', 'Z', 'j', 'J', 'Enter']);
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (down) {
        if (!keys.has(e.key) && DROP_KEYS.has(e.key)) press(g);
        keys.add(e.key);
        input.target = null;
      } else keys.delete(e.key);
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    const toView = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * VIEW_W, y: ((e.clientY - r.top) / r.height) * VIEW_H };
    };
    const pm = (e: PointerEvent) => (input.target = toView(e));
    const pd = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      input.target = toView(e);
      pointerDrop = true;
      press(g);
    };
    const pu = () => (pointerDrop = false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    canvas.addEventListener('pointermove', pm);
    canvas.addEventListener('pointerdown', pd);
    canvas.addEventListener('pointerup', pu);
    canvas.addEventListener('pointercancel', pu);

    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const frame = (now: number) => {
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      const k = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
      input.dx = k('ArrowRight', 'd') - k('ArrowLeft', 'a');
      input.dy = k('ArrowDown', 's') - k('ArrowUp', 'w');
      input.drop = pointerDrop || [...DROP_KEYS].some((d) => keys.has(d));
      while (acc >= STEP) {
        update(g, input, STEP);
        acc -= STEP;
      }
      if (g.level !== levelRef) {
        levelRef = g.level;
        view = new TerrainView(g);
      }
      if (g.hiScore > (Number(localStorage.getItem(HI_KEY)) || 0)) localStorage.setItem(HI_KEY, String(g.hiScore));
      render(ctx, g, view, sprites);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // Headless hooks for screenshots and tests.
    (window as unknown as { __arcade: unknown }).__arcade = { g, CellState };
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      canvas.removeEventListener('pointermove', pm);
      canvas.removeEventListener('pointerdown', pd);
      canvas.removeEventListener('pointerup', pu);
      canvas.removeEventListener('pointercancel', pu);
    };
  }, []);

  return (
    <div className="grid h-screen w-screen place-items-center overflow-hidden bg-[#0e0c10]">
      <canvas
        ref={ref}
        width={W}
        height={H}
        style={{ width: W * scale, height: H * scale, imageRendering: 'pixelated', touchAction: 'none' }}
        className="cursor-crosshair"
        aria-label="Tanker Line arcade: fly up the map, drop retardant on fires and fire whirls, scoop water from lakes"
      />
    </div>
  );
}
