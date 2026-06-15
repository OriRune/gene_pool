import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedGrazer, seedAutotroph } from "../src/genome/genes";
import { mutate } from "../src/genome/mutation";
import { serializeGenome, deserializeGenome } from "../src/genome/serialize";
import { genomeDistance } from "../src/genome/distance";
import { buildPhenotype } from "../src/morphology/builder";
import { PART_REGISTRY } from "../src/morphology/partRegistry";

describe("genome serialization", () => {
  it("round-trips a genome exactly", () => {
    const rng = new Rng(1);
    const g = seedGrazer(rng);
    const back = deserializeGenome(serializeGenome(g));
    expect(back).toEqual(g);
  });
});

describe("mutation", () => {
  it("produces valid, clamped genomes over many generations", () => {
    const rng = new Rng(42);
    let g = seedGrazer(rng);
    for (let i = 0; i < 500; i++) {
      g = mutate(g, rng, 1.5);
      // Structure stays sane.
      expect(g.segments.length).toBeGreaterThan(0);
      for (const seg of g.segments) {
        expect(seg.parent).toBeLessThan(g.segments.length);
        expect(Number.isFinite(seg.length)).toBe(true);
        expect(seg.length).toBeGreaterThan(0);
        for (const part of seg.parts) {
          for (const [key, val] of Object.entries(part.params)) {
            const clamp = PART_REGISTRY[part.type].clamps[key];
            if (clamp) {
              expect(val).toBeGreaterThanOrEqual(clamp[0] - 1e-9);
              expect(val).toBeLessThanOrEqual(clamp[1] + 1e-9);
            }
          }
        }
      }
    }
  });

  it("repaired genomes always build a finite phenotype", () => {
    const rng = new Rng(7);
    let g = seedAutotroph(rng);
    for (let i = 0; i < 300; i++) {
      g = mutate(g, rng, 2);
      const ph = buildPhenotype(g, { x: 100, y: 100 }, 0);
      for (const n of ph.nodes) {
        expect(Number.isFinite(n.pos.x)).toBe(true);
        expect(Number.isFinite(n.pos.y)).toBe(true);
      }
      expect(ph.totalMass).toBeGreaterThan(0);
    }
  });
});

describe("genome distance", () => {
  it("is zero for identical genomes and symmetric", () => {
    const rng = new Rng(3);
    const a = seedGrazer(rng);
    const b = seedAutotroph(rng);
    expect(genomeDistance(a, a)).toBe(0);
    expect(genomeDistance(a, b)).toBeCloseTo(genomeDistance(b, a), 9);
  });

  it("separates an autotroph from a grazer", () => {
    const rng = new Rng(5);
    const a = seedGrazer(rng);
    const b = seedAutotroph(rng);
    expect(genomeDistance(a, b)).toBeGreaterThan(6);
  });
});
