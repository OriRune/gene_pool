# 2D Evolution Pool Simulator

A calm, browser-based artificial-life sandbox: articulated aquatic organisms
evolve bodies, senses, diets, and behaviors in a closed pool while you watch and
occasionally intervene. Built from [`2d_evolution_pool_simulator_concept.md`](./2d_evolution_pool_simulator_concept.md).

Vanilla **TypeScript + HTML5 Canvas**, bundled with **Vite**. No runtime
framework, no physics library — the aquatic physics, genetics, brains, and
taxonomy are all custom and deterministic per seed.

## Run

```bash
npm install
npm run dev      # open the printed localhost URL
npm test         # 21 tests (Vitest)
npm run build    # production bundle (~73 KB JS / 24 KB gzipped)
```

## Controls

| Action | Input |
| --- | --- |
| Pan / zoom | drag / scroll wheel |
| Select & inspect a creature | click |
| Pause / resume | Space (or ⏸) |
| Speed / generation skip | `0.5× 1× 2× 4×` / `⏭ gen` |
| Cull · copy · paste · save selected | `x` · `c` · `v` · `s` |
| Inspect overlays | `👁 vision` `⚡ energy` `➹ forces` `🏷 labels` |
| Environment field map | `🗺 map` (light / temperature) |
| Time-lapse recording | `⏺ rec` → speed up → stop to download WebM |
| Panels | `📊 stats` `🌡 env` `🔧 build` `📁 archive` |

## Architecture

```
src/core/        rng (seedable), vec2, spatialHash, eventBus, idGen
src/genome/      genome data model, tiered mutation, distance, (de)serialize
src/morphology/  partRegistry (extensibility seam), morphogenesis (genome→body)
src/sim/         world loop + systems: environment, physics, senses, brain,
                 feeding, energy, reproduction, ecosystem (auto-reseed)
src/taxonomy/    species classification + naming, fossil record, milestones
src/render/      camera, renderer, creatureRender (organic bodies + LOD), overlays, icon
src/builder/     builder validation
src/persistence/ archive (localStorage), export/import (JSON sharing)
src/ui/          app shell + Watch/Inspect/Ecosystem/Builder/Archive panels
```

The **genome is the single source of truth**; the body (phenotype), behavior,
and appearance are all derived from it. The simulation advances on a fixed
timestep, running systems in order: sense → think → move → feed → metabolize →
reproduce → die → reseed. New body parts are added as data in `partRegistry.ts`
without touching the loop.

**Swim style is an evolvable gene** (`locomotion.mode`): `physics.ts` dispatches
four locomotion models on the same free-form body — **undulate** (eel ripple),
**fish** (stiff body + snapping tail + steering fins), **pulse** (jellyfish
radial jet), and **drift** (rowers/plankton). Bodies render as soft, translucent
filled silhouettes with gradients, fin membranes, patterns, and per-mode
flourishes, across three visual LOD tiers.

## Status

All five planned milestones are implemented: a watchable living pool;
lineage/fossil record + naturalist event feed; the full part set + sexual reproduction +
inspect overlays + intervention tools; the creature builder + archive + sharing;
and environment/polish (seasons, field maps, performance LOD, time-lapse, vignette).

A later **body & movement overhaul** added the four evolvable swim styles above
and replaced capsule-stroke rendering with organic translucent bodies (genome
format v2; pre-overhaul saves are skipped on load).
