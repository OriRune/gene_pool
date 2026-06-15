import type { World } from "./world";
import { seedAutotroph, seedGrazer, seedEel, seedFish, seedJelly, seedRower } from "../genome/genes";
import type { Genome } from "../genome/genome";
import type { Rng } from "../core/rng";

/** Animal seeds spanning the swim styles, so variety exists from day one. */
const ANIMAL_SEEDS: Array<(rng: Rng) => Genome> = [seedGrazer, seedEel, seedFish, seedJelly, seedRower];

/**
 * Keeps the pool alive. Seeds the initial population and — per the concept's
 * "ecosystems may collapse too often" risk — slowly reintroduces autotrophs and
 * rescues the pool from total extinction so the sandbox keeps running.
 */
export class Ecosystem {
  /** Minimum autotrophs to maintain when rescue is enabled. */
  minAutotrophs = 12;
  /** Minimum heterotrophs to keep the animal niche from permanently collapsing. */
  minHeterotrophs = 10;
  rescueEnabled = true;
  private reseedTimer = 0;

  constructor(private world: World) {}

  seedInitial(autotrophs: number, grazers: number): void {
    const w = this.world;
    for (let i = 0; i < autotrophs; i++) {
      w.spawn(seedAutotroph(w.rng), w.randomPoint(), w.rng.range(0, Math.PI * 2), 30, 0, null);
    }
    // Spread the animals across all swim styles for immediate variety.
    for (let i = 0; i < grazers; i++) {
      const seed = ANIMAL_SEEDS[i % ANIMAL_SEEDS.length];
      w.spawn(seed(w.rng), w.randomPoint(), w.rng.range(0, Math.PI * 2), 40, 0, null);
    }
  }

  update(dt: number): void {
    if (!this.rescueEnabled) return;
    this.reseedTimer -= dt;
    if (this.reseedTimer > 0) return;
    this.reseedTimer = 2;

    const w = this.world;
    let autotrophs = 0;
    let heterotrophs = 0;
    for (const c of w.creatures)
      if (c.alive) (c.isAutotroph() ? autotrophs++ : heterotrophs++);

    // Slowly replenish autotrophs (the food base) toward the minimum.
    if (autotrophs < this.minAutotrophs) {
      const add = Math.min(3, this.minAutotrophs - autotrophs);
      for (let i = 0; i < add; i++) {
        w.spawn(seedAutotroph(w.rng), w.randomPoint(), w.rng.range(0, Math.PI * 2), 30, 0, null);
      }
      w.bus.emit("reseed", { count: add, reason: "autotroph replenish" });
    }

    // Keep a viable animal niche: pure heterotrophs can't arise from plants
    // anymore (strict trophic split), so gently reseed them toward the minimum.
    if (heterotrophs < this.minHeterotrophs && autotrophs > 4) {
      const add = Math.min(2, this.minHeterotrophs - heterotrophs);
      for (let i = 0; i < add; i++) {
        const seed = ANIMAL_SEEDS[w.rng.int(0, ANIMAL_SEEDS.length)];
        w.spawn(seed(w.rng), w.randomPoint(), w.rng.range(0, Math.PI * 2), 45, 0, null);
      }
      w.bus.emit("reseed", { count: add, reason: "heterotroph replenish" });
    }

    // Total collapse rescue: reseed a starter community.
    if (w.creatures.filter((c) => c.alive).length === 0) {
      this.seedInitial(this.minAutotrophs, 6);
      w.bus.emit("reseed", { count: this.minAutotrophs + 6, reason: "extinction rescue" });
      w.bus.emit("log", { text: "The pool was reseeded after total collapse.", importance: 3 });
    }
  }
}
