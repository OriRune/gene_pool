import { describe, it, expect } from "vitest";
import { World, type WorldConfig } from "../src/sim/world";

/**
 * M1 acceptance ("watchability gate"): over a long unattended run the pool must
 * stay alive (never permanently empty) and keep ecological variety — it should
 * not collapse to nothing nor converge to a single static design.
 */
const DT = 1 / 60;

function longRun(seed: number) {
  const cfg: WorldConfig = {
    seed,
    worldWidth: 1200,
    worldHeight: 800,
    dayLength: 60,
    seasonLength: 4,
    baseTemperature: 0.5,
    currentStrength: 5,
    mutationRate: 1,
    carryingCapacity: 220,
  };
  const w = new World(cfg);
  w.ecosystem.seedInitial(16, 8);

  let minPop = Infinity;
  let sawAnimals = false;
  let maxSpecies = 0;
  // ~5 sim-minutes.
  for (let i = 0; i < 60 * 60 * 5; i++) {
    w.step(DT);
    if (i % 200 === 0) {
      const living = w.creatures.filter((c) => c.alive);
      minPop = Math.min(minPop, living.length);
      if (living.some((c) => !c.isAutotroph())) sawAnimals = true;
      maxSpecies = Math.max(maxSpecies, w.species.all().filter((s) => !s.extinct).length);
    }
  }
  return { minPop, sawAnimals, maxSpecies, finalPop: w.creatures.filter((c) => c.alive).length };
}

describe("watchability gate", () => {
  it("sustains a living, varied ecosystem over a long run", () => {
    const r = longRun(2024);
    expect(r.minPop).toBeGreaterThan(0); // never permanently empty
    expect(r.finalPop).toBeGreaterThan(0);
    expect(r.sawAnimals).toBe(true); // animals persist, not only plants
    expect(r.maxSpecies).toBeGreaterThan(1); // multiple niches/species coexist
  });
});
