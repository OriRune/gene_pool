import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedAutotroph, seedGrazer, seedFish, makePart } from "../src/genome/genes";
import { mutate } from "../src/genome/mutation";
import { sanitizeTrophic, inferTrophic, allowedParts } from "../src/genome/genome";
import type { PartType } from "../src/genome/genome";

const hasPart = (g: { segments: { parts: { type: PartType }[] }[] }, t: PartType) =>
  g.segments.some((s) => s.parts.some((p) => p.type === t));

describe("trophic enforcement", () => {
  it("autotrophs never gain a mouth or digestive organ over many generations", () => {
    const rng = new Rng(1);
    let g = seedAutotroph(rng);
    for (let i = 0; i < 1500; i++) {
      g = mutate(g, rng, 2);
      if (g.trophic === "autotroph") {
        expect(hasPart(g, "mouth")).toBe(false);
        expect(hasPart(g, "digestive")).toBe(false);
      } else {
        // a rare trophic switch is allowed, but then it must not keep leaves
        expect(hasPart(g, "leaf")).toBe(false);
      }
    }
  });

  it("heterotrophs never gain a leaf", () => {
    const rng = new Rng(2);
    let g = seedGrazer(rng);
    for (let i = 0; i < 1500; i++) {
      g = mutate(g, rng, 2);
      if (g.trophic === "heterotroph") expect(hasPart(g, "leaf")).toBe(false);
    }
  });

  it("sanitizeTrophic strips violating parts", () => {
    const g = seedAutotroph(new Rng(3));
    g.segments[0].parts.push(makePart("mouth"));
    g.segments[0].parts.push(makePart("digestive"));
    sanitizeTrophic(g);
    expect(hasPart(g, "mouth")).toBe(false);
    expect(hasPart(g, "digestive")).toBe(false);
    expect(hasPart(g, "leaf")).toBe(true); // leaves are fine on an autotroph
  });

  it("allowedParts excludes the right parts per trophic type", () => {
    expect(allowedParts("autotroph")).not.toContain("mouth");
    expect(allowedParts("autotroph")).not.toContain("digestive");
    expect(allowedParts("autotroph")).toContain("leaf");
    expect(allowedParts("heterotroph")).not.toContain("leaf");
    expect(allowedParts("heterotroph")).toContain("mouth");
  });

  it("inferTrophic classifies legacy genomes by dominant trait", () => {
    expect(inferTrophic(seedFish(new Rng(4)))).toBe("heterotroph");
    expect(inferTrophic(seedAutotroph(new Rng(5)))).toBe("autotroph");
  });
});

describe("symmetry bias", () => {
  it("produces mirrored part pairs at a meaningful rate", () => {
    const rng = new Rng(9);
    let paired = 0;
    const trials = 200;
    for (let t = 0; t < trials; t++) {
      let g = seedFish(rng);
      for (let i = 0; i < 40; i++) g = mutate(g, rng, 2);
      // A bilaterally biased body should usually carry parts on both sides.
      const sides = new Set<number>();
      for (const s of g.segments) for (const p of s.parts) sides.add(Math.sign(p.side));
      if (sides.has(1) && sides.has(-1)) paired++;
    }
    expect(paired).toBeGreaterThan(trials * 0.5);
  });
});
