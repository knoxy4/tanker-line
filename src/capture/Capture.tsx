/** Capture mode: territory capture against a live wildfire, 256x240 art pixels scaled by a whole number. */
import { useEffect, useRef, useState } from 'react';
import { CellState } from '../core/grid';
import { PixelTerrain } from '../render/pixelTerrain';
import { PX } from '../render/pixelPalette';
import { asset, loadImage, silhouette } from '../site/gridCanvas';
import { drawText, textWidth } from '../arcade/font';
import { createGame, LOSE_AT, MAP_H, MAP_W, press, TARGET, update, type Game, type Input } from './game';

const W = MAP_W * PX; // 256
const TOP = 9;
const H = MAP_H * PX + TOP * 2; // 242
const STEP = 1 / 60;
const HI_KEY = 'tanker-line-capture-hi';
const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];

class Layers {
  readonly terrain: PixelTerrain;
  private readonly tCanvas: HTMLCanvasElement;
  private readonly tCtx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly over: HTMLCanvasElement;
  private readonly oCtx: CanvasRenderingContext2D;
  private version = -1;

  constructor(readonly g: Game) {
    this.terrain = new PixelTerrain(g.grid, { townMask: g.townMask, retro: true });
    this.tCanvas = document.createElement('canvas');
    this.tCanvas.width = W;
    this.tCanvas.height = MAP_H * PX;
    this.tCtx = this.tCanvas.getContext('2d')!;
    this.img = new ImageData(this.terrain.pixels as Uint8ClampedArray<ArrayBuffer>, this.terrain.width, this.terrain.height);
    this.over = document.createElement('canvas');
    this.over.width = W;
    this.over.height = MAP_H * PX;
    this.oCtx = this.over.getContext('2d')!;
  }

  /** Unclaimed ground under smoke, a bright edge where claimed meets open ground. */
  private rebuild(): void {
    const { claim } = this.g;
    const o = this.oCtx;
    o.clearRect(0, 0, W, MAP_H * PX);
    o.fillStyle = 'rgba(20,16,22,0.5)';
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (claim[y * MAP_W + x] === 0) o.fillRect(x * PX, y * PX, PX, PX);
    o.fillStyle = '#ecc448';
    const open = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && claim[y * MAP_W + x] === 0;
    for (let y = 0; y < MAP_H; y++)
      for (let x = 0; x < MAP_W; x++) {
        if (claim[y * MAP_W + x] !== 1) continue;
        if (open(x, y - 1)) o.fillRect(x * PX, y * PX, PX, 1);
        if (open(x, y + 1)) o.fillRect(x * PX, y * PX + PX - 1, PX, 1);
        if (open(x - 1, y)) o.fillRect(x * PX, y * PX, 1, PX);
        if (open(x + 1, y)) o.fillRect(x * PX + PX - 1, y * PX, 1, PX);
      }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.terrain.paint(this.g.t);
    this.tCtx.putImageData(this.img, 0, 0);
    ctx.drawImage(this.tCanvas, 0, TOP);
    if (this.version !== this.g.claimVersion) {
      this.version = this.g.claimVersion;
      this.rebuild();
    }
    ctx.drawImage(this.over, 0, TOP);
  }
}

function centered(ctx: CanvasRenderingContext2D, text: string, y: number, color: string, s = 1) {
  drawText(ctx, text, Math.round((W - textWidth(text, s)) / 2), y, color, s);
}

interface Sprites {
  tanker: HTMLImageElement;
  shadow: HTMLCanvasElement;
}

function render(ctx: CanvasRenderingContext2D, g: Game, layers: Layers, sp: Sprites | null, facing: number) {
  ctx.fillStyle = '#0e0c10';
  ctx.fillRect(0, 0, W, H);
  layers.draw(ctx);

  // Open line: bright dashes over the retardant so it reads as "not safe yet".
  ctx.fillStyle = Math.floor(g.t * 8) % 2 ? '#f8aace' : '#ffffff';
  for (const i of g.path) ctx.fillRect((i % MAP_W) * PX + 1, TOP + Math.floor(i / MAP_W) * PX + 1, 2, 2);

  if (sp && g.phase !== 'OVER') {
    const cx = g.x * PX + PX / 2;
    const cy = TOP + g.y * PX + PX / 2;
    const draw = (img: CanvasImageSource, w: number, h: number, ox: number, oy: number, a: number) => {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(cx + ox, cy + oy);
      ctx.rotate((facing * Math.PI) / 2);
      ctx.drawImage(img, -(w >> 1), -(h >> 1));
      ctx.restore();
    };
    draw(sp.shadow, sp.tanker.width, sp.tanker.height, 4, 5, 0.35);
    if (g.flash <= 0 || Math.floor(g.flash * 12) % 2 === 0) draw(sp.tanker, sp.tanker.width, sp.tanker.height, 0, 0, 1);
  }
  if (g.lastClaim && g.lastClaim.t < 1 && g.lastClaim.frac > 0.001) {
    const txt = `+${(g.lastClaim.frac * 100).toFixed(1)}%`;
    drawText(ctx, txt, Math.min(W - textWidth(txt) - 2, Math.max(2, g.x * PX - 8)), TOP + g.y * PX - 10 - Math.round(g.lastClaim.t * 10), '#fff3a0');
  }

  // HUD
  ctx.fillStyle = '#141216';
  ctx.fillRect(0, 0, W, TOP);
  ctx.fillRect(0, H - TOP, W, TOP);
  const claimPct = Math.round(g.claimedFrac * 100);
  const firePct = Math.round(g.burnedFrac * 100);
  drawText(ctx, `CLAIM ${claimPct}/${Math.round(TARGET * 100)}%`, 2, 2, claimPct >= TARGET * 100 ? '#78e078' : '#ecc448');
  drawText(ctx, `FIRE ${firePct}/${Math.round(LOSE_AT * 100)}%`, 84, 2, firePct > LOSE_AT * 70 ? '#ec6024' : '#fca028');
  drawText(ctx, 'LIVES', 170, 2, '#f8f4e8');
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = k < g.lives ? '#34a8b0' : '#3a3640';
    ctx.fillRect(191 + k * 6, 2, 4, 5);
  }
  drawText(ctx, `L${g.level}`, W - 12, 2, '#f8f4e8');
  drawText(ctx, `SCORE ${String(g.score).padStart(6, '0')}`, 2, H - 7, '#f8f4e8');
  const hi = `HI ${String(Math.max(g.hiScore, g.score)).padStart(6, '0')}`;
  drawText(ctx, hi, 84, H - 7, '#ecc448');
  const a = Math.round((Math.atan2(g.wind.dy, g.wind.dx) / (Math.PI * 2)) * 8 + 8) % 8;
  const wind = `FIRE RUNS ${COMPASS[a]}${g.windShiftIn < 5 && Math.floor(g.t * 4) % 2 ? ' SHIFT!' : ''}`;
  drawText(ctx, wind, W - textWidth(wind) - 2, H - 7, g.windShiftIn < 5 ? '#ec6024' : '#78a8ff');

  const blink = Math.floor(g.phaseT * 2.5) % 2 === 0;
  if (g.phase === 'TITLE') {
    ctx.fillStyle = 'rgba(14,12,16,0.72)';
    ctx.fillRect(0, 34, W, 160);
    centered(ctx, 'TANKER LINE', 44, '#ecc448', 3);
    centered(ctx, 'CAPTURE', 66, '#fca028', 2);
    centered(ctx, 'FLY THE YELLOW EDGE OF YOUR GROUND', 88, '#f8f4e8');
    centered(ctx, 'HOLD SPACE TO LAY A LINE INTO THE OPEN', 98, '#f8f4e8');
    centered(ctx, 'CLOSE IT: POCKETS WITH NO FIRE ARE YOURS', 108, '#f8f4e8');
    centered(ctx, 'FIRE TOUCHING AN OPEN LINE BURNS IT', 122, '#fca028');
    centered(ctx, `CLAIM ${Math.round(TARGET * 100)}% BEFORE ${Math.round(LOSE_AT * 100)}% BURNS`, 132, '#78e078');
    centered(ctx, 'ARROWS / WASD   OR MOUSE + CLICK', 148, '#78a8ff');
    if (blink) centered(ctx, 'PRESS SPACE OR CLICK', 172, '#ffffff');
  } else if (g.phase === 'CLEAR') {
    ctx.fillStyle = 'rgba(14,12,16,0.75)';
    ctx.fillRect(0, 76, W, 90);
    centered(ctx, `LEVEL ${g.level} CLAIMED`, 88, '#78e078', 2);
    centered(ctx, `BURNED ${Math.round(g.burnedFrac * 100)}%   SCORE ${g.score}`, 112, '#f8f4e8');
    if (blink && g.phaseT > 1) centered(ctx, 'PRESS TO CONTINUE', 140, '#ffffff');
  } else if (g.phase === 'OVER') {
    ctx.fillStyle = 'rgba(14,12,16,0.75)';
    ctx.fillRect(0, 76, W, 90);
    centered(ctx, 'GAME OVER', 86, '#ec6024', 3);
    centered(ctx, g.lives <= 0 ? 'BURNED OVER' : `THE FIRE TOOK ${Math.round(g.burnedFrac * 100)}%`, 112, '#f8f4e8');
    centered(ctx, `SCORE ${g.score}`, 124, '#f8f4e8');
    if (blink && g.phaseT > 1.2) centered(ctx, 'PRESS TO TRY AGAIN', 146, '#ffffff');
  }
}

export function Capture() {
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
    const seed = Number(new URLSearchParams(window.location.search).get('seed')) || (Math.random() * 1e9) >>> 0;
    const g = createGame(seed, Number(localStorage.getItem(HI_KEY)) || 0);
    let layers = new Layers(g);
    let gridRef = g.grid;
    let sprites: Sprites | null = null;
    let alive = true;
    loadImage(asset('aircraft/tanker-mini.png')).then((im) => alive && (sprites = { tanker: im, shadow: silhouette(im) }));

    const held: number[] = []; // direction keys, most recent last
    const DIRS: Record<string, number> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
    const DROP = new Set([' ', 'z', 'Z', 'j', 'J', 'Enter']);
    let dropKey = false;
    let pointer: { x: number; y: number } | null = null;
    let pointerDown = false;
    let facing = 0;
    const kd = (e: KeyboardEvent) => {
      if (e.key in DIRS || e.key === ' ') e.preventDefault();
      if (e.key in DIRS) {
        const d = DIRS[e.key]!;
        if (!held.includes(d)) held.push(d);
        pointer = null;
      }
      if (DROP.has(e.key)) {
        if (!dropKey) press(g);
        dropKey = true;
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key in DIRS) {
        const d = DIRS[e.key]!;
        const k = held.indexOf(d);
        if (k >= 0) held.splice(k, 1);
      }
      if (DROP.has(e.key)) dropKey = false;
    };
    const toCell = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W / PX - 0.5, y: (((e.clientY - r.top) / r.height) * H - TOP) / PX - 0.5 };
    };
    const pm = (e: PointerEvent) => (pointer = toCell(e));
    const pd = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointer = toCell(e);
      pointerDown = true;
      press(g);
    };
    const pu = () => (pointerDown = false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    canvas.addEventListener('pointermove', pm);
    canvas.addEventListener('pointerdown', pd);
    canvas.addEventListener('pointerup', pu);
    canvas.addEventListener('pointercancel', pu);

    const input: Input = { dir: -1, drop: false };
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const frame = (now: number) => {
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      let dir = held.length ? held[held.length - 1]! : -1;
      if (dir < 0 && pointer) {
        const dx = pointer.x - g.x;
        const dy = pointer.y - g.y;
        if (Math.abs(dx) >= 0.6 || Math.abs(dy) >= 0.6) dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
      }
      input.dir = dir as Input['dir'];
      input.drop = dropKey || pointerDown;
      if (dir >= 0) facing = dir;
      while (acc >= STEP) {
        update(g, input, STEP);
        acc -= STEP;
      }
      if (g.grid !== gridRef) {
        gridRef = g.grid;
        layers = new Layers(g);
      }
      if (g.hiScore > (Number(localStorage.getItem(HI_KEY)) || 0)) localStorage.setItem(HI_KEY, String(g.hiScore));
      render(ctx, g, layers, sprites, facing);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    (window as unknown as { __capture: unknown }).__capture = { g, CellState };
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
        aria-label="Tanker Line capture: lay retardant lines to wall off ground the fire hasn't reached"
      />
    </div>
  );
}
