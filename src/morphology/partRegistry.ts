import type { PartType } from "../genome/genome";

/**
 * Defines each body part once: its physical contribution, maintenance cost, and
 * tunable parameters (with clamp ranges). Adding a new part to the full vision
 * means adding an entry here — the simulation systems read these definitions
 * rather than hard-coding per-part behavior.
 */
export interface PartDef {
  type: PartType;
  /** Mass contributed (before per-part size scaling). */
  mass: number;
  /** Drag contributed. */
  drag: number;
  /** Buoyancy contributed (positive floats, negative sinks). */
  buoyancy: number;
  /** Baseline maintenance energy cost per sim-second. */
  maintenance: number;
  /** Default param values for a freshly grown part. */
  defaults: Record<string, number>;
  /** [min, max] clamp for each param; mutation and morphogenesis respect these. */
  clamps: Record<string, [number, number]>;
}

const def = (d: PartDef): PartDef => d;

export const PART_REGISTRY: Record<PartType, PartDef> = {
  mouth: def({
    type: "mouth",
    mass: 0.4,
    drag: 0.2,
    buoyancy: 0,
    maintenance: 0.02,
    defaults: { biteForce: 1, biteWidth: 0.5, biteSpeed: 1, plantEff: 0.5, animalEff: 0.5, suction: 0 },
    clamps: {
      biteForce: [0.1, 4],
      biteWidth: [0.1, 1.5],
      biteSpeed: [0.2, 3],
      plantEff: [0, 1],
      animalEff: [0, 1],
      suction: [0, 1],
    },
  }),
  eye: def({
    type: "eye",
    mass: 0.15,
    drag: 0.05,
    buoyancy: 0,
    maintenance: 0.04,
    defaults: { range: 80, fov: 1.2, motionSens: 0.5, redChan: 0.5, greenChan: 0.5, blueChan: 0.5 },
    clamps: {
      range: [10, 260],
      fov: [0.2, 3.1],
      motionSens: [0, 1],
      redChan: [0, 1],
      greenChan: [0, 1],
      blueChan: [0, 1],
    },
  }),
  chemosensor: def({
    type: "chemosensor",
    mass: 0.1,
    drag: 0.02,
    buoyancy: 0,
    maintenance: 0.015,
    defaults: { range: 120, sensitivity: 0.5 },
    clamps: { range: [20, 320], sensitivity: [0, 1] },
  }),
  leaf: def({
    type: "leaf",
    mass: 0.2,
    drag: 0.6,
    buoyancy: 0.1,
    maintenance: 0.01,
    defaults: { area: 1, efficiency: 0.5 },
    clamps: { area: [0.2, 4], efficiency: [0.1, 1] },
  }),
  fin: def({
    type: "fin",
    mass: 0.15,
    drag: 0.35,
    buoyancy: 0.02,
    maintenance: 0.008,
    defaults: { size: 1, stiffness: 0.5 },
    clamps: { size: [0.3, 3], stiffness: [0.1, 1] },
  }),
  spike: def({
    type: "spike",
    mass: 0.25,
    drag: 0.15,
    buoyancy: -0.05,
    maintenance: 0.008,
    defaults: { sharpness: 1, length: 1 },
    clamps: { sharpness: [0.2, 3], length: [0.3, 3] },
  }),
  plate: def({
    type: "plate",
    mass: 0.8,
    drag: 0.1,
    buoyancy: -0.2,
    maintenance: 0.012,
    defaults: { hardness: 1 },
    clamps: { hardness: [0.3, 4] },
  }),
  storage: def({
    type: "storage",
    mass: 0.5,
    drag: 0.1,
    buoyancy: 0,
    maintenance: 0.005,
    defaults: { capacity: 20 },
    clamps: { capacity: [5, 120] },
  }),
  digestive: def({
    type: "digestive",
    mass: 0.3,
    drag: 0.02,
    buoyancy: 0,
    maintenance: 0.01,
    defaults: { plantBoost: 0.5, animalBoost: 0.5 },
    clamps: { plantBoost: [0, 1], animalBoost: [0, 1] },
  }),
  bud: def({
    type: "bud",
    mass: 0.2,
    drag: 0.05,
    buoyancy: 0,
    maintenance: 0.006,
    defaults: { offspringSize: 0.7, frequency: 0.5, mutationBoost: 0.5 },
    clamps: { offspringSize: [0.3, 1], frequency: [0.1, 1], mutationBoost: [0, 1] },
  }),
  sexual: def({
    type: "sexual",
    mass: 0.25,
    drag: 0.05,
    buoyancy: 0,
    maintenance: 0.01,
    defaults: { compatibility: 0.5, mateDetection: 0.5, display: 0.5 },
    clamps: { compatibility: [0, 1], mateDetection: [0, 1], display: [0, 1] },
  }),
  toxin: def({
    type: "toxin",
    mass: 0.2,
    drag: 0.03,
    buoyancy: 0,
    maintenance: 0.02,
    defaults: { potency: 1 },
    clamps: { potency: [0.2, 3] },
  }),
};

/** Material physical properties (per unit area), used by morphogenesis. */
export const MATERIAL_PROPS = {
  soft: { density: 0.8, drag: 1.0, buoyancy: 0.05, maintenance: 0.004, armor: 0.1, edible: 1.0 },
  rigid: { density: 1.4, drag: 0.7, buoyancy: -0.1, maintenance: 0.006, armor: 0.5, edible: 0.5 },
  shell: { density: 2.0, drag: 0.5, buoyancy: -0.25, maintenance: 0.008, armor: 2.0, edible: 0.2 },
} as const;
