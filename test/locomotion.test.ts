import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedEel, seedFish, seedJelly, seedAutotroph, seedGrazer } from "../src/genome/genes";
import { mutate } from "../src/genome/mutation";
import { genomeDistance } from "../src/genome/distance";
import { serializeGenome, deserializeGenome, IncompatibleGenomeError } from "../src/genome/serialize";
import { buildPhenotype } from "../src/morphology/builder";
import { Creature } from "../src/sim/creature";
import { Environment } from "../src/sim/environment";
import { stepPhysics } from "../src/sim/physics";
import { refreshPartTransforms } from "../src/morphology/builder";
import type { Genome, LocomotionMode } from "../src/genome/genome";
import { dist } from "../src/core/vec2";

const env = new Environment({
  worldWidth: 1000,
  worldHeight: 1000,
  dayLength: 60,
  seasonLength: 4,
  baseTemperature: 0.5,
  currentStrength: 0,
  mutationRate: 1,
  carryingCapacity: 200,
});

/** Run a creature in an empty tank with full drive and measure how far it travels. */
function travel(genome: Genome, steps: number): number {
  const c = new Creature({
    id: 1,
    genome,
    origin: { x: 500, y: 500 },
    angle: 0,
    generation: 0,
    parentId: null,
    energy: 100,
    birthTime: 0,
    ageLimit: 999,
  });
  refreshPartTransforms(c.phenotype);
  const start = c.position();
  for (let i = 0; i < steps; i++) {
    c.intent = { drive: 1, turn: 0, bite: false, mate: false, state: "hunt" };
    c.energy = c.maxEnergy;
    stepPhysics(c, env, 1 / 60);
    refreshPartTransforms(c.phenotype);
  }
  return dist(start, c.position());
}

describe("locomotion modes", () => {
  it("each seed builds a valid phenotype carrying its mode + chainDepth", () => {
    const cases: Array<[() => Genome, LocomotionMode]> = [
      [() => seedEel(new Rng(1)), "undulate"],
      [() => seedFish(new Rng(2)), "fish"],
      [() => seedJelly(new Rng(3)), "pulse"],
      [() => seedAutotroph(new Rng(4)), "drift"],
    ];
    for (const [make, mode] of cases) {
      const g = make();
      expect(g.locomotion.mode).toBe(mode);
      const ph = buildPhenotype(g, { x: 0, y: 0 }, 0);
      expect(ph.maxChainDepth).toBeGreaterThanOrEqual(0);
      for (const seg of ph.segments) expect(seg.chainDepth).toBeGreaterThanOrEqual(0);
    }
  });

  it("active swim styles produce real displacement; the eel out-swims a static drifter", () => {
    const eel = travel(seedEel(new Rng(11)), 600);
    const fish = travel(seedFish(new Rng(12)), 600);
    const jelly = travel(seedJelly(new Rng(13)), 600);
    const autotroph = travel(seedAutotroph(new Rng(14)), 600);
    expect(eel).toBeGreaterThan(20);
    expect(fish).toBeGreaterThan(20);
    expect(jelly).toBeGreaterThan(20);
    // The immobile autotroph (drift, near-zero row power) barely moves.
    expect(eel).toBeGreaterThan(autotroph);
  });
});

describe("locomotion genetics", () => {
  it("mode can mutate and genomes stay valid", () => {
    const rng = new Rng(99);
    let g = seedGrazer(rng);
    let switched = false;
    for (let i = 0; i < 800; i++) {
      g = mutate(g, rng, 2);
      expect(["undulate", "fish", "pulse", "drift", "row"]).toContain(g.locomotion.mode);
      if (g.locomotion.mode !== "undulate") switched = true;
      // still builds.
      buildPhenotype(g, { x: 0, y: 0 }, 0);
    }
    expect(switched).toBe(true);
  });

  it("genome distance separates different swim styles", () => {
    const a = seedFish(new Rng(1));
    const b = { ...a, locomotion: { ...a.locomotion, mode: "pulse" as const } };
    expect(genomeDistance(a, b)).toBeGreaterThan(0);
  });

  it("serialization round-trips the locomotion block", () => {
    const g = seedJelly(new Rng(7));
    const back = deserializeGenome(serializeGenome(g));
    expect(back.locomotion).toEqual(g.locomotion);
  });

  it("rejects old (v1) genome files", () => {
    const v1 = JSON.stringify({ v: 1, genome: seedGrazer(new Rng(1)) });
    expect(() => deserializeGenome(v1)).toThrow(IncompatibleGenomeError);
  });
});
