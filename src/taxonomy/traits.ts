import type { Genome } from "../genome/genome";

/** Genome-level diet preference: -1 plant .. +1 animal (mirrors senses.dietPreference). */
export function dietPreferenceOf(g: Genome): number {
  let plant = 0;
  let animal = 0;
  for (const s of g.segments)
    for (const p of s.parts)
      if (p.type === "mouth") {
        plant += p.params.plantEff ?? 0;
        animal += p.params.animalEff ?? 0;
      }
  const t = plant + animal;
  return t < 1e-6 ? 0 : (animal - plant) / t;
}

export type DietLabel = "autotroph" | "herbivore" | "carnivore" | "omnivore" | "mixotroph";

export function dietLabel(g: Genome): DietLabel {
  const hasLeaf = g.segments.some((s) => s.parts.some((p) => p.type === "leaf"));
  const hasMouth = g.segments.some((s) => s.parts.some((p) => p.type === "mouth"));
  if (hasLeaf && !hasMouth) return "autotroph";
  if (hasLeaf && hasMouth) return "mixotroph";
  const bias = dietPreferenceOf(g);
  if (bias > 0.33) return "carnivore";
  if (bias < -0.33) return "herbivore";
  return "omnivore";
}
