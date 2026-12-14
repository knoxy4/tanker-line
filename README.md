<p align="center">
  <a href="https://knoxy4.github.io/tanker-line/"><img src="docs/media/banner.png" alt="Tanker Line: read the fire, lay the line before the wind turns" width="100%"></a>
</p>

<p align="center">
  <a href="https://knoxy4.github.io/tanker-line/"><b>▶ Live page + playable sandbox</b></a>
  &nbsp;·&nbsp;
  <a href="https://knoxy4.github.io/tanker-line/arcade/"><b>▶ Arcade mode</b></a>
  &nbsp;·&nbsp;
  <a href="https://knoxy4.github.io/tanker-line/capture/"><b>▶ Capture mode</b></a>
  &nbsp;·&nbsp;
  <a href="docs/BUILD_PLAN.md">Build plan</a>
  &nbsp;·&nbsp;
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <img alt="status" src="https://img.shields.io/badge/status-M1%20in%20progress-ff7a1a?style=flat-square">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3fb950?style=flat-square">
  <img alt="pixi" src="https://img.shields.io/badge/PixiJS-v8-e44084?style=flat-square">
  <img alt="react" src="https://img.shields.io/badge/React-19-58c4dc?style=flat-square">
  <img alt="ts" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square">
  <a href="https://github.com/knoxy4/tanker-line/actions/workflows/pages.yml"><img alt="deploy" src="https://img.shields.io/github/actions/workflow/status/knoxy4/tanker-line/pages.yml?branch=main&label=deploy&style=flat-square"></a>
</p>

---

**Tanker Line** is a top-down aerial wildfire-fighting game for the browser. You fly a retardant tanker,
but the plane is only how you get there. **The game is reading the fire.**

> You're the tanker pilot who saves the town by guessing where the fire goes next and laying retardant
> there before the wind turns.

<p align="center">
  <img src="docs/media/fire.gif" alt="The real simulation: the tanker lays a retardant line, it holds, the wind shifts and the fire wraps around it toward the town" width="640">
  <br>
  <sub><b>Not a mock-up.</b> This is the actual fire sim on seed 1, rendered by the landing page. The first line holds.
  Then the wind shifts at T+2:00 and the fire turns north, around it, toward the town.</sub>
</p>

## The bet

|   |   |
|---|---|
| <img src="public/assets/fx/ember-glow.png" width="48"> | **A fire starts upwind of a town.** It spreads cell by cell. Grass races and burns out. Timber crawls and burns long. Uphill runs fast. |
| <img src="public/assets/aircraft/tanker.png" width="48"> | **Fly out and drop.** Retardant goes *ahead* of the fire to pre-treat fuel, and it lasts. It isn't a bullet you shoot at flames. |
| <img src="public/assets/markers/base.png" width="48"> | **Every load is a round trip.** Payload is finite and the base is far away, so each drop is a bet on where the fire *will* be. |
| <img src="public/assets/markers/wind-arrow.png" width="48"> | **The wind shifts.** You get fifteen seconds of warning. Did you pinch the flank it was running at, or the one it's about to turn to? |
| <img src="public/assets/markers/town.png" width="48"> | **Save the town.** *Contained:* 20 s with no new ignitions. *Lost:* a quarter of the town has burned. |

**Speed is coverage.** Fly slow and you lay a short, thick line that holds in timber, close to stall with
wide turns. Fly fast and you lay a long, thin line that only holds in grass. Coverage = flow ÷ ground speed.

## Try it

The [live page](https://knoxy4.github.io/tanker-line/) runs the sim in your browser. It has a
**mouse-tanker sandbox**: drag to lay retardant with one load and a 12-second reload, and try to box the
fire before the wind shifts. That's the M1 play test, so the numbers are deliberately untuned.

## The fire model

A 320 × 180 grid. Ten times a second, every burning cell tries to ignite its eight neighbours:

```
p = base(fuel) × wind(direction, speed) × slope(uphill) × (1 − block(retardant, fuel))
```

- **Deterministic.** A seeded RNG, a fixed timestep and no wall clock: the same seed gives the same fire,
  every time. That buys replays, exact tests, and a bot that can play 100 seeds to tune the numbers.
- **Fuel-aware retardant.** Thin coverage stops grass and fails in timber.
- **Legible by design.** Fresh ignitions glow hottest, so you can see the head. Retardant is drawn as a
  hatch, not a tint, so it never reads as fire, even for colourblind players.
- Every knob lives in one place: `FIRE_TUNING` in [`src/core/grid.ts`](src/core/grid.ts).

## Art

<img src="docs/media/sprites.png" alt="Sprite sheet: tanker, drop curtains, embers, smoke, base, town and wind-arrow markers" width="100%">

A generic twin-turboprop tanker, drop curtains, embers, smoke and map markers. No real agency markings,
liveries or manufacturer branding. See [`public/assets`](public/assets/README.md).

## Stack and layout

React 19 · TypeScript (strict) · Vite · Tailwind v4 · Zustand 5 · PixiJS v8 · Vitest

```
src/core/     the pure, deterministic sim. No pixi/react/DOM, no Math.random, no Date.now: lint enforces it (and a test proves the lint fires)
src/render/   rendering. Pixi mount + the pixel terrain and palette shared by every renderer
src/ui/       React HUD + a tiny Zustand store (HUD snapshot only)
src/app/      the fixed-step loop (Prompt 3)
src/site/     the landing page, hero sim and sandbox
src/arcade/   arcade mode: retro top scroller, fire as the enemy
src/capture/  capture mode: territory capture, wall the fire off with lines
tools/        headless runner and media renderer (no browser)
docs/         build plan, phased agent prompts, parked ideas, research
```

## Run it

Requires Node 22+.

```bash
npm install
npm run dev                         # landing page at /, the game scaffold at /play/
npm test                            # fire model, determinism, drop stamping, lint boundary
npm run lint && npm run build

npm run headless -- --seed 1        # one unsuppressed fire, PNG + ASCII snapshots to ./out
npm run headless -- --seeds 1..50   # outcome distribution across seeds
npm run media                       # frames + GIF of the scripted demo run
```

## Roadmap

From [`docs/AGENT_PROMPTS.md`](docs/AGENT_PROMPTS.md):

- [x] **Scaffold**: Pixi v8 + React 19, a StrictMode-safe mount, a lint wall around the sim core
- [x] **Fire core**: a seeded, headless cellular fire with wind, slope and retardant, under test
- [ ] **Mouse-tanker test**: Pixi grid renderer + drag-to-drop. **The gate: is it fun?** (A preview is live on the page.)
- [ ] **Aircraft**: arcade fixed-wing flight, drops, reloads, a bot, replays
- [ ] **Run arc**: title, score screen, capped embers and smoke

Ideas that wait for M1 to prove fun are in [`docs/PARKED.md`](docs/PARKED.md): helicopters and water,
an air-tactical commander mode, spotting, ground crews, big maps.

## Not affiliated

A work of fiction. Not affiliated with, endorsed by, or depicting any real fire agency, aircraft
manufacturer or airframe. Art is AI-generated and carries no real markings.

## License

[MIT](LICENSE) · KNX & SPC
