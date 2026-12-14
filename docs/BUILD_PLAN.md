# TANKER LINE (working title) — BUILD PLAN

**v0.1.0 · 2026-09-15 · KNX & SPC**
Status: M1 specced — supersedes an earlier three-prompt draft plan

Assumed, not confirmed: solo dev, nights/weekends, Claude Code as the main builder, desktop target
(browser build first, Tauri wrap later). Correct any of these and the M1 cut moves.

---

## 0. Constraints & core fantasy

- **Who / cadence:** solo, part-time. Claude Code does most of the typing, so the prompts need done-criteria.
- **Platform:** browser (Vite dev server) first, a desktop wrap (Tauri 2) later.
- **Stack:** React 19, TypeScript, Vite, Tailwind, Zustand 5, PixiJS v8. **No bitECS in M1** (see §6).
- **Core fantasy:** *you're the tanker pilot who saves the town by guessing where the fire goes next
  and laying retardant there before the wind turns.*

Every cut below serves that one sentence. The plane is how you get there, but the read on the fire
is the actual game.

## 1. The core (engine vs. content)

- **The system without the theme:** a seeded, fixed-step cellular spread field on a terrain/fuel grid,
  biased by a time-varying wind vector, where agents write suppression values into the field.
- **Engine (reusable):** grid CA + wind/slope bias + suppression layers + seeded RNG + headless runner.
  The same core could run contagion, flooding, a horde front, or mycelium on substrate.
- **Content (skin):** wildfire, the tanker, the retardant, the town, the art.
- **Determinism: YES, and it's required.** Seeded PRNG, fixed timestep, no `Math.random`/`Date.now` in
  core. That gives you replays, deterministic tests, and a dumb bot that can play 100 seeds for tuning.

## 2. The axis that makes it a game

**Scarce payload vs. a moving, wind-driven threat.** Each load is finite and every reload costs a round
trip, so each drop is a bet on where the fire will be, not where it is now.

Example decision: the forecast shows a wind shift in 60 seconds. With one load left, do you pinch the east
flank the fire is running at now, or lay line on the north side where it'll be headed after the shift?
Guess wrong and the load is gone.

A second tradeoff comes free with the drop mechanic. **Coverage scales inversely with ground speed.**
Fly slow and you get a short, thick line that holds in timber. Fly fast and you get a long, thin line
that only holds in grass. Slowing down takes you near stall and costs turn radius.

Doctrine note (grounding, not procedure): retardant goes *ahead* of the fire to pre-treat fuel and it
lasts, while water goes *on* the fire and evaporates. So retardant is not a projectile that "hits" fire.
The earlier draft modeled it that way, and that's the biggest design error in it.

## 3. M1 vertical slice (hard cap)

- **Test question:** *Is reading the fire and placing a limited retardant line under a wind shift tense
  and fun for one full run?*
- **One of everything:** one map, one aircraft (generic twin-turboprop medium tanker), one payload (retardant), one
  ignition, one town, one reload base at the map edge, one scripted wind shift.
- **Map fits one screen.** For example 320×180 cells at 6 px = 1920×1080. That means no camera, no scrolling,
  and no minimap in M1.
- **The complete run:**
  1. The ignition spawns upwind of the town.
  2. You fly out from base and drop.
  3. You return to the base circle to reload (a few seconds of refill).
  4. The wind shifts at T+2:00.
  5. The run ends one of two ways:
     - **CONTAINED:** zero new ignitions for 20 s of sim time.
     - **LOST:** town cells burned ≥ threshold.
  6. Score screen.
- **Run time-box:** 5–8 minutes.
- **Scoring:** town cells saved, area burned, gallons used, time to containment.

### Fire model (behavior spec)

Each cell stores these fields:

- `fuel`: grass, brush, timber, or nonburnable (rock, road, water)
- `load`
- `state`: unburned, burning, or burned
- `burnTimer`
- `retardant`: coverage 0–1, decays slowly
- `slope`: from the heightmap

Each sim tick (5–10 Hz), a burning cell tries to ignite its 8 neighbors:

```
p = base(fuel) × wind(dot(windDir, neighborDir), windSpeed) × slope(uphill) × (1 − block(retardant, fuel))
```

- `block()` is fuel-aware. Thin coverage stops grass and fails in timber.
- Retardant dropped on a burning cell cuts its intensity and has a small chance to put it out. Its main
  value is prevention.
- The shape targets are what matter, not the exact numbers:
  - elongated heads downwind
  - slow backing fire
  - faster runs uphill
  - grass that races and burns out quickly
  - timber that crawls and burns long

### Flight model (arcade, fixed-wing)

- W/S sets throttle within a band. The bottom of the band is stall, and nothing hovers.
- A/D banks. Turn rate is capped and gets tighter as you slow down.
- Hold Space to open the doors. Flow is constant, so line length = hold time × speed and
  coverage = flow ÷ speed.
- Fly over the base circle to reload.
- There is **no WASD vector thrust.** That's a spaceship, not a tanker.

### Legibility (the bar for M1)

- A wind arrow, plus a shift warning 15 s ahead
- Retardant tint on the grid
- Burning / burned palette
- A spread-rate tell: head cells glow hotter

If the player can't tell why a line failed, the sim reads as a slot machine.

### In scope

core CA · flight model · drop stamping · reload · scripted wind shift · win/lose/score ·
grid-to-texture renderer · aircraft sprite · capped ember/smoke FX · 4-number HUD ·
headless bot runner

### Explicitly out

Everything else goes to `PARKED.md`.

## 4. Architecture

```
src/core/            pure TS. No pixi / react / DOM imports (eslint no-restricted-imports enforces it)
  rng.ts             seeded PRNG (sfc32 or mulberry32)
  grid.ts            typed-array SoA fire field + step()
  aircraft.ts        flight model
  drop.ts            rasterize the drop segment into grid cells (capsule stamp)
  scenario.ts        map, ignition, base, town, wind schedule
  world.ts           fixed-step world.step(dt) + win/lose check
  score.ts
src/render/          pixi only; reads core state, never writes it
  mountPixi.ts       async init with a StrictMode-safe cancel guard
  gridTexture.ts     BufferImageSource(Uint8Array RGBA) → Texture; source.update() once per sim tick
  aircraftView.ts
  fx.ts              v8 ParticleContainer + pooled Particle objects, emitted ONLY at burning cells
src/ui/
  store.ts           Zustand 5: HUD snapshot only (payload, speed, wind, burned %, timer)
  Hud.tsx            Tailwind overlay
src/app/loop.ts      accumulator: world at a fixed 60 Hz, fire grid every 6th tick (10 Hz), render every frame, HUD push at 10 Hz
tools/headless.ts    bot × N seeds → JSON outcome distribution
```

**Why these choices replace the earlier draft's mitigations:**

- **Collision.** Fire already lives on a grid, so the drop is an O(footprint) stamp straight into it.
  A spatial hash solves free-moving N-body collision, and this game has 1 aircraft. Cut.
- **Particles.** Particles are cosmetic and never carry sim state. They spawn only at active burning
  cells, with a hard cap. The v8 `ParticleContainer`/`Particle` API is core Pixi now.
  `@pixi/particle-emitter` never shipped v8 support. There's only a community fork, so don't use it.
- **HUD sync.** Game state lives outside React. `loop.ts` pushes a rounded snapshot at 10 Hz, and
  Zustand already skips re-renders when a selected value is unchanged (`Object.is`). That's the
  "whole-number threshold" for free. `subscribeWithSelector` is not what makes updates transient.
  Transient means `store.subscribe` plus writing to refs. At 4 numbers and 10 Hz you need neither.
- **Pixi v8 + React 19 StrictMode.** `app.init()` is async. StrictMode mounts, unmounts, then remounts
  in dev, so a naive `useEffect` destroys the app before init resolves. Guard it: set a `cancelled`
  flag, and on unmount destroy only after init has resolved. Keep Pixi imperative behind one host `div`.
- **Background.** The terrain is not a static image, because burned cells have to change. M1 renders the
  fuel grid through a palette. Real art comes later, generated *from* the fuel map so art and sim can't
  disagree.

## 5. Parked

See `PARKED.md`. Headline cuts: water/helicopters, Air Attack (ATGS) mode, spotting, ground crews,
camera and big maps, fuel gauge, bitECS, WebGPU CA, real branding, multiple scenarios.
Rule: adding to the list is cheap, and pulling from it is gated on M1 proving fun.

## 6. Implementation notes

- **Headless-core split.** One pure tick function in `src/core`, shared by the UI loop and the headless
  runner. Anything the renderer or UI needs is read from core state, never written back.
- **bitECS:** skip it in M1. N=1 aircraft gains nothing from ECS. If it comes back, pin the **0.4 API**,
  because agents trained on 0.3 will write dead code:
  - `defineComponent`/`Types` are gone; components are plain objects of arrays.
  - `addComponent` is now `(world, eid, component)`.
  - `defineQuery` became `query(world, [...])`.
  - `enterQuery`/`exitQuery` became `observe` + `onAdd`/`onRemove`.

## 7. Feasibility verdict

- **Call: TRIM → then SHIP.** The earlier draft built infrastructure (ECS, a 500-sprite pool, spatial hash)
  around the wrong model: fire as particles and retardant as bullets. Flip it: build the fire sim first,
  keep the plane dumb, and make particles decoration.
- **Riskiest unknown:** whether fire spread is *legible and fair*, meaning a player can predict it well
  enough that a failed line feels like their mistake.
- **One-day de-risk: the mouse-tanker test.**
  1. Build the headless CA and the grid renderer only.
  2. Click-drag paints retardant with a limited budget and a cooldown.
  3. Script a wind shift.
  4. Play it.

  If boxing a fire with a mouse isn't tense, flying a plane won't save it. That's Prompt 3 below. **Stop
  and play at that gate.**

## 8. Legal note

For a public release, keep these off the product:

- real fire-agency names, patches and liveries, in the title or anywhere else
- aircraft manufacturers' registered marks and model names
- identifiable real-world airframes

Use a fictional agency and generic "inspired-by" aircraft instead. Bell/Textron sued EA over real
helicopters in *Battlefield 3*, and that case settled in 2013. Not legal advice.

## Changelog

- **v0.1.0 — 2026-09-15.** Initial plan. Reframed the earlier draft around fire-as-sim. Added a phased
  prompt set (see `AGENT_PROMPTS.md`).
- **v0.1.1 — 2026-12-14.** Public copy: renamed to Tanker Line (the old working title collides with a
  shipped game), generic aircraft and agency wording, implementation notes generalized.
