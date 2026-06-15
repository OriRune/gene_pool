import { describe, it, expect } from "vitest";
import { World, type WorldConfig } from "../src/sim/world";

const DT = 1 / 60;

function makeWorld(seed: number): World {
  const cfg: WorldConfig = {
    seed,
    worldWidth: 900,
    worldHeight: 650,
    dayLength: 40,
    seasonLength: 4,
    baseTemperature: 0.5,
    currentStrength: 4,
    mutationRate: 1.2,
    carryingCapacity: 160,
  };
  return new World(cfg);
}

describe("fossil record & milestones", () => {
  it("records population history, deaths, and milestones over a run", () => {
    const w = makeWorld(2024);
    w.ecosystem.seedInitial(14, 7);
    for (let i = 0; i < 60 * 120; i++) w.step(DT);

    // Population time-series is sampled and bounded.
    expect(w.history.popHistory.length).toBeGreaterThan(10);
    expect(w.history.popHistory.length).toBeLessThanOrEqual(600);

    // Deaths are tallied by cause and sum to the total.
    const causes = w.history.causeOfDeath;
    const sum = causes.starved + causes.eaten + causes.age + causes.temperature + causes.killed;
    expect(sum).toBe(w.history.totalDeaths);
    expect(w.history.totalDeaths).toBeGreaterThan(0);

    // Seeded grazers have eyes/mouths/budding, so those firsts are recorded.
    const keys = new Set(w.milestones.unlocked.map((m) => m.key));
    expect(keys.has("part:eye")).toBe(true);
    expect(keys.has("part:mouth")).toBe(true);
    expect(w.milestones.unlocked.length).toBeGreaterThan(0);
  });

  it("emits milestone events on the bus", () => {
    const w = makeWorld(5);
    const seen: string[] = [];
    w.bus.on("milestone", (m) => seen.push(m.key));
    w.ecosystem.seedInitial(12, 6);
    for (let i = 0; i < 60 * 10; i++) w.step(DT);
    expect(seen.length).toBeGreaterThan(0);
  });
});
