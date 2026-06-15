import type { Genome } from "../genome/genome";
import type { Phenotype } from "../morphology/phenotype";
import { buildPhenotype } from "../morphology/builder";
import { phenotypeCentroid as centroid } from "../morphology/phenotype";
import type { Vec2 } from "../core/vec2";
import type { DeathCause } from "./events";

export interface BrainIntent {
  /** Forward swim drive 0..1 (scales muscle amplitude). */
  drive: number;
  /** Steering -1..1 (curls the body to turn). */
  turn: number;
  /** Attempt to bite this step. */
  bite: boolean;
  /** Seeking a mate this step. */
  mate: boolean;
  /** Dominant urge label, for the inspector. */
  state: string;
}

/**
 * A living organism. Pure simulation state — holds its genome, the derived
 * phenotype body, energy/age, lineage ids, and transient brain/sense state.
 * Systems (physics, brain, senses, feeding, reproduction) operate on it.
 */
export class Creature {
  readonly id: number;
  speciesId = 0;
  readonly generation: number;
  readonly parentId: number | null;
  genome: Genome;
  phenotype: Phenotype;

  energy: number;
  maxEnergy: number;
  age = 0;
  ageLimit: number;
  birthTime: number;

  alive = true;
  deathCause: DeathCause | null = null;

  /** Corpse state: a dead body that lingers, drifts, decays, and can be scavenged. */
  corpse = false;
  corpseTimer = 0;
  corpseLifetime = 1;
  /** Guards one-time death bookkeeping (species/history/event) at the moment of death. */
  deathProcessed = false;

  /** Heading the body is currently pointing (radians), derived from the spine. */
  heading = 0;
  /** Holdfast position for rooted autotrophs (base segment anchors here). */
  anchor: Vec2 = { x: 0, y: 0 };
  /** Oscillator phase accumulator driving muscles. */
  phase = 0;
  intent: BrainIntent = { drive: 0, turn: 0, bite: false, mate: false, state: "idle" };
  reproCooldown = 0;

  /** Cached per-step sensory picture, produced by the senses system. */
  perception: {
    foodDir: Vec2 | null;
    foodIsPlant: boolean;
    threatDir: Vec2 | null;
    threatDist: number;
    mateDir: Vec2 | null;
    mateRef: Creature | null;
    mateDist: number;
    lightGradient: number;
  } = {
    foodDir: null,
    foodIsPlant: true,
    threatDir: null,
    threatDist: Infinity,
    mateDir: null,
    mateRef: null,
    mateDist: Infinity,
    lightGradient: 0,
  };

  /** Lifetime stats for the fossil record / inspector. */
  offspringCount = 0;
  energyEaten = 0;

  constructor(args: {
    id: number;
    genome: Genome;
    origin: Vec2;
    angle: number;
    generation: number;
    parentId: number | null;
    energy: number;
    birthTime: number;
    ageLimit: number;
  }) {
    this.id = args.id;
    this.genome = args.genome;
    this.generation = args.generation;
    this.parentId = args.parentId;
    this.phenotype = buildPhenotype(args.genome, args.origin, args.angle);
    this.maxEnergy = this.computeMaxEnergy();
    this.energy = Math.min(args.energy, this.maxEnergy);
    this.birthTime = args.birthTime;
    this.ageLimit = args.ageLimit;
    this.heading = args.angle;
    // Rooted autotrophs hold fast where their base segment was born.
    const baseNode = this.phenotype.nodes[this.phenotype.segments[0].baseNode];
    this.anchor = baseNode ? { x: baseNode.pos.x, y: baseNode.pos.y } : { x: args.origin.x, y: args.origin.y };
  }

  computeMaxEnergy(): number {
    let storage = 0;
    for (const seg of this.phenotype.segments)
      for (const p of seg.parts) if (p.def.type === "storage") storage += p.gene.params.capacity ?? 0;
    return 20 + this.phenotype.totalMass * 3 + storage;
  }

  position(): Vec2 {
    return centroid(this.phenotype);
  }

  /** True if this creature is a photosynthesising plant (authoritative trophic gene). */
  isAutotroph(): boolean {
    return this.genome.trophic === "autotroph";
  }

  energyFraction(): number {
    return this.energy / this.maxEnergy;
  }
}
