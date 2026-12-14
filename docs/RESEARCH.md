# Feasibility research (public summary)

**as-of 2026-09 · KNX & SPC** · condensed from the internal feasibility sounding. Not legal advice.

## Bottom line

**Proven genre, unproven fun.** Several jam and hobby games already ship the core loop (fly a tanker, drop,
keep the fire off the houses). Nothing here is technically novel. The open question is **legibility**:
can a player read the fire well enough that a failed line feels like their mistake? That is what the
mouse-tanker test (Prompt 3) exists to answer.

## Walls

| Wall | Class | Notes |
|---|---|---|
| Physics & math | clear | Grid CA fire spread is a standard, cheap technique. 320×180 = 57.6k cells is CPU-trivial. |
| Pixi v8 base path | clear | `BufferImageSource` + `TextureSource.update()`, v8 `ParticleContainer` (dynamic keys `vertex/position/rotation/uvs/color`, no `scale`), async `app.init()` ([v8 migration guide](https://pixijs.com/8.x/guides/migrations/v8)). |
| Stale library claims | hard for those packages | `@pixi/particle-emitter` never shipped v8 support. bitECS 0.4 removed `defineComponent`/`Types`/`defineQuery` ([release notes](https://github.com/NateTheGreatt/bitECS/blob/main/docs/RELEASE_NOTES_0.4.0.md)). Use core Pixi; skip bitECS. |
| React 19 StrictMode × Pixi v8 | soft | Async init plus the dev double-mount leaves stale GL contexts ([pixi-react #602](https://github.com/pixijs/pixi-react/issues/602)). Fixed by the cancel-guarded mount in `src/render/mountPixi.ts`. |
| Tauri on Linux / Steam Deck | soft | WebKitGTK has known WebGL rendering-path issues ([Tauri docs](https://v2.tauri.app/develop/debug/linux-graphics/)). Decide Tauri vs Electron before promising Deck support. |
| WebGPU fire CA | soft, and buys nothing | WebGPU isn't universal on Linux yet ([status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)) and readback is async. Not worth it below ~1M cells. |
| Trademarks | soft | Real agency marks and aircraft OEM marks need licenses for commercial use. Fictional agency + generic airframes cost nothing. |
| Title collision | soft | The old working title collides with a shipped aerial-firefighting game on Steam, hence the rename. |
| **Fun / legibility** | **unknown** | Jam feedback on similar games: players couldn't see or read the fire. This is the real risk. |

## Existence proofs

| Artifact | What it proves | Gap to this idea |
|---|---|---|
| [*Fire-Break*](https://gettingrekt.itch.io/fire-break) (2026 jam, Unity) | Water bomber, tile spread, wind embers, "drop ahead of the flames" | Isometric, water not retardant |
| [*Wildfire Fighter*](https://sheriffwinchester.itch.io/wildfire-fighter) (LOWREZJAM 2023) | Top-down plane, refill, drop, save houses | Direct attack only |
| [*Flame Fighter Ace*](https://itch.io/jam/opengamearts-summer-game-jam-2023/rate/2192323) (2023 jam) | Flight controls praised | Reviewers couldn't read the fire: **negative evidence on legibility** |
| [Concord *Wildfire Explorer*](https://github.com/concord-consortium/wildfire-model) (MIT, TS) | Browser spread sim with terrain, vegetation, fire lines | Educational, not a game. A tuning reference |
| [MITRE *SimFire*](https://github.com/mitrefireline/simfire) (Python) | CA fire sim with agent-placed mitigations | Not real-time. A bot-tuning reference |
| [*Rescue Ops: Wildfire*](https://store.steampowered.com/app/2915770/Rescue_Ops_Wildfire/) | Commercial momentum for spread-as-the-game | Ground game |

## Pass/fail for the mouse-tanker test

Over 10 runs, all three must hold:

1. For at least 80% of lost lines, you can say *why* the line failed without looking at code.
2. The win/loss split falls between 30% and 70%.
3. You want run 11.

Fail means the fire reads as noise or outcomes feel seeded rather than earned. Retune legibility once
(including the palette: retardant is red and so is fire, so use a hatch or pattern, not just tint).
A second fail shrinks the idea to a pure fire-puzzle game with no flight.
