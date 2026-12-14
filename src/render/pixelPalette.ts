/**
 * The one shared pixel-art palette. Terrain ramps run dark -> light (5 steps); every sprite in
 * public/assets is quantized to these same colors by tools/art/bake.py (which reads this file).
 */
export type RGB = readonly [number, number, number];
export type Ramp = readonly RGB[];

/** Art pixels per fire-grid cell. 320x180 cells -> 1280x720 art pixels. */
export const PX = 4;

export const RAMPS = {
  rock: [[62, 58, 54], [90, 84, 76], [118, 110, 100], [148, 140, 128], [180, 172, 158]],
  grass: [[120, 98, 52], [158, 132, 66], [192, 166, 84], [218, 196, 112], [238, 222, 150]],
  brush: [[48, 56, 32], [74, 88, 44], [102, 118, 58], [134, 146, 78], [166, 172, 106]],
  timber: [[16, 34, 28], [26, 54, 40], [38, 76, 52], [56, 100, 64], [84, 128, 78]],
  road: [[36, 36, 40], [52, 52, 58], [70, 70, 76], [92, 92, 98], [118, 118, 122]],
  water: [[22, 46, 88], [32, 66, 118], [46, 92, 150], [74, 124, 180], [120, 168, 210]],
  char: [[14, 12, 12], [26, 22, 20], [40, 34, 30], [62, 54, 48], [96, 88, 80]],
  street: [[84, 80, 76], [108, 104, 98], [132, 126, 118], [156, 150, 140], [180, 174, 164]],
  fire: [[120, 20, 16], [190, 46, 20], [236, 96, 24], [252, 160, 40], [255, 220, 110], [255, 246, 200]],
  retardant: [[150, 34, 96], [200, 56, 128], [236, 104, 164], [248, 170, 206]],
  smoke: [[70, 68, 66], [110, 106, 102], [150, 146, 140], [190, 186, 180], [222, 220, 214]],
  /** Fictional tanker livery: slate teal + mustard. Never the real agency's white/red. */
  livery: [[24, 32, 58], [38, 72, 80], [58, 104, 110], [90, 140, 140], [176, 132, 36], [214, 170, 58], [238, 206, 110]],
  /** Arcade livery: same fictional scheme, pushed bright so the player reads over any ground. */
  retroLivery: [[30, 96, 120], [48, 150, 166], [96, 200, 204], [170, 236, 228], [200, 150, 30], [246, 196, 52], [255, 236, 130]],
  roofTerracotta: [[110, 52, 38], [150, 76, 54], [184, 104, 72]],
  roofSlate: [[64, 70, 84], [90, 98, 114], [122, 130, 146]],
  roofSand: [[138, 112, 80], [174, 146, 106], [206, 180, 136]],
  roofMoss: [[70, 82, 62], [96, 110, 84], [126, 140, 108]],
  roofClay: [[126, 88, 64], [160, 118, 88], [192, 150, 112]],
  ui: [[20, 18, 22], [236, 196, 72], [250, 248, 240]],
} as const satisfies Record<string, Ramp>;

export const OUTLINE: RGB = RAMPS.ui[0];
export const BASE_RING: RGB = RAMPS.ui[1];
export const ROOFS: readonly Ramp[] = [RAMPS.roofTerracotta, RAMPS.roofSlate, RAMPS.roofSand, RAMPS.roofMoss, RAMPS.roofClay];
