import { Creature } from "./creature";
import { Environment, type EnvironmentConfig } from "./environment";
import { Ecosystem } from "./ecosystem";
import { stepPhysics, stepCorpsePhysics } from "./physics";
import { destroySegment } from "./feeding";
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
import { sanitizeTrophic, type Genome } from "../genome/genome";
import type { Vec2 } from "../core/vec2";
import type { SimEvents } from "./events";

export interface WorldConfig extends EnvironmentConfig {
  seed: number;
}

/** Sim-seconds a corpse lingers before fully decaying. */
const CORPSE_LIFETIME = 30;
/** Max simultaneous corpses (oldest dropped beyond this) to bound cost. */
const CORPSE_MAX = 80;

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
    // Single chokepoint: guarantee no creature violates the plant XOR animal rule,
    // whatever the genome's source (seed, offspring, builder, archive, import).
    sanitizeTrophic(genome);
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

    // Broad-phase index for senses, feeding, mating. Corpses are included so
    // they can be sensed and scavenged.
    this.grid.clear();
    for (const c of this.creatures) if (c.alive || c.corpse) this.grid.insert(c, c.position());

    // Per-creature systems. Offscreen creatures think less often (LOD) to keep
    // hundreds of bodies cheap; their physics/feeding/energy still run fully.
    for (const c of this.creatures) {
      if (!c.alive) {
        if (c.corpse) this.decayCorpse(c, dt);
        continue;
      }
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

    // Reproduction, gated by carrying capacity. Autotrophs are also capped at a
    // fraction of the total so fast-budding plants can't fill every slot and
    // starve out the animals — this reserves an ecological niche for heterotrophs.
    const cap = this.env.cfg.carryingCapacity;
    const autotrophCap = Math.floor(cap * 0.6);
    let alive = 0;
    let autos = 0;
    for (const c of this.creatures)
      if (c.alive) {
        alive++;
        if (c.isAutotroph()) autos++;
      }
    if (alive < cap) {
      const births = [];
      let autoBirths = 0;
      for (const c of this.creatures) {
        if (!c.alive) continue;
        if (alive + births.length >= cap) break;
        if (c.isAutotroph() && autos + autoBirths >= autotrophCap) continue;
        const spec = tryReproduce(c, this.rng, this.env.cfg.mutationRate);
        if (spec) {
          births.push(spec);
          if (c.isAutotroph()) autoBirths++;
        }
      }
      for (const s of births) {
        this.spawn(s.genome, s.origin, s.angle, s.energy, s.generation, s.parentId);
      }
    }

    // Process newly-dead creatures once: bookkeeping, then either leave a corpse
    // (any death except being eaten) or remove outright.
    for (const c of this.creatures) {
      if (c.alive || c.deathProcessed) continue;
      c.deathProcessed = true;
      this.species.onDeath(c.speciesId, this.env.time);
      this.history.onDeath(c);
      this.bus.emit("death", {
        creatureId: c.id,
        speciesId: c.speciesId,
        cause: c.deathCause ?? "starved",
        age: c.age,
      });
      if (c.deathCause !== "eaten") {
        c.corpse = true;
        c.corpseLifetime = CORPSE_LIFETIME;
        c.corpseTimer = CORPSE_LIFETIME;
        // Leave scavengeable biomass even if it starved.
        c.energy = Math.max(c.energy, c.maxEnergy * 0.3);
      }
    }
    // Keep living creatures and lingering corpses; drop the rest.
    this.creatures = this.creatures.filter((c) => c.alive || (c.corpse && c.corpseTimer > 0));
    this.capCorpses();

    this.ecosystem.update(dt);
    this.history.sample(this, dt);
    this.milestones.scan(this, dt);
  }

  livingCount(): number {
    let n = 0;
    for (const c of this.creatures) if (c.alive) n++;
    return n;
  }

  /** Advance a corpse: drift, age out, and break apart over time. */
  private decayCorpse(c: Creature, dt: number): void {
    c.corpseTimer -= dt;
    stepCorpsePhysics(c, this.env, dt);
    refreshPartTransforms(c.phenotype);
    // Slowly shed segments (visible break-apart) as decay progresses.
    if (c.phenotype.segments.length > 1 && this.rng.chance(dt * 0.15)) {
      destroySegment(c, this.rng.int(1, c.phenotype.segments.length));
    }
    if (c.energy <= 0 || c.phenotype.segments.length === 0) c.corpseTimer = 0;
  }

  /** Cap corpse count, dropping the most-decayed first. */
  private capCorpses(): void {
    const corpses = this.creatures.filter((c) => c.corpse);
    if (corpses.length <= CORPSE_MAX) return;
    corpses.sort((a, b) => a.corpseTimer - b.corpseTimer);
    const cull = new Set(corpses.slice(0, corpses.length - CORPSE_MAX));
    this.creatures = this.creatures.filter((c) => !cull.has(c));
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
