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
import { PX } from '../src/render/pixelPalette';
import { PixelTerrain } from '../src/render/pixelTerrain';
import { encodePng } from './png';

const FRAME_EVERY_S = 1;
const MAX_S = 300;
const OUT = join('out', 'media');

function frame(terrain: PixelTerrain, world: World): Buffer {
  return encodePng(new Uint8Array(terrain.paint(world.t).buffer), terrain.width, terrain.height);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'frames'), { recursive: true });

const demo = createDemo(DEMO_SEED);
const { world } = demo;
const { grid } = world.scenario;
const terrain = new PixelTerrain(grid, { townMask: world.scenario.townMask, base: world.scenario.base });
let n = 0;
let endFrames = 0;
const poses: { t: number; x: number; y: number; heading: number; dropping: boolean; visible: boolean }[] = [];
while (world.t < MAX_S && endFrames < 4) {
  if (world.tick % (FRAME_EVERY_S * WORLD_HZ) === 0) {
    writeFileSync(join(OUT, 'frames', `f${String(n++).padStart(4, '0')}.png`), frame(terrain, world));
    poses.push({ t: world.t, ...demo.tanker });
    if (world.phase !== 'ACTIVE') endFrames++;
  }
  stepDemo(demo);
}
writeFileSync(join(OUT, 'poses.json'), JSON.stringify({ scale: PX, poses }));
writeFileSync(join(OUT, 'final.png'), frame(terrain, world));
console.log(JSON.stringify({ seed: DEMO_SEED, frames: n, phase: world.phase, t: Math.round(world.t), stats: world.stats }));

try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '12', '-i', join(OUT, 'frames', 'f%04d.png'),
    '-vf', 'crop=800:450:320:40,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', join(OUT, 'fire.gif')]);
  console.log('wrote fire.gif');
} catch {
  console.log('ffmpeg not found: frames only');
}
