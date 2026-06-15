import type {
  Genome,
  SegmentGene,
  PartGene,
  PartType,
  BrainGenes,
  MetabolismGenes,
  AppearanceGenes,
  LocomotionGenes,
} from "./genome";
import { PART_REGISTRY } from "../morphology/partRegistry";
import type { Rng } from "../core/rng";

export const defaultBrain = (): BrainGenes => ({
  hungerUrgency: 1,
  fearSensitivity: 1,
  matePriority: 0.6,
  aggression: 0.3,
  lightPreference: 0.5,
  riskTolerance: 0.5,
  wander: 0.4,
});

export const defaultMetabolism = (): MetabolismGenes => ({
  baseDrain: 0.05,
  digestPlant: 0.6,
  digestAnimal: 0.4,
  tempPreference: 0.5,
  tempTolerance: 0.35,
  lightPreference: 0.5,
  growthSpeed: 0.5,
  reproThreshold: 0.7,
  healRate: 0.3,
});

const defaultAppearance = (rng: Rng): AppearanceGenes => ({
  hue: rng.range(0, 360),
  saturation: rng.range(0.4, 0.9),
  lightness: rng.range(0.4, 0.7),
  pattern: rng.range(0, 1),
  patternKind: rng.int(0, 4),
  transparency: rng.range(0, 0.25),
});

const loco = (mode: LocomotionGenes["mode"], over: Partial<LocomotionGenes> = {}): LocomotionGenes => ({
  mode,
  tailBias: over.tailBias ?? 0.5,
  pulseRate: over.pulseRate ?? 1,
  rowPower: over.rowPower ?? 0.4,
});

/** Build a part gene with registry defaults, then apply overrides. */
export function makePart(type: PartType, overrides: Partial<PartGene> = {}): PartGene {
  const def = PART_REGISTRY[type];
  return {
    type,
    along: overrides.along ?? 0.5,
    side: overrides.side ?? 1,
    facing: overrides.facing ?? 0,
    params: { ...def.defaults, ...(overrides.params ?? {}) },
  };
}

const leaf = (along: number, side: 1 | -1, area = 1.4): PartGene =>
  makePart("leaf", { along, side, params: { area, efficiency: 0.7 } });

/** Wrap plant segments into a rooted autotroph genome (green/teal, no muscles). */
function plantGenome(rng: Rng, segments: SegmentGene[]): Genome {
  // Drop a bud on a leafy tip segment so it can reproduce.
  const tip = segments[segments.length - 1] ?? segments[0];
  tip.parts.push(makePart("bud", { along: 1, params: { offspringSize: 0.8, frequency: 0.5, mutationBoost: 0.4 } }));
  return {
    segments,
    brain: { ...defaultBrain(), lightPreference: 1, wander: 0 },
    metabolism: { ...defaultMetabolism(), baseDrain: 0.02, growthSpeed: 0.35 },
    appearance: { ...defaultAppearance(rng), hue: rng.range(95, 165), saturation: rng.range(0.5, 0.85), patternKind: 0 },
    locomotion: loco("drift"),
    trophic: "autotroph",
    reproduction: "asexual",
  };
}

const SOFT = "soft" as const;

/** Radial rosette / anemone: short fronds fanning out around a hub. */
function seedRosette(rng: Rng): Genome {
  const hub: SegmentGene = { parent: -1, length: 5, width: 8, angle: -Math.PI / 2, material: SOFT, muscle: null, parts: [] };
  const segs = [hub];
  const n = rng.int(5, 8);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * (Math.PI / (n + 1));
    segs.push({ parent: 0, length: rng.range(7, 11), width: rng.range(2, 3.5), angle: a, material: SOFT, muscle: null, parts: [leaf(1, a >= -Math.PI / 2 ? 1 : -1, rng.range(1, 1.8))] });
  }
  return plantGenome(rng, segs);
}

/** Branching coral / shrub: a stem that forks into leaf-tipped branches. */
function seedBrancher(rng: Rng): Genome {
  const segs: SegmentGene[] = [{ parent: -1, length: 11, width: 5, angle: -Math.PI / 2, material: SOFT, muscle: null, parts: [] }];
  const branches = rng.int(2, 4);
  for (let i = 0; i < branches; i++) {
    const a = rng.range(-0.8, 0.8);
    segs.push({ parent: 0, length: rng.range(8, 12), width: 3.5, angle: a, material: SOFT, muscle: null, parts: [leaf(1, a >= 0 ? 1 : -1, 1.3)] });
    if (rng.chance(0.6)) {
      const pi = segs.length - 1;
      const a2 = a + rng.range(-0.7, 0.7);
      segs.push({ parent: pi, length: rng.range(6, 9), width: 2.5, angle: a2, material: SOFT, muscle: null, parts: [leaf(1, a2 >= 0 ? 1 : -1, 1.1)] });
    }
  }
  return plantGenome(rng, segs);
}

/** Kelp strand: a tall stalk with fronds along its length, swaying. */
function seedKelp(rng: Rng): Genome {
  const segs: SegmentGene[] = [];
  const n = rng.int(4, 6);
  for (let i = 0; i < n; i++) {
    segs.push({
      parent: i - 1,
      length: rng.range(9, 13),
      width: 3.5 - i * 0.3,
      angle: i === 0 ? -Math.PI / 2 : rng.gaussian(0, 0.15),
      material: SOFT,
      muscle: null,
      parts: i === 0 ? [] : [leaf(0.6, i % 2 === 0 ? 1 : -1, rng.range(1.2, 2))],
    });
  }
  return plantGenome(rng, segs);
}

/** Clustered algae mat: a hub with many short leafy lobes. */
function seedMat(rng: Rng): Genome {
  const segs: SegmentGene[] = [{ parent: -1, length: 4, width: 9, angle: 0, material: SOFT, muscle: null, parts: [leaf(0.5, 1, 1.4)] }];
  const lobes = rng.int(4, 7);
  for (let i = 0; i < lobes; i++) {
    const a = rng.range(0, Math.PI * 2);
    segs.push({ parent: 0, length: rng.range(4, 7), width: rng.range(3, 5), angle: a, material: SOFT, muscle: null, parts: [leaf(1, a < Math.PI ? 1 : -1, rng.range(0.9, 1.5))] });
  }
  return plantGenome(rng, segs);
}

/** Unstructured weed: a couple of random leafy segments (room for oddballs). */
function seedWeed(rng: Rng): Genome {
  const segs: SegmentGene[] = [{ parent: -1, length: rng.range(8, 12), width: rng.range(5, 8), angle: -Math.PI / 2, material: SOFT, muscle: null, parts: [leaf(0.7, 1, 1.5), leaf(0.9, -1, 1.3)] }];
  if (rng.chance(0.7)) segs.push({ parent: 0, length: rng.range(6, 10), width: rng.range(4, 7), angle: rng.gaussian(0, 0.6), material: SOFT, muscle: null, parts: [leaf(0.6, 1, 1.6)] });
  return plantGenome(rng, segs);
}

const PLANT_SEEDS: Array<(rng: Rng) => Genome> = [seedRosette, seedBrancher, seedKelp, seedMat, seedWeed];

/** A rooted photosynthetic autotroph — the base of the food web (varied forms). */
export function seedAutotroph(rng: Rng): Genome {
  return rng.pick(PLANT_SEEDS)(rng);
}

/** A simple motile proto-grazer: a two-segment body with a tail muscle, an eye, and a mouth. */
export function seedGrazer(rng: Rng): Genome {
  const head: SegmentGene = {
    parent: -1,
    length: 15,
    width: 6,
    angle: 0,
    material: "soft",
    muscle: null,
    parts: [
      makePart("eye", { along: 0.2, side: 1, facing: 0, params: { range: 90, fov: 1.4, greenChan: 0.9, motionSens: 0.6 } }),
      makePart("mouth", { along: 0, side: 1, facing: Math.PI, params: { biteForce: 1, plantEff: 0.8, animalEff: 0.2 } }),
      makePart("chemosensor", { along: 0.5, side: 1, params: { range: 130, sensitivity: 0.6 } }),
    ],
  };
  const tail: SegmentGene = {
    parent: 0,
    length: 14,
    width: 4,
    angle: 0,
    material: "soft",
    muscle: { strength: 1.2, rhythm: 2.4, phase: 0, flexRange: 0.7 },
    parts: [makePart("bud", { along: 1, params: { offspringSize: 0.7, frequency: 0.5, mutationBoost: 0.5 } })],
  };
  return {
    segments: [head, tail],
    brain: { ...defaultBrain(), hungerUrgency: 1.2, wander: 0.5 },
    metabolism: defaultMetabolism(),
    appearance: { ...defaultAppearance(rng), hue: rng.range(20, 60) },
    locomotion: loco("undulate", { tailBias: 0.6 }),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}

/** A long serpentine eel: many flexible segments rippling head-to-tail. */
export function seedEel(rng: Rng): Genome {
  const segs: SegmentGene[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    segs.push({
      parent: i - 1,
      length: 11,
      width: i === 0 ? 5.5 : 4.5 - i * 0.35,
      angle: 0,
      material: "soft",
      muscle: i === 0 ? null : { strength: 1.1, rhythm: 2.2, phase: 0, flexRange: 0.85 },
      parts:
        i === 0
          ? [
              makePart("eye", { along: 0.2, side: 1, params: { range: 95, fov: 1.2 } }),
              makePart("mouth", { along: 0, facing: Math.PI, params: { biteForce: 1.1, plantEff: 0.4, animalEff: 0.6 } }),
              makePart("chemosensor", { along: 0.5, params: { range: 150 } }),
            ]
          : i === n - 1
            ? [makePart("bud", { along: 1, params: { offspringSize: 0.6, frequency: 0.5 } })]
            : [],
    });
  }
  return {
    segments: segs,
    brain: { ...defaultBrain(), hungerUrgency: 1.3, aggression: 0.5, wander: 0.4 },
    metabolism: defaultMetabolism(),
    appearance: { ...defaultAppearance(rng), hue: rng.range(185, 215), patternKind: 1 },
    locomotion: loco("undulate", { tailBias: 0.45 }),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}

/** A darting fish: a stiff body with a beating caudal fin and steering pectorals. */
export function seedFish(rng: Rng): Genome {
  const body: SegmentGene = {
    parent: -1,
    length: 16,
    width: 8,
    angle: 0,
    material: "soft",
    muscle: null,
    parts: [
      makePart("eye", { along: 0.25, side: 1, params: { range: 110, fov: 1.6, motionSens: 0.7 } }),
      makePart("eye", { along: 0.25, side: -1, params: { range: 110, fov: 1.6, motionSens: 0.7 } }),
      makePart("mouth", { along: 0, facing: Math.PI, params: { biteForce: 1.2, plantEff: 0.5, animalEff: 0.6 } }),
      makePart("fin", { along: 0.6, side: 1, facing: 0.6, params: { size: 1.1, stiffness: 0.6 } }),
      makePart("fin", { along: 0.6, side: -1, facing: -0.6, params: { size: 1.1, stiffness: 0.6 } }),
    ],
  };
  const tail: SegmentGene = {
    parent: 0,
    length: 12,
    width: 4,
    angle: 0,
    material: "soft",
    muscle: { strength: 1.6, rhythm: 3.2, phase: 0, flexRange: 0.9 },
    parts: [
      makePart("fin", { along: 1, side: 1, facing: 0, params: { size: 1.6, stiffness: 0.8 } }),
      makePart("bud", { along: 1, params: { offspringSize: 0.7, frequency: 0.5 } }),
    ],
  };
  return {
    segments: [body, tail],
    brain: { ...defaultBrain(), hungerUrgency: 1.3, fearSensitivity: 1.2, wander: 0.4 },
    metabolism: defaultMetabolism(),
    appearance: { ...defaultAppearance(rng), hue: rng.range(200, 260), patternKind: 2 },
    locomotion: loco("fish", { tailBias: 0.85 }),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}

/** A pulsing jelly: a hub with short radial segments forming a bell that jets. */
export function seedJelly(rng: Rng): Genome {
  const segs: SegmentGene[] = [
    { parent: -1, length: 7, width: 12, angle: 0, material: "soft", muscle: null, parts: [makePart("chemosensor", { along: 0.5, params: { range: 120 } })] },
  ];
  // Radial skirt segments around the hub form the bell.
  const spokes = 5;
  for (let i = 0; i < spokes; i++) {
    const a = -Math.PI / 2 + (i - (spokes - 1) / 2) * 0.5;
    segs.push({
      parent: 0,
      length: 11,
      width: 3,
      angle: a,
      material: "soft",
      muscle: { strength: 0.9, rhythm: 1.4, phase: 0, flexRange: 0.5 },
      parts: i === Math.floor(spokes / 2) ? [makePart("mouth", { along: 0.5, params: { plantEff: 0.5, animalEff: 0.5 } })] : [],
    });
  }
  segs[1].parts.push(makePart("bud", { along: 1, params: { offspringSize: 0.7, frequency: 0.5 } }));
  return {
    segments: segs,
    brain: { ...defaultBrain(), hungerUrgency: 0.9, lightPreference: 0.7, wander: 0.6 },
    metabolism: { ...defaultMetabolism(), baseDrain: 0.04 },
    appearance: { ...defaultAppearance(rng), hue: rng.range(270, 330), transparency: rng.range(0.25, 0.45), patternKind: 0 },
    locomotion: loco("pulse", { pulseRate: 1 }),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}

/** A rower: a body with a bilateral pair of finned side arms that sweep to row. */
export function seedRower(rng: Rng): Genome {
  const body: SegmentGene = {
    parent: -1,
    length: 13,
    width: 7,
    angle: 0,
    material: "soft",
    muscle: null,
    parts: [
      makePart("eye", { along: 0.2, side: 1, params: { range: 100, fov: 1.5 } }),
      makePart("eye", { along: 0.2, side: -1, params: { range: 100, fov: 1.5 } }),
      makePart("mouth", { along: 0, facing: Math.PI, params: { biteForce: 1, plantEff: 0.6, animalEff: 0.4 } }),
      makePart("bud", { along: 1, params: { offspringSize: 0.7, frequency: 0.5 } }),
    ],
  };
  // A mirrored pair of side arms, each tipped with a broad fin (the oars).
  const arm = (side: 1 | -1): SegmentGene => ({
    parent: 0,
    length: 10,
    width: 3,
    angle: side * 1.2,
    material: "soft",
    muscle: { strength: 1.3, rhythm: 2, phase: 0, flexRange: 0.9 },
    parts: [makePart("fin", { along: 1, side, facing: side * 1.2, params: { size: 1.8, stiffness: 0.7 } })],
  });
  return {
    segments: [body, arm(1), arm(-1)],
    brain: { ...defaultBrain(), hungerUrgency: 1.1, wander: 0.45 },
    metabolism: defaultMetabolism(),
    appearance: { ...defaultAppearance(rng), hue: rng.range(25, 55), patternKind: 2 },
    locomotion: loco("row", { rowPower: 0.7 }),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}
