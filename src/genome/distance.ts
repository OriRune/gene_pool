import type { Genome, PartType } from "./genome";

/**
 * Weighted genome distance, used for species classification and the builder's
 * "how different is this" feedback. Symmetric and 0 for identical genomes.
 *
 * Combines structural difference (part counts, segment count, materials),
 * dietary tendency, movement style, brain profile, and appearance.
 */
export function genomeDistance(a: Genome, b: Genome): number {
  let d = 0;
  d += Math.abs(a.segments.length - b.segments.length) * 1.5;
  d += muscleCount(a) !== muscleCount(b) ? Math.abs(muscleCount(a) - muscleCount(b)) * 0.8 : 0;

  // Part-count profile distance (per part type) — iterate the UNION of types in
  // both genomes so the metric is symmetric (a type only in b must still count).
  const pa = partProfile(a);
  const pb = partProfile(b);
  const types = new Set<PartType>([...(Object.keys(pa) as PartType[]), ...(Object.keys(pb) as PartType[])]);
  for (const t of types) d += Math.abs((pa[t] ?? 0) - (pb[t] ?? 0)) * 0.7;

  // Diet tendency (plant vs animal mouth efficiency).
  d += Math.abs(dietBias(a) - dietBias(b)) * 2;

  // The plant/animal divide is the major ecological split — a hard trophic
  // mismatch keeps autotrophs and heterotrophs in separate species.
  if (a.trophic !== b.trophic) d += 3;
  if (hasLeaf(a) !== hasLeaf(b)) d += 1.5;
  if (hasMouth(a) !== hasMouth(b)) d += 1.5;

  // Brain profile.
  d += vecDist(brainVec(a), brainVec(b)) * 1.0;

  // Appearance (hue wraps).
  d += hueDist(a.appearance.hue, b.appearance.hue) / 90;

  // Reproduction mode mismatch.
  if (a.reproduction !== b.reproduction) d += 1.5;

  // Locomotion style — a different way of swimming is a meaningful split.
  if (a.locomotion.mode !== b.locomotion.mode) d += 2;

  return d;
}

const muscleCount = (g: Genome): number => g.segments.filter((s) => s.muscle).length;
const hasLeaf = (g: Genome): boolean => g.segments.some((s) => s.parts.some((p) => p.type === "leaf"));
const hasMouth = (g: Genome): boolean => g.segments.some((s) => s.parts.some((p) => p.type === "mouth"));

function partProfile(g: Genome): Partial<Record<PartType, number>> {
  const out: Partial<Record<PartType, number>> = {};
  for (const s of g.segments) for (const p of s.parts) out[p.type] = (out[p.type] ?? 0) + 1;
  return out;
}

/** -1 = pure plant eater, +1 = pure animal eater, 0 = none/balanced. */
function dietBias(g: Genome): number {
  let plant = 0;
  let animal = 0;
  for (const s of g.segments)
    for (const p of s.parts)
      if (p.type === "mouth") {
        plant += p.params.plantEff ?? 0;
        animal += p.params.animalEff ?? 0;
      }
  const total = plant + animal;
  return total < 1e-6 ? 0 : (animal - plant) / total;
}

function brainVec(g: Genome): number[] {
  const b = g.brain;
  return [b.hungerUrgency, b.fearSensitivity, b.matePriority, b.aggression, b.lightPreference, b.riskTolerance, b.wander];
}

function vecDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

function hueDist(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
