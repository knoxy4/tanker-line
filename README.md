# Tanker Line

A top-down aerial wildfire-fighting game for the browser. You fly a retardant tanker, and the plane is
only how you get there: **the game is reading the fire.**

> You're the tanker pilot who saves the town by guessing where the fire goes next and laying retardant
> there before the wind turns.

Status: **M1 in progress.** The scaffold and the headless fire simulation are in. The playable
mouse-tanker test (Prompt 3) is next. Nothing is fun yet, and that's expected.

## The core loop

1. A fire starts upwind of a town.
2. Fly out from the base and lay retardant **ahead** of the fire. Retardant pre-treats fuel and lasts;
   it isn't a projectile you shoot at flames.
3. Every load is finite and every reload is a round trip, so each drop is a bet on where the fire will be,
   not where it is.
4. The wind shifts mid-run, with a warning. Did you bet on the right flank?
5. **Contained:** no new ignitions for 20 s. **Lost:** too much of the town burns.

Fly slow for a short, thick line that holds in timber. Fly fast for a long, thin line that only holds
in grass. Slow means close to stall and a wider turn.

## Stack

React 19 · TypeScript (strict) · Vite · Tailwind v4 · Zustand 5 · PixiJS v8 · Vitest

```
src/core/     pure, deterministic sim (seeded RNG, fixed timestep). No pixi/react/DOM: lint enforces it.
src/render/   Pixi only. Reads core state, never writes it.
src/ui/       React HUD + a tiny Zustand store (HUD snapshot only).
src/app/      the fixed-step loop that glues them together.
tools/        headless runner (no browser) for tuning and bots.
docs/         the build plan, phased agent prompts, parked ideas, research.
```

## Run it

Requires Node 22+.

```bash
npm install
npm run dev          # dark canvas + HUD (the scaffold)
npm test             # fire-model + determinism + lint-boundary tests
npm run lint
npm run build

npm run headless -- --seed 1        # simulate one unsuppressed fire, PNG/ASCII snapshots to ./out
npm run headless -- --seeds 1..50   # outcome distribution across seeds
```

## Fire model in one paragraph

A 320×180 grid of cells (grass, brush, timber, plus nonburnable rock, road and water). Each 10 Hz tick,
every burning cell tries to ignite its 8 neighbors with a rate of
`base(fuel) × wind(direction, speed) × slope(uphill) × (1 − block(retardant, fuel))`.
Grass races and burns out; timber crawls and burns long. Thin retardant stops grass and fails in timber.
All the knobs live in `FIRE_TUNING` in [`src/core/grid.ts`](src/core/grid.ts).

## Roadmap

See [`docs/AGENT_PROMPTS.md`](docs/AGENT_PROMPTS.md):

- [x] Prompt 1: scaffold, lint boundary, StrictMode-safe Pixi mount
- [x] Prompt 2: headless fire core + determinism tests
- [ ] Prompt 3: grid renderer + mouse-tanker test (**play-test gate**)
- [ ] Prompt 4: aircraft, drops, reload, bot + replay
- [ ] Prompt 5: run arc, capped FX, perf traces

Parked ideas live in [`docs/PARKED.md`](docs/PARKED.md). Adding to that list is cheap; pulling from it is
gated on M1 being fun.

## Not affiliated

A work of fiction. Not affiliated with, endorsed by, or depicting any real fire agency, aircraft
manufacturer or airframe. Art in `public/assets` is AI-generated and carries no real markings.

## License

[MIT](LICENSE)
