/**
 * The genome is the single source of truth for a creature. Body, behavior, and
 * appearance are all derived from it. It is a plain serializable object tree so
 * it can be saved, shared, mutated, and diffed cheaply.
 *
 * Designed for the full vision: new part types are added to PART_TYPES + the
 * part registry without changing this shape.
 */

export const PART_TYPES = [
  "mouth",
  "eye",
  "chemosensor",
  "leaf",
  "fin",
  "spike",
  "plate",
  "storage",
  "digestive",
  "bud",
  "sexual",
  "toxin",
] as const;
export type PartType = (typeof PART_TYPES)[number];

export type Material = "soft" | "rigid" | "shell";

/** A tuned organ attached to a body segment. Params are part-specific (see partRegistry). */
export interface PartGene {
  type: PartType;
  /** Position along the segment, 0 (base) .. 1 (tip). */
  along: number;
  /** Which side of the segment, -1 or +1 (lateral placement / symmetry). */
  side: number;
  /** Facing direction relative to the segment axis, radians (mouth/eye direction). */
  facing: number;
  /** Part-specific tuned stats, clamped by the registry. */
  params: Record<string, number>;
}

/** Muscle driving a segment's joint to its parent. */
export interface MuscleGene {
  strength: number;
  /** Oscillation frequency (Hz-ish in sim time). */
  rhythm: number;
  /** Phase offset, enables coordinated traveling waves down a body. */
  phase: number;
  /** Max bend amplitude (radians). */
  flexRange: number;
}

/** One articulated body segment. */
export interface SegmentGene {
  /** Index of the parent segment, or -1 for the root. */
  parent: number;
  length: number;
  width: number;
  /** Rest angle relative to the parent segment's direction (radians). */
  angle: number;
  material: Material;
  /** Muscle on the joint to the parent (root has none). */
  muscle: MuscleGene | null;
  parts: PartGene[];
}

/** Weighted-desire brain. Each weight scales an urge; the strongest urge wins. */
export interface BrainGenes {
  hungerUrgency: number;
  fearSensitivity: number;
  matePriority: number;
  aggression: number;
  lightPreference: number;
  riskTolerance: number;
  wander: number;
}

export interface MetabolismGenes {
  baseDrain: number;
  digestPlant: number;
  digestAnimal: number;
  tempPreference: number;
  tempTolerance: number;
  lightPreference: number;
  growthSpeed: number;
  /** Energy fraction (0..1) at which the creature attempts to reproduce. */
  reproThreshold: number;
  healRate: number;
}

export interface AppearanceGenes {
  hue: number; // 0..360
  saturation: number; // 0..1
  lightness: number; // 0..1
  pattern: number; // stylization seed
  /** Pattern style: 0 none, 1 stripes, 2 spots, 3 edge-banding. */
  patternKind: number;
  transparency: number; // 0..1
}

/** How a creature propels itself. Evolvable; applied to the free-form body. */
export type LocomotionMode = "undulate" | "fish" | "pulse" | "drift";
export const LOCOMOTION_MODES: LocomotionMode[] = ["undulate", "fish", "pulse", "drift"];

export interface LocomotionGenes {
  mode: LocomotionMode;
  /** Fish/eel: how strongly thrust concentrates toward the tail (0..1). */
  tailBias: number;
  /** Pulse: contraction frequency multiplier. */
  pulseRate: number;
  /** Drift: steady rowing thrust from cilia/fins (0..1). */
  rowPower: number;
}

export interface Genome {
  segments: SegmentGene[];
  brain: BrainGenes;
  metabolism: MetabolismGenes;
  appearance: AppearanceGenes;
  locomotion: LocomotionGenes;
  /** Reproduction style available to this lineage. */
  reproduction: "asexual" | "sexual" | "both";
}

export const cloneGenome = (g: Genome): Genome =>
  JSON.parse(JSON.stringify(g)) as Genome;

export const defaultLocomotion = (): LocomotionGenes => ({
  mode: "undulate",
  tailBias: 0.5,
  pulseRate: 1,
  rowPower: 0.4,
});

/**
 * Fill any missing fields with safe defaults so an in-memory genome never
 * crashes morphogenesis/physics (e.g. a hand-built or partially-mutated one).
 * NOT a file migration — old serialized files are rejected by version (see
 * serialize.ts); this only hardens runtime robustness.
 */
export function normalizeGenome(g: Genome): Genome {
  if (!g.locomotion) g.locomotion = defaultLocomotion();
  if (g.appearance && g.appearance.patternKind === undefined) g.appearance.patternKind = 0;
  return g;
}
