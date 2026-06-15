import type { Genome } from "../genome/genome";
import { cloneGenome } from "../genome/genome";
import { genomeDistance } from "../genome/distance";
import { generateName } from "./naming";
import { dietLabel, type DietLabel } from "./traits";
import type { Rng } from "../core/rng";
import type { EventBus } from "../core/eventBus";
import type { SimEvents } from "../sim/events";

export interface SpeciesRecord {
  id: number;
  name: string;
  representative: Genome;
  diet: DietLabel;
  reproduction: Genome["reproduction"];
  ancestorId: number | null;
  firstTime: number;
  population: number;
  peakPopulation: number;
  totalBorn: number;
  extinct: boolean;
  extinctTime: number | null;
}

/** Distance beyond which a lineage is considered a new species. */
const SPECIATION_THRESHOLD = 6;

/**
 * Automatic species classification by genome distance. A newborn joins the
 * nearest existing species if close enough, otherwise founds a new species
 * (descended from the nearest one). Tracks populations for the fossil record
 * and emits emergence/extinction events.
 */
export class SpeciesRegistry {
  private species = new Map<number, SpeciesRecord>();
  private nextId = 1;

  constructor(
    private rng: Rng,
    private bus: EventBus<SimEvents>,
  ) {}

  all(): SpeciesRecord[] {
    return [...this.species.values()];
  }
  get(id: number): SpeciesRecord | undefined {
    return this.species.get(id);
  }

  /** Classify a genome, creating a new species if it is distinct enough. */
  classify(genome: Genome, time: number): number {
    let nearest: SpeciesRecord | null = null;
    let nearestDist = Infinity;
    for (const sp of this.species.values()) {
      if (sp.extinct) continue;
      const d = genomeDistance(genome, sp.representative);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = sp;
      }
    }
    if (nearest && nearestDist <= SPECIATION_THRESHOLD) {
      return nearest.id;
    }
    return this.create(genome, time, nearest ? nearest.id : null);
  }

  private create(genome: Genome, time: number, ancestorId: number | null): number {
    const id = this.nextId++;
    const record: SpeciesRecord = {
      id,
      name: generateName(genome, this.rng),
      representative: cloneGenome(genome),
      diet: dietLabel(genome),
      reproduction: genome.reproduction,
      ancestorId,
      firstTime: time,
      population: 0,
      peakPopulation: 0,
      totalBorn: 0,
      extinct: false,
      extinctTime: null,
    };
    this.species.set(id, record);
    this.bus.emit("speciesEmerged", { speciesId: id, name: record.name, parentSpeciesId: ancestorId });
    this.bus.emit("log", { text: `A new species has emerged: ${record.name}.`, importance: 2 });
    return id;
  }

  onBirth(speciesId: number): void {
    const sp = this.species.get(speciesId);
    if (!sp) return;
    sp.population++;
    sp.totalBorn++;
    if (sp.population > sp.peakPopulation) sp.peakPopulation = sp.population;
  }

  onDeath(speciesId: number, time: number): void {
    const sp = this.species.get(speciesId);
    if (!sp) return;
    sp.population = Math.max(0, sp.population - 1);
    if (sp.population === 0 && !sp.extinct) {
      sp.extinct = true;
      sp.extinctTime = time;
      this.bus.emit("speciesExtinct", { speciesId: sp.id, name: sp.name, peakPopulation: sp.peakPopulation });
      this.bus.emit("log", { text: `${sp.name} has gone extinct.`, importance: 2 });
    }
  }
}
