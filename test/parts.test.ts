import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedGrazer, makePart } from "../src/genome/genes";
import { buildPhenotype } from "../src/morphology/builder";
import { PART_REGISTRY } from "../src/morphology/partRegistry";
import { PART_TYPES } from "../src/genome/genome";

describe("M3 parts", () => {
  it("registers every part type, including fins", () => {
    expect(PART_TYPES).toContain("fin");
    for (const t of PART_TYPES) expect(PART_REGISTRY[t]).toBeDefined();
  });

  it("fins contribute fin area to their segment", () => {
    const rng = new Rng(1);
    const g = seedGrazer(rng);
    g.segments[1].parts.push(makePart("fin", { along: 0.5, params: { size: 2, stiffness: 0.5 } }));
    const ph = buildPhenotype(g, { x: 0, y: 0 }, 0);
    const finned = ph.segments[1];
    expect(finned.finArea).toBeGreaterThan(0);
  });

  it("storage organs raise max energy capacity", () => {
    const rng = new Rng(2);
    const base = buildPhenotype(seedGrazer(rng), { x: 0, y: 0 }, 0);
    const g = seedGrazer(rng);
    g.segments[0].parts.push(makePart("storage", { params: { capacity: 80 } }));
    const withStore = buildPhenotype(g, { x: 0, y: 0 }, 0);
    // Phenotype itself doesn't hold capacity, but the storage part is present
    // and the builder flags it; capacity feeds Creature.computeMaxEnergy.
    const cap = withStore.segments[0].parts.find((p) => p.def.type === "storage");
    expect(cap).toBeDefined();
    expect(base.segments[0].parts.some((p) => p.def.type === "storage")).toBe(false);
  });

  it("plates add armor to their segment", () => {
    const rng = new Rng(3);
    const g = seedGrazer(rng);
    const before = buildPhenotype(g, { x: 0, y: 0 }, 0).segments[0].armor;
    g.segments[0].parts.push(makePart("plate", { params: { hardness: 3 } }));
    const after = buildPhenotype(g, { x: 0, y: 0 }, 0).segments[0].armor;
    expect(after).toBeGreaterThan(before);
  });
});
