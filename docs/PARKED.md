# TANKER LINE — PARKED

**v0.1.0 · 2026-09-15** · Adding to this list is cheap. Pulling an item out is a decision, and it's
gated on the M1 test question passing.

| Item | What it is | Why it's parked | Un-park when |
|---|---|---|---|
| Water + medium-lift helicopter | Direct attack: water on the fire, short dip-and-drop cycles | M1 needs one payload. The retardant bet is the axis | M1 is fun, and you want a second verb that fights the head directly |
| Air Attack / ATGS mode | Orbit overhead and direct several AI tankers (the air tactical role) | It's a different fantasy (commander instead of pilot) and a different UI | M1 validated. Same core, new shell |
| Spotting / embers across lines | Fire jumps retardant and roads downwind | Adds variance before legibility is proven | Players read spread reliably and lines feel too safe |
| Ground crews / dozer line | Permanent containment behind retardant | A second agent type with pathing | The retardant-only loop runs out of depth |
| Camera + large maps + minimap | Scrolling world bigger than the screen | M1 fits one screen | M1 is fun and the maps feel cramped |
| Fuel gauge | Separate fuel resource | Duplicates the payload/turnaround pressure | A mechanic needs range as a separate limit |
| Drop altitude | Height changes coverage and pattern | Speed alone already carries the coverage tradeoff | The speed knob feels shallow |
| Heavy four-engine tanker | Big load, wide turns, slow reload | "One of everything" | Aircraft variety is wanted (see the legal note on real airframes) |
| bitECS | ECS for entities | N=1 aircraft gains nothing. The 0.4 API is a known agent-hallucination trap | More than about 50 independently simulated actors |
| WebGPU/WASM fire CA | GPU compute fire field | 57.6k cells is CPU-trivial, and gameplay needs synchronous reads of the fire state | Grid above ~1M cells, or per-pixel fire at high res |
| Worker-thread sim | Move core.step off the main thread | Not needed at this grid size | Profiling shows core.step above ~4 ms/tick |
| Real terrain / GIS import | DEM + fuel maps from real places | Art/sim pipeline cost, plus licensing | Scenario authoring becomes the bottleneck |
| High-res terrain art | Painted forest background | The burned state has to change visually | Art generated from the fuel map |
| Scenario library, campaign, meta-progression | More maps, unlocks | Breadth before a proven loop | M1 passes |
| Real branding | Real agency name/patch/livery, manufacturer marks and airframes | Trademark exposure on public release | Never for public builds without licenses. Use a fictional agency |
| Tauri packaging / Steam | Desktop wrap, store page | Ship-side work | A playable M2 exists |
