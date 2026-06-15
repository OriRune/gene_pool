import type { Creature } from "./creature";
import type { Genome } from "../genome/genome";
import { cloneGenome } from "../genome/genome";
import { mutate } from "../genome/mutation";
import type { Rng } from "../core/rng";
import { fromAngle, type Vec2 } from "../core/vec2";

export interface OffspringSpec {
  genome: Genome;
  origin: Vec2;
  angle: number;
  energy: number;
  parentId: number;
  generation: number;
}

const REPRO_COOLDOWN = 6;

/**
 * Reproduction. Budding (asexual) clones + mutates the parent's genome; sexual
 * reproduction crosses two compatible genomes for more variety at the cost of
 * needing a nearby mate. A lineage with both can fall back to budding.
 */
export function tryReproduce(c: Creature, rng: Rng, mutationRate: number): OffspringSpec | null {
  if (c.reproCooldown > 0) return null;
  if (c.energyFraction() < c.genome.metabolism.reproThreshold) return null;

  const mode = c.genome.reproduction;
  const mate = c.perception.mateRef;
  const canSexual = (mode === "sexual" || mode === "both") && c.phenotype.hasSexual;
  const canBud = (mode === "asexual" || mode === "both") && c.phenotype.hasBud;

  // Prefer sexual when a mate is in contact; otherwise bud if able.
  if (canSexual && mate && mate.alive && c.perception.mateDist < contactRange(c, mate)) {
    return spawn(c, crossover(c.genome, mate.genome, rng), rng, mutationRate, mate);
  }
  if (canBud) {
    return spawn(c, cloneGenome(c.genome), rng, mutationRate, null);
  }
  // Sexual-only with no mate: fall back to budding-by-fragmentation rarely so
  // the lineage isn't doomed when isolated.
  if (canSexual && c.energyFraction() > 0.92) {
    return spawn(c, cloneGenome(c.genome), rng, mutationRate, null);
  }
  return null;
}

function spawn(
  parent: Creature,
  baseGenome: Genome,
  rng: Rng,
  mutationRate: number,
  mate: Creature | null,
): OffspringSpec {
  const budFreq = budParams(parent);
  const rate = mutationRate * (1 + budFreq.mutationBoost);
  const genome = mutate(baseGenome, rng, rate);

  const sizeFrac = budFreq.offspringSize;
  const cost = parent.maxEnergy * 0.45 * sizeFrac;
  parent.energy -= cost;
  parent.reproCooldown = REPRO_COOLDOWN;
  parent.offspringCount++;
  if (mate) {
    mate.energy -= cost * 0.4;
    mate.reproCooldown = REPRO_COOLDOWN;
  }

  const pos = parent.position();
  const angle = rng.range(0, Math.PI * 2);
  const offset = fromAngle(angle, parent.phenotype.boundRadius + 8);

  return {
    genome,
    origin: { x: pos.x + offset.x, y: pos.y + offset.y },
    angle,
    energy: cost * 0.8,
    parentId: parent.id,
    generation: parent.generation + 1,
  };
}

/** Single-point crossover over the segment list plus per-field gene mixing. */
function crossover(a: Genome, b: Genome, rng: Rng): Genome {
  const child = cloneGenome(a);
  // Mix segments: take a prefix from A and a suffix from B where indices align.
  const cut = rng.int(1, Math.max(2, Math.min(a.segments.length, b.segments.length)));
  for (let i = cut; i < child.segments.length; i++) {
    if (b.segments[i]) child.segments[i] = JSON.parse(JSON.stringify(b.segments[i]));
  }
  // Blend scalar gene blocks.
  child.brain = blend(a.brain, b.brain, rng);
  child.metabolism = blend(a.metabolism, b.metabolism, rng);
  child.appearance = blend(a.appearance, b.appearance, rng);
  return child;
}

function blend<T extends object>(a: T, b: T, rng: Rng): T {
  const out: Record<string, number> = {};
  const ar = a as Record<string, number>;
  const br = b as Record<string, number>;
  for (const k of Object.keys(ar)) out[k] = rng.chance(0.5) ? ar[k] : br[k];
  return out as unknown as T;
}

function budParams(c: Creature): { offspringSize: number; frequency: number; mutationBoost: number } {
  for (const seg of c.phenotype.segments)
    for (const p of seg.parts)
      if (p.def.type === "bud")
        return {
          offspringSize: p.gene.params.offspringSize ?? 0.7,
          frequency: p.gene.params.frequency ?? 0.5,
          mutationBoost: p.gene.params.mutationBoost ?? 0.5,
        };
  return { offspringSize: 0.7, frequency: 0.5, mutationBoost: 0.5 };
}

function contactRange(a: Creature, b: Creature): number {
  return a.phenotype.boundRadius + b.phenotype.boundRadius + 10;
}
