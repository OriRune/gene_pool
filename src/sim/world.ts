import { Creature } from "./creature";
import { Environment, type EnvironmentConfig } from "./environment";
import { Ecosystem } from "./ecosystem";
import { stepPhysics } from "./physics";
import { senseWorld } from "./senses";
import { think } from "./brain";
import { resolveFeeding } from "./feeding";
import { stepEnergy } from "./energy";
import { tryReproduce } from "./reproduction";
import { refreshPartTransforms } from "../morphology/builder";
import { SpeciesRegistry } from "../taxonomy/species";
import { History } from "../taxonomy/history";
import { Milestones } from "../taxonomy/milestones";
import { SpatialHash } from "../core/spatialHash";
import { EventBus } from "../core/eventBus";
import { Rng } from "../core/rng";
import { IdGen } from "../core/idGen";
import type { Genome } from "../genome/genome";
import type { Vec2 } from "../core/vec2";
import type { SimEvents } from "./events";

export interface WorldConfig extends EnvironmentConfig {
  seed: number;
}

/**
 * The running pool. Owns all creatures and the environment and advances the
 * simulation one fixed timestep at a time by running the systems in order:
 * sense -> think -> move -> feed -> metabolize -> reproduce -> die -> reseed.
 */
export class World {
  readonly env: Environment;
  readonly rng: Rng;
  readonly ids = new IdGen();
  readonly bus = new EventBus<SimEvents>();
  readonly species: SpeciesRegistry;
  readonly history: History;
  readonly milestones: Milestones;
  readonly ecosystem: Ecosystem;
  readonly grid: SpatialHash<Creature>;

  creatures: Creature[] = [];
  ticks = 0;
  readonly seedValue: number;

  /** Optional on-screen rect (world coords). When set, offscreen creatures use
   *  cheaper, staggered sensing/thinking (performance LOD). Null = full detail. */
  viewport: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  private lastSeason = "";

  constructor(cfg: WorldConfig) {
    this.seedValue = cfg.seed;
    this.env = new Environment(cfg);
    this.rng = new Rng(cfg.seed);
    this.species = new SpeciesRegistry(this.rng, this.bus);
    this.history = new History(this.bus);
    this.milestones = new Milestones(this.bus);
    this.ecosystem = new Ecosystem(this);
    // Cell size ~ a typical sensing radius keeps queries cheap.
    this.grid = new SpatialHash<Creature>(80);
  }

  randomPoint(): Vec2 {
    return {
      x: this.rng.range(20, this.env.cfg.worldWidth - 20),
      y: this.rng.range(20, this.env.cfg.worldHeight - 20),
    };
  }

  /** Create a creature, classify its species, and register the birth. */
  spawn(
    genome: Genome,
    origin: Vec2,
    angle: number,
    energy: number,
    generation: number,
    parentId: number | null,
  ): Creature {
    const speciesId = this.species.classify(genome, this.env.time);
    const ageLimit = 70 + this.rng.range(-10, 40) + genome.segments.length * 5;
    const c = new Creature({
      id: this.ids.next(),
      genome,
      origin,
      angle,
      generation,
      parentId,
      energy,
      birthTime: this.env.time,
      ageLimit,
    });
    c.speciesId = speciesId;
    refreshPartTransforms(c.phenotype);
    this.creatures.push(c);
    this.species.onBirth(speciesId);
    this.history.onBirth();
    this.milestones.onBirth(c, this.env.time);
    this.bus.emit("birth", { creatureId: c.id, speciesId, generation });
    return c;
  }

  /** Advance the simulation by one fixed timestep. */
  step(dt: number): void {
    this.ticks++;
    this.env.update(dt);
    this.announceSeason();

    // Broad-phase index for senses, feeding, mating.
    this.grid.clear();
    for (const c of this.creatures) if (c.alive) this.grid.insert(c, c.position());

    // Per-creature systems. Offscreen creatures think less often (LOD) to keep
    // hundreds of bodies cheap; their physics/feeding/energy still run fully.
    for (const c of this.creatures) {
      if (!c.alive) continue;
      const detailed = this.viewport === null || this.onscreen(c) || (this.ticks + c.id) % 3 === 0;
      if (detailed) {
        senseWorld(c, this.grid, this.env);
        think(c, this.env, this.rng, dt);
      }
      stepPhysics(c, this.env, dt);
      refreshPartTransforms(c.phenotype);
      resolveFeeding(c, this.grid, dt);
      stepEnergy(c, this.env, dt);
    }

    // Reproduction, gated by carrying capacity. We stop collecting births once
    // the projected population would reach the cap, so a single step can't
    // overshoot far past it (avoids boom/bust thrash and runaway counts).
    const cap = this.env.cfg.carryingCapacity;
    let alive = 0;
    for (const c of this.creatures) if (c.alive) alive++;
    if (alive < cap) {
      const births = [];
      for (const c of this.creatures) {
        if (!c.alive) continue;
        if (alive + births.length >= cap) break;
        const spec = tryReproduce(c, this.rng, this.env.cfg.mutationRate);
        if (spec) births.push(spec);
      }
      for (const s of births) {
        this.spawn(s.genome, s.origin, s.angle, s.energy, s.generation, s.parentId);
      }
    }

    // Remove the dead.
    if (this.creatures.some((c) => !c.alive)) {
      for (const c of this.creatures) {
        if (!c.alive) {
          this.species.onDeath(c.speciesId, this.env.time);
          this.history.onDeath(c);
          this.bus.emit("death", {
            creatureId: c.id,
            speciesId: c.speciesId,
            cause: c.deathCause ?? "starved",
            age: c.age,
          });
        }
      }
      this.creatures = this.creatures.filter((c) => c.alive);
    }

    this.ecosystem.update(dt);
    this.history.sample(this, dt);
    this.milestones.scan(this, dt);
  }

  livingCount(): number {
    return this.creatures.length;
  }

  private onscreen(c: Creature): boolean {
    const vp = this.viewport!;
    const p = c.position();
    const m = c.phenotype.boundRadius + 40;
    return p.x >= vp.minX - m && p.x <= vp.maxX + m && p.y >= vp.minY - m && p.y <= vp.maxY + m;
  }

  private announceSeason(): void {
    if (this.env.season !== this.lastSeason) {
      const first = this.lastSeason === "";
      this.lastSeason = this.env.season;
      if (!first) {
        const note: Record<string, string> = {
          spring: "Spring returns — reproduction quickens.",
          summer: "Summer arrives — bright water and high activity.",
          autumn: "Autumn sets in — the light begins to fade.",
          winter: "Winter grips the pool — cold and scarcity test the living.",
        };
        this.bus.emit("log", { text: note[this.env.season] ?? `Season: ${this.env.season}.`, importance: 2 });
      }
    }
  }
}
