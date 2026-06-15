import { describe, it, expect } from "vitest";
import { World, type WorldConfig } from "../src/sim/world";

const DT = 1 / 60;
function makeWorld(seed: number): World {
  const cfg: WorldConfig = {
    seed,
    worldWidth: 600,
    worldHeight: 500,
    dayLength: 40,
    seasonLength: 4,
    baseTemperature: 0.5,
    currentStrength: 3,
    mutationRate: 1,
    carryingCapacity: 120,
  };
  return new World(cfg);
}

describe("corpses & decay", () => {
  it("a non-eaten death leaves a corpse that later decays away", () => {
    const w = makeWorld(1);
    // Seed one creature and age it out.
    w.ecosystem.seedInitial(0, 1);
    const victim = w.creatures.find((x) => x.alive)!;
    victim.alive = false;
    victim.deathCause = "age";
    w.step(DT); // processes death -> corpse

    const corpse = w.creatures.find((x) => x.corpse);
    expect(corpse).toBeDefined();
    expect(corpse!.alive).toBe(false);
    expect(corpse!.corpseTimer).toBeGreaterThan(0);
    expect(corpse!.energy).toBeGreaterThan(0); // scavengeable biomass

    // Run well past its lifetime; the corpse should be gone.
    for (let i = 0; i < 60 * 45; i++) w.step(DT);
    expect(w.creatures.some((x) => x === corpse)).toBe(false);
  });

  it("an eaten death leaves no corpse", () => {
    const w = makeWorld(2);
    w.ecosystem.seedInitial(0, 1);
    const victim = w.creatures.find((x) => x.alive)!;
    victim.alive = false;
    victim.deathCause = "eaten";
    w.step(DT);
    expect(w.creatures.some((x) => x.corpse)).toBe(false);
  });
});
