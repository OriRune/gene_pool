import type { World } from "../sim/world";
import type { Creature } from "../sim/creature";
import type { EventBus } from "../core/eventBus";
import type { SimEvents } from "../sim/events";
import { dietPreference } from "../sim/senses";

export interface Achievement {
  key: string;
  label: string;
  time: number;
}

const PART_LABELS: Record<string, string> = {
  eye: "First Eye",
  mouth: "First Mouth",
  chemosensor: "First Chemical Sense",
  leaf: "First Photosynthesis",
  spike: "First Spike",
  plate: "First Armor Plate",
  storage: "First Energy Store",
  digestive: "First Digestive Organ",
  bud: "First Budding",
  sexual: "First Sexual Organ",
  toxin: "First Toxin Gland",
};

/**
 * Nature-documentary milestones (the concept's "soft achievements"): nothing is
 * gated, but the first time a notable trait or era appears it is logged once and
 * announced. Doubles as the source of auto-pause triggers (the UI decides which
 * to pause on). Records firsts on birth and eras/extremes on a periodic scan.
 */
export class Milestones {
  unlocked: Achievement[] = [];
  private seen = new Set<string>();
  private scanTimer = 0;

  constructor(private bus: EventBus<SimEvents>) {
    // First mass extinction is derived from the History crash signal.
    this.bus.on("milestone", (m) => {
      if (m.key === "populationCrash") this.unlock("massExtinction", "First Mass Extinction", this.lastTime);
    });
  }

  private lastTime = 0;

  /** Called for every birth — detect trait firsts (incl. evolved-in body parts). */
  onBirth(c: Creature, time: number): void {
    this.lastTime = time;
    for (const seg of c.phenotype.segments) {
      for (const part of seg.parts) {
        const label = PART_LABELS[part.def.type];
        if (label) this.unlock(`part:${part.def.type}`, label, time);
      }
    }
    if (dietPreference(c) > 0.33 && c.phenotype.hasMouth) this.unlock("predator", "First Predator", time);
    if (c.phenotype.hasSexual && (c.genome.reproduction === "sexual" || c.genome.reproduction === "both"))
      this.unlock("sexual", "First Sexual Species", time);
    if (c.phenotype.hasLeaf && c.phenotype.hasMouth) this.unlock("mixotroph", "First Hybrid Autotroph-Animal", time);
  }

  /** Periodic scan for era/extreme achievements. */
  scan(world: World, dt: number): void {
    this.lastTime = world.env.time;
    this.scanTimer -= dt;
    if (this.scanTimer > 0) return;
    this.scanTimer = 3;

    const living = world.creatures.filter((c) => c.alive);
    if (!living.length) return;

    // Longest-lived lineage: an individual reaching a great age.
    let oldest = 0;
    let carnivores = 0;
    let animals = 0;
    for (const c of living) {
      oldest = Math.max(oldest, c.age);
      if (!c.isAutotroph()) {
        animals++;
        if (dietPreference(c) > 0.33) carnivores++;
      }
    }
    if (oldest > 250) this.unlock("longLived", "Longest-Lived Lineage", world.env.time);
    if (animals >= 10 && carnivores >= animals * 0.25)
      this.unlock("apexEra", "Apex Predator Era", world.env.time);
    if (world.species.all().filter((s) => !s.extinct).length >= 6)
      this.unlock("biodiverse", "Six Coexisting Species", world.env.time);
  }

  private unlock(key: string, label: string, time: number): void {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.unlocked.push({ key, label, time });
    this.bus.emit("milestone", { key, label });
    this.bus.emit("log", { text: `Milestone: ${label}.`, importance: 3 });
  }
}
