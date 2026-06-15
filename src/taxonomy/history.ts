import type { World } from "../sim/world";
import type { Creature } from "../sim/creature";
import type { DeathCause } from "../sim/events";
import type { EventBus } from "../core/eventBus";
import type { SimEvents } from "../sim/events";

export interface PopSample {
  time: number;
  total: number;
  plants: number;
  animals: number;
  species: number;
}

/**
 * The fossil record: a rolling population time-series (for the graph),
 * cause-of-death statistics, and detection of population crashes. Species
 * lifetimes/peaks live in the SpeciesRegistry; this aggregates the pool-wide
 * history that gives extinction meaning without win/loss conditions.
 */
export class History {
  popHistory: PopSample[] = [];
  causeOfDeath: Record<DeathCause, number> = {
    starved: 0,
    eaten: 0,
    age: 0,
    temperature: 0,
    killed: 0,
  };
  totalDeaths = 0;
  totalBirths = 0;

  private sampleTimer = 0;
  private readonly sampleInterval = 1; // sim-seconds between samples
  private readonly maxSamples = 600;
  private crashCooldown = 0;

  constructor(private bus: EventBus<SimEvents>) {}

  onBirth(): void {
    this.totalBirths++;
  }

  onDeath(c: Creature): void {
    this.totalDeaths++;
    const cause = c.deathCause ?? "starved";
    this.causeOfDeath[cause]++;
  }

  /** Sample population periodically and watch for crashes. */
  sample(world: World, dt: number): void {
    if (this.crashCooldown > 0) this.crashCooldown -= dt;
    this.sampleTimer -= dt;
    if (this.sampleTimer > 0) return;
    this.sampleTimer = this.sampleInterval;

    let plants = 0;
    let total = 0;
    for (const c of world.creatures) {
      if (!c.alive) continue;
      total++;
      if (c.isAutotroph()) plants++;
    }
    const sample: PopSample = {
      time: world.env.time,
      total,
      plants,
      animals: total - plants,
      species: world.species.all().filter((s) => !s.extinct).length,
    };
    this.popHistory.push(sample);
    if (this.popHistory.length > this.maxSamples) this.popHistory.shift();

    this.detectCrash(total);
  }

  /** A sharp drop from the recent peak is reported as a population crash. */
  private detectCrash(total: number): void {
    if (this.crashCooldown > 0 || this.popHistory.length < 12) return;
    const recent = this.popHistory.slice(-20);
    let peak = 0;
    for (const s of recent) peak = Math.max(peak, s.total);
    if (peak >= 25 && total <= peak * 0.55) {
      this.crashCooldown = 30;
      this.bus.emit("milestone", { key: "populationCrash", label: "Population crash" });
      this.bus.emit("log", {
        text: `A population crash swept the pool (${peak} → ${total}).`,
        importance: 3,
      });
    }
  }

  recentPeak(): number {
    let peak = 0;
    for (const s of this.popHistory) peak = Math.max(peak, s.total);
    return peak;
  }
}
