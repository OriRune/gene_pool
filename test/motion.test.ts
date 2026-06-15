import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedGrazer, seedEel, seedFish, seedRower, seedAutotroph } from "../src/genome/genes";
import { Creature } from "../src/sim/creature";
import { Environment } from "../src/sim/environment";
import { stepPhysics } from "../src/sim/physics";
import { refreshPartTransforms } from "../src/morphology/builder";
import { dist, type Vec2 } from "../src/core/vec2";
import type { Genome } from "../src/genome/genome";

const env = new Environment({
  worldWidth: 4000, worldHeight: 4000, dayLength: 60, seasonLength: 4,
  baseTemperature: 0.5, currentStrength: 0, mutationRate: 1, carryingCapacity: 200,
});

function run(genome: Genome, seedAngle: number) {
  const c = new Creature({
    id: 1, genome, origin: { x: 2000, y: 2000 }, angle: seedAngle,
    generation: 0, parentId: null, energy: 100, birthTime: 0, ageLimit: 9999,
  });
  refreshPartTransforms(c.phenotype);
  const start: Vec2 = { ...c.position() };
  let maxStep = 0;
  let prev: Vec2 = { ...start };
  for (let i = 0; i < 300; i++) {
    c.intent = { drive: 1, turn: 0, bite: false, mate: false, state: "hunt" };
    c.energy = c.maxEnergy;
    stepPhysics(c, env, 1 / 60);
    refreshPartTransforms(c.phenotype);
    const p = c.position();
    maxStep = Math.max(maxStep, dist(prev, p));
    prev = p;
    for (const n of c.phenotype.nodes) {
      expect(Number.isFinite(n.pos.x)).toBe(true);
      expect(Number.isFinite(n.pos.y)).toBe(true);
    }
  }
  const end = c.position();
  const mvx = end.x - start.x;
  const mvy = end.y - start.y;
  const forward = mvx * Math.cos(c.heading) + mvy * Math.sin(c.heading) > 0;
  return { forward, disp: dist(start, end), maxStep, c };
}

describe("locomotion motion fixes", () => {
  it("most swimmers move forward (nose-first) from a random start", () => {
    for (const make of [seedGrazer, seedEel, seedFish, seedRower]) {
      let fwd = 0;
      const n = 24;
      for (let s = 0; s < n; s++) fwd += run(make(new Rng(s + 1)), (s / n) * Math.PI * 2).forward ? 1 : 0;
      expect(fwd).toBeGreaterThanOrEqual(Math.ceil(n * 0.7)); // >=70% forward
    }
  });

  it("no body teleports — per-step centroid motion stays bounded", () => {
    for (const make of [seedEel, seedFish, seedGrazer, seedRower]) {
      for (let s = 0; s < 12; s++) {
        const r = run(make(new Rng(s * 3 + 1)), s);
        expect(r.maxStep).toBeLessThan(10); // clamp is ~7px/step at the node level
      }
    }
  });

  it("a rower produces real forward displacement", () => {
    const r = run(seedRower(new Rng(5)), 0.3);
    expect(r.disp).toBeGreaterThan(40);
  });
});

describe("rooted autotrophs", () => {
  it("stay near their anchor instead of swimming away", () => {
    const c = new Creature({
      id: 1, genome: seedAutotroph(new Rng(2)), origin: { x: 500, y: 500 }, angle: 0,
      generation: 0, parentId: null, energy: 100, birthTime: 0, ageLimit: 9999,
    });
    refreshPartTransforms(c.phenotype);
    for (let i = 0; i < 600; i++) {
      c.intent = { drive: 1, turn: 0.5, bite: false, mate: false, state: "wander" };
      stepPhysics(c, env, 1 / 60);
    }
    // The base segment holds fast at the anchor (small sway only).
    const base = c.phenotype.nodes[c.phenotype.segments[0].baseNode].pos;
    expect(dist(base, c.anchor)).toBeLessThan(8);
  });
});
