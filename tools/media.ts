/**
 * Renders README/landing-page media from the real sim: a scripted run on one seed with a few retardant
 * lines, written as PNG frames (+ an animated GIF when ffmpeg is on PATH). Tanker poses go to poses.json.
 *
 *   npm run media
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDemo, DEMO_SEED, stepDemo, WORLD_HZ, type World } from '../src/core';
import { paintGrid } from '../src/render/palette';
import { encodePng } from './png';

const SCALE = 3;
const FRAME_EVERY_S = 1;
const MAX_S = 300;
const OUT = join('out', 'media');

function upscale(src: Uint8Array, w: number, h: number, s: number): Uint8Array {
  const out = new Uint8Array(w * s * h * s * 4);
  for (let y = 0; y < h * s; y++) {
    for (let x = 0; x < w * s; x++) {
      const si = (((y / s) | 0) * w + ((x / s) | 0)) * 4;
      const di = (y * w * s + x) * 4;
      out[di] = src[si]!;
      out[di + 1] = src[si + 1]!;
      out[di + 2] = src[si + 2]!;
      out[di + 3] = 255;
    }
  }
  return out;
}

function frame(world: World, buf: Uint8Array): Buffer {
  const { grid, townMask, base } = world.scenario;
  paintGrid(grid, buf, { townMask, base });
  return encodePng(upscale(buf, grid.width, grid.height, SCALE), grid.width * SCALE, grid.height * SCALE);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'frames'), { recursive: true });

const demo = createDemo(DEMO_SEED);
const { world } = demo;
const { grid } = world.scenario;
const buf = new Uint8Array(grid.size * 4);
let n = 0;
let endFrames = 0;
const poses: { t: number; x: number; y: number; heading: number; dropping: boolean; visible: boolean }[] = [];
while (world.t < MAX_S && endFrames < 4) {
  if (world.tick % (FRAME_EVERY_S * WORLD_HZ) === 0) {
    writeFileSync(join(OUT, 'frames', `f${String(n++).padStart(4, '0')}.png`), frame(world, buf));
    poses.push({ t: world.t, ...demo.tanker });
    if (world.phase !== 'ACTIVE') endFrames++;
  }
  stepDemo(demo);
}
writeFileSync(join(OUT, 'poses.json'), JSON.stringify({ scale: SCALE, poses }));
writeFileSync(join(OUT, 'final.png'), frame(world, buf));
console.log(JSON.stringify({ seed: DEMO_SEED, frames: n, phase: world.phase, t: Math.round(world.t), stats: world.stats }));

try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '12', '-i', join(OUT, 'frames', 'f%04d.png'),
    '-vf', 'split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', join(OUT, 'fire.gif')]);
  console.log('wrote fire.gif');
} catch {
  console.log('ffmpeg not found: frames only');
}
