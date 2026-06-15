import type { Genome } from "../genome/genome";
import { buildPhenotype } from "../morphology/builder";

/**
 * Builder validation (the concept's risk mitigation: "make the builder forgiving
 * — test whether a creature can move, eat, and reproduce before release"). Each
 * warning explains a likely failure so custom creation is less frustrating.
 */
export interface Warning {
  level: "error" | "warn" | "info";
  text: string;
}

export function validateGenome(genome: Genome): Warning[] {
  const out: Warning[] = [];
  const ph = buildPhenotype(genome, { x: 0, y: 0 }, 0);

  const hasMouth = ph.hasMouth;
  const hasLeaf = ph.hasLeaf;
  const hasEye = ph.hasEye;
  const hasChem = ph.hasChemosensor;
  const hasBud = ph.hasBud;
  const hasSexual = ph.hasSexual;
  const muscleCount = genome.segments.filter((s) => s.muscle).length;

  // Energy source.
  if (!hasMouth && !hasLeaf)
    out.push({ level: "error", text: "No energy source — add a mouth or a leaf." });
  if (!hasMouth) out.push({ level: "info", text: "No mouth — relies entirely on photosynthesis." });

  // Reproduction.
  if (!hasBud && !hasSexual)
    out.push({ level: "error", text: "Cannot reproduce — add a budding node or sexual organ." });
  if ((genome.reproduction === "sexual" || genome.reproduction === "both") && !hasSexual)
    out.push({ level: "warn", text: "Sexual mode set but no sexual organ — will fall back to budding." });

  // Senses.
  if (!hasEye && !hasChem)
    out.push({ level: "warn", text: "No sensory organs — cannot find food, mates, or threats." });

  // Mobility.
  if (hasMouth && muscleCount === 0 && !hasLeaf)
    out.push({ level: "warn", text: "No muscles — a feeder that cannot move toward food." });

  // Drag / mass relative to propulsion.
  const finArea = ph.segments.reduce((n, s) => n + s.finArea, 0);
  const propulsion = muscleCount * 1 + finArea;
  if (propulsion > 0 && ph.totalMass / (propulsion + 0.5) > 12)
    out.push({ level: "warn", text: "Too heavy to swim efficiently — add muscle/fins or trim mass." });

  // Upkeep.
  if (ph.maintenanceCost > 1.2)
    out.push({ level: "warn", text: "High energy drain — many costly parts to maintain." });

  // Shaded / weak photosynthesis.
  if (hasLeaf && ph.photoArea < 0.4)
    out.push({ level: "info", text: "Photosynthetic parts are weak — little energy from light." });

  if (out.every((w) => w.level === "info"))
    out.unshift({ level: "info", text: "Looks viable — can move, eat, and reproduce." });

  return out;
}

export function isReleasable(warnings: Warning[]): boolean {
  return !warnings.some((w) => w.level === "error");
}
