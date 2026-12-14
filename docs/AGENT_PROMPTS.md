# TANKER LINE — Agent Prompts

**v0.1.0 · 2026-09-15 · KNX & SPC** · companion to `BUILD_PLAN.md`

Run these one at a time. Don't start the next prompt until the current one passes its gate. Each prompt
ends with **DONE WHEN** (the agent proves it) and **DO NOT** (the rails).

Version pins, checked on npm 2026-09-15:

- `pixi.js` 8.20.x (the v8 API: async `init`, `BufferImageSource`, `ParticleContainer`/`Particle`)
- `react` / `react-dom` 19
- `zustand` 5
- `tailwindcss` 4.x via `@tailwindcss/vite`
- Vite and TypeScript: current

Put this paragraph at the top of every prompt:

> Context: read BUILD_PLAN.md first; it is the spec. `src/core/` is pure TypeScript with zero imports from
> pixi.js, react, or DOM APIs, and it must stay deterministic (seeded PRNG, fixed timestep, no Math.random,
> no Date.now, no performance.now). Verify any library API against the installed package's .d.ts before
> using it — do not write from memory.

---

## Prompt 1 — Scaffold + boundaries

```
Scaffold a Vite + React 19 + TypeScript (strict) app with Tailwind v4 via @tailwindcss/vite (no
tailwind.config.js), Zustand 5, pixi.js v8, and Vitest.

Create the folder layout from BUILD_PLAN.md §4 with empty, typed module stubs.

Add an ESLint no-restricted-imports rule: files under src/core/** may not import pixi.js, react,
react-dom, zustand, or anything under src/render or src/ui.

Implement src/render/mountPixi.ts: an async mount(hostEl) that creates a PixiJS v8 Application,
awaits app.init({ resizeTo: hostEl, antialias: false, background: '#0b0f0c' }), and appends
app.canvas. Return a dispose() that is safe under React 19 StrictMode double-mount: if dispose runs
before init resolves, set a cancelled flag and destroy the app once init finishes; never call destroy twice.

App.tsx: a full-viewport host div (z-0) for Pixi, plus an absolutely positioned HUD overlay (z-10,
pointer-events-none except interactive children) with placeholder readouts: PAYLOAD, AIRSPEED,
WIND, BURNED %, TIMER.

src/ui/store.ts: a Zustand 5 store holding only a HudSnapshot { payload, airspeed, windDeg, windKts,
burnedPct, timeSec, phase } and a setSnapshot(s) action. Components select individual fields.

DONE WHEN: `npm run dev` shows a dark canvas with the HUD on top in StrictMode with zero console
errors after 3 hot reloads; `npm run lint` passes; `npx vitest run` passes (one trivial test);
deliberately importing pixi.js inside src/core fails lint (show it, then revert).

DO NOT: add bitECS, @pixi/react, @pixi/particle-emitter, a router, or any game logic.
```

## Prompt 2 — Fire core, headless

```
Implement the headless fire simulation in src/core per BUILD_PLAN.md §3 "Fire model".

- rng.ts: seeded sfc32 (or mulberry32) with next() in [0,1) and a fork(label) helper so subsystems draw
  independent streams.
- grid.ts: struct-of-arrays on typed arrays, width×height cells: fuel (Uint8), load (Float32),
  state (Uint8: 0 unburned, 1 burning, 2 burned), burnTimer (Float32), retardant (Float32 0..1),
  elevation (Float32). Double-buffer the state so the update order doesn't bias spread.
  step(grid, wind, rng, dt): each burning cell attempts to ignite its 8 neighbors with
  p = base(fuel) × windFactor × slopeFactor × (1 − block(retardant, fuel)), scaled by dt.
  Retardant decays slowly each step. Burning cells burn down burnTimer then become burned.
  All tuning constants live in one exported FIRE_TUNING object.
- scenario.ts: a deterministic 320×180 test map from a seed: grass/brush/timber patches, a road and a
  river as nonburnable lines, a ridge heightmap, a TOWN rectangle, a BASE circle at one edge, an
  ignition point upwind of town, and a wind schedule (initial vector, shift at t=120s).
- world.ts: World { grid, wind, t, tick, stats } with step(fixedDt). Track newIgnitionsThisTick,
  burnedCells, townCellsBurned, and lastIgnitionT. Phase = CONTAINED when t − lastIgnitionT ≥ 20s,
  LOST when townCellsBurned/townCells ≥ TOWN_LOSS_FRAC, else ACTIVE.
- tools/headless.ts (run with tsx): simulate a seed with NO suppression to completion, print the phase
  and stats as JSON, and write an ASCII or PNG snapshot every 30s of sim time to ./out/.

Vitest:
- same seed ⇒ identical grid hash after 3000 ticks
- different seed ⇒ different hash
- a nonburnable 3-cell-wide line stops fire in grass
- fire spreads measurably faster downwind than upwind (compare burned-cell extents)
- fire runs faster uphill than downhill
- full retardant coverage blocks grass; the same coverage in timber lets some ignitions through

DONE WHEN: all tests pass; the headless snapshots show an elongated head downwind that bends after the
t=120s shift; an unsuppressed run on seed 1 ends LOST.

DO NOT: import anything outside src/core; use Math.random; add spotting/embers (parked).
```

## Prompt 3 — Grid renderer + MOUSE-TANKER TEST (the gate)

```
Render the core grid and add a mouse-painted retardant tool to play-test the fire before any aircraft exists.

- src/render/gridTexture.ts: allocate one Uint8Array(width*height*4) and wrap it with pixi.js v8
  BufferImageSource ({ resource, width, height }) → new Texture({ source }). After each sim tick,
  rewrite the RGBA buffer from grid state through a palette (fuel type base colors; burning cells
  shaded by burnTimer, hotter at the head; burned = char; retardant = red tint scaled by coverage;
  town and base outlined) and call source.update(). Use nearest-neighbor scaling so each cell is
  crisp. Zero allocations per tick.
- src/app/loop.ts: fixed-step accumulator on app.ticker. World tick is 60 Hz (the aircraft needs it
  later), and the fire grid steps every 6th world tick (10 Hz). Clamp to at most 8 world ticks per frame.
  Render every frame, and push a rounded HudSnapshot to Zustand at most 10×/s (skip when unchanged).
  Update world.ts so step() runs at the fixed world dt and gates grid.step internally.
- A wind arrow in the HUD, plus a "WIND SHIFT IN 15s" warning driven by the scenario schedule.
- A mouse tanker (a dev tool, behind ?mode=mouse): click-drag paints a retardant stroke into the grid via
  src/core/drop.ts stampSegment(grid, x0,y0,x1,y1, width, coverage). Each stroke spends from a
  payload budget; the payload refills only after a 12s cooldown. Coverage = constant flow / drag speed,
  so fast drags lay thin lines.
- A phase banner: CONTAINED / LOST, with stats and a restart button (same seed / new seed).

DONE WHEN: the game runs at a steady 60 fps with the full grid on a mid-range laptop profile (Chrome
DevTools 4× CPU throttle, still ≥ 50 fps); a Performance recording of 30s shows no sawtooth heap growth
from the loop; stampSegment has unit tests (rasterizes the expected cells; coverage scales with speed).

THEN STOP. The human plays 10 runs and answers: is boxing the fire with a limited budget tense, and
are line failures readable? If no, tune FIRE_TUNING / the payload before Prompt 4.
```

## Prompt 4 — Aircraft, drops, reload

```
Replace the mouse tanker with an arcade fixed-wing aircraft per BUILD_PLAN.md §3 "Flight model".

- src/core/aircraft.ts: state { x, y, heading, speed, payload, doorsOpen }. W/S adjust throttle within
  [STALL_SPEED, MAX_SPEED]; A/D bank with a max turn rate that tightens as speed drops. No reverse, no
  hover, no strafing. Leaving the map edge = forced turn-back. Inputs come in as a plain
  { throttle, bank, drop } struct sampled per fixed step (the core never touches the keyboard).
- Drop: while drop is held and payload > 0, release a constant flow per step; each step stamps the segment
  from the previous to the current position with coverage = FLOW / speed. A short stamp delay
  (retardant falling) is allowed but must be deterministic.
- Reload: inside the BASE circle below RELOAD_SPEED, payload refills over RELOAD_SECONDS.
- src/render/aircraftView.ts: one sprite (placeholder triangle is fine), a heading-aligned shadow, and a
  drop curtain effect drawn from a fixed pool of 8 short-lived Graphics/Sprite slots (recycled, never
  destroyed).
- A keyboard adapter in src/app maps keys to the input struct.
- A headless bot in tools/headless.ts: flies waypoints to a line offset N cells ahead of the fire head
  (downwind), drops, returns to base, and repeats. Run seeds 1..100 and print the win rate, mean area
  burned, and mean loads used.
- A replay: record the per-step input struct; replaying a seed plus inputs reproduces the identical
  final grid hash (add a Vitest).

DONE WHEN: flying and dropping feels controllable; the bot win rate lands between 20% and 80% (if it's
0% or 100%, report it and propose tuning changes instead of hiding it); the replay test passes.

DO NOT: add a camera, minimap, fuel gauge, water drops, helicopters, or bitECS.
```

## Prompt 5 — Run arc, FX, polish pass

```
Close the M1 loop and add capped cosmetic FX.

- A title → run → score flow. Score screen: town cells saved, area burned, gallons used, time to
  containment, and seed (with copy button).
- src/render/fx.ts: a pixi.js v8 ParticleContainer with dynamicProperties { position: true, color: true }
  and everything else false. color carries tint and alpha. Valid keys in 8.15's .d.ts are vertex,
  position, rotation, uvs, and color; there is no `scale` key, so check the installed version. Preallocate MAX_PARTICLES (start at 3000) Particle objects into a free-list. Each render
  frame, emit embers/smoke only from a sampled subset of currently burning cells (cap emissions per
  frame), drift smoke with the wind, and return particles to the free-list on expiry. No particle ever
  carries sim state. No new objects in the frame loop.
- Audio hooks (stubs only): drop, reload, wind-shift warning, contained, lost.
- A settings toggle: FX low/high (MAX_PARTICLES 1000/3000).

DONE WHEN: a full run plays start to score screen with no console errors; a 3-minute Performance
recording at FX high shows no GC sawtooth attributable to fx.ts or loop.ts; the headless bot suite
still passes (FX must not touch core).

DO NOT: add new scenarios, aircraft, or mechanics. Anything new goes to PARKED.md.
```

---

## Running checklist

- [ ] Prompt 1: scaffold, lint boundary, StrictMode-safe Pixi mount
- [ ] Prompt 2: headless fire core + determinism tests
- [ ] Prompt 3: grid renderer + mouse-tanker → **play 10 runs, verdict before continuing**
- [ ] Prompt 4: aircraft, drops, reload, bot + replay
- [ ] Prompt 5: run arc, capped FX, perf traces
- [ ] M1 verdict: fun? → un-park candidates from PARKED.md
