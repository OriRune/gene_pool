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

export type DietLabel = "autotroph" | "herbivore" | "carnivore" | "omnivore";

export function dietLabel(g: Genome): DietLabel {
  // Strict trophic split: autotrophs are plants; everything else is classified
  // by what its mouth(s) prefer.
  if (g.trophic === "autotroph") return "autotroph";
  const bias = dietPreferenceOf(g);
  if (bias > 0.33) return "carnivore";
  if (bias < -0.33) return "herbivore";
  return "omnivore";
}
