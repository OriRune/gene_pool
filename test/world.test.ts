import { describe, it, expect } from "vitest";
import { World, type WorldConfig } from "../src/sim/world";

function makeWorld(seed: number): World {
  const cfg: WorldConfig = {
    seed,
    worldWidth: 800,
    worldHeight: 600,
    dayLength: 30,
    seasonLength: 4,
    baseTemperature: 0.5,
    currentStrength: 4,
    mutationRate: 1,
    carryingCapacity: 120,
  };
  return new World(cfg);
}

const DT = 1 / 60;

describe("world invariants", () => {
  it("runs hundreds of steps with finite state and within carrying capacity", () => {
    const w = makeWorld(123);
    w.ecosystem.seedInitial(12, 6);
    for (let i = 0; i < 1200; i++) w.step(DT);

    expect(w.creatures.length).toBeLessThanOrEqual(w.env.cfg.carryingCapacity + 5);
    for (const c of w.creatures) {
      for (const n of c.phenotype.nodes) {
        expect(Number.isFinite(n.pos.x)).toBe(true);
        expect(Number.isFinite(n.pos.y)).toBe(true);
      }
      expect(c.energy).toBeGreaterThan(0); // dead creatures are removed each step
    }
    expect(w.species.all().length).toBeGreaterThan(0);
  });

  it("is deterministic for a given seed", () => {
    const snapshot = (seed: number): number => {
      const w = makeWorld(seed);
      w.ecosystem.seedInitial(10, 5);
      for (let i = 0; i < 600; i++) w.step(DT);
      return w.creatures.length;
    };
    expect(snapshot(999)).toBe(snapshot(999));
  });

  it("rescues the pool from total extinction (auto-reseed)", () => {
    const w = makeWorld(7);
    w.ecosystem.seedInitial(8, 4);
    // Wipe everyone.
    for (const c of w.creatures) {
      c.alive = false;
      c.deathCause = "killed";
    }
    // Step enough for the reseed timer (2s) to elapse.
    for (let i = 0; i < 200; i++) w.step(DT);
    expect(w.creatures.filter((c) => c.alive).length).toBeGreaterThan(0);
  });
});
