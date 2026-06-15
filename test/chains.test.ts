import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedEel, seedFish, seedJelly, seedGrazer } from "../src/genome/genes";
import { mutate } from "../src/genome/mutation";
import { buildPhenotype } from "../src/morphology/builder";
import { chainsOf } from "../src/morphology/phenotype";

describe("chainsOf", () => {
  it("covers every segment exactly once", () => {
    const makers = [seedEel, seedFish, seedJelly, seedGrazer];
    for (const make of makers) {
      const ph = buildPhenotype(make(new Rng(1)), { x: 0, y: 0 }, 0);
      const chains = chainsOf(ph);
      const seen = chains.flat().sort((a, b) => a - b);
      expect(seen).toEqual(ph.segments.map((_, i) => i));
    }
  });

  it("treats a linear body as a single chain and a hub as hub + spokes", () => {
    const eel = chainsOf(buildPhenotype(seedEel(new Rng(2)), { x: 0, y: 0 }, 0));
    expect(eel.length).toBe(1);

    const jelly = chainsOf(buildPhenotype(seedJelly(new Rng(3)), { x: 0, y: 0 }, 0));
    expect(jelly.length).toBeGreaterThan(1); // hub + radial spokes
  });

  it("covers every segment even after heavy mutation", () => {
    const rng = new Rng(7);
    let g = seedGrazer(rng);
    for (let i = 0; i < 200; i++) g = mutate(g, rng, 2);
    const ph = buildPhenotype(g, { x: 0, y: 0 }, 0);
    const seen = chainsOf(ph).flat().sort((a, b) => a - b);
    expect(seen).toEqual(ph.segments.map((_, i) => i));
  });
});
