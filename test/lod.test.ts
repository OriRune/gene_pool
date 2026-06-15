import { describe, it, expect } from "vitest";
import { World, type WorldConfig } from "../src/sim/world";

const DT = 1 / 60;
function makeWorld(seed: number): World {
  const cfg: WorldConfig = {
    seed,
    worldWidth: 1000,
    worldHeight: 700,
    dayLength: 40,
    seasonLength: 1,
    baseTemperature: 0.5,
    currentStrength: 4,
    mutationRate: 1,
    carryingCapacity: 180,
  };
  return new World(cfg);
}

describe("performance LOD", () => {
  it("runs cleanly with a viewport set and keeps the pool alive", () => {
    const w = makeWorld(11);
    w.ecosystem.seedInitial(14, 7);
    w.viewport = { minX: 0, minY: 0, maxX: 400, maxY: 300 };
    for (let i = 0; i < 60 * 60; i++) w.step(DT);
    expect(w.creatures.filter((c) => c.alive).length).toBeGreaterThan(0);
    for (const c of w.creatures) for (const n of c.phenotype.nodes) expect(Number.isFinite(n.pos.x)).toBe(true);
  });

  it("emits a season-change announcement over time", () => {
    const w = makeWorld(3);
    const logs: string[] = [];
    w.bus.on("log", (e) => logs.push(e.text));
    w.ecosystem.seedInitial(10, 5);
    // seasonLength=1 day, dayLength=40s -> a season passes within ~40s.
    for (let i = 0; i < 60 * 90; i++) w.step(DT);
    expect(logs.some((t) => /Spring|Summer|Autumn|Winter/.test(t))).toBe(true);
  });
});
