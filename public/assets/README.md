# Art assets (pixel art)

Generated locally with FLUX 3 Image Klein, then baked by `tools/art/bake.py`: downscaled, snapped to
the one shared palette in `src/render/pixelPalette.ts`, alpha made hard, 1 px outline added. The
source renders and their seeds are listed in `tools/art/sources.json`. No text, logos, agency
markings or manufacturer branding. Keep it that way: see the legal note in `docs/BUILD_PLAN.md` §8.

Scale: the 320x180 fire grid renders at **4 art pixels per cell**, a 1280x720 frame. Draw sprites in
art pixels and scale the whole frame with nearest-neighbour.

| Path | What | Size |
|---|---|---|
| `aircraft/tanker.png` | Fictional twin-engine tanker, top-down, nose up. Slate teal + mustard livery | 72 px span |
| `aircraft/tanker-retro.png` | Arcade tanker: same render, brighter fictional livery | 40 px span |
| `aircraft/tanker-mini.png` | Capture-mode tanker | 20 px span |
| `fx/whirl.png` | Arcade enemy: fire whirl from above (rotate in 90° steps to spin) | 28 px |
| `fx/fireball.png` | Arcade enemy shot: ember ball, flames trail up | 9 px |
| `fx/drop-curtain-{1,2,3}.png` | Retardant spray seen from above, narrow end at the aircraft (draw behind it) | 28 px wide |
| `fx/ember-{glow,spark,streak,leaf}.png` | Ember particles, hand-pixeled | 1–5 px |
| `fx/smoke-{puff,billow,haze,dark}.png` | Smoke puffs | 24 px |
| `markers/town.png` | Town marker | 40 px |
| `markers/base.png` | Reload base marker | 40 px |
| `markers/wind-arrow.png` | Wind arrow, points up (rotate in code), hand-pixeled | 10x13 |
| `tiles/*.png` | Previews of the 128 px terrain tiles. The game reads the baked level maps in `src/render/tiles.gen.ts` | 128 px |

Rebuild after changing the palette or picking new renders:

    python tools/art/bake.py --src <folder with the renders>
