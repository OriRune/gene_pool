import type { Genome } from "../genome/genome";
import { cloneGenome } from "../genome/genome";
import { dietLabel } from "../taxonomy/traits";
import { renderIcon } from "../render/icon";

/**
 * The creature archive (the concept's "living natural history museum"). Saved
 * creatures persist in localStorage with name, genome, lineage metadata, a
 * generated icon, and a player notes field. Backing store for Archive Mode and
 * the basis for sharing via export/import.
 */
export interface ArchivedCreature {
  id: string;
  name: string;
  genome: Genome;
  speciesName: string;
  generation: number;
  diet: string;
  environment: string;
  notes: string;
  icon: string; // data URL
  savedAt: number;
}

const KEY = "evopool.archive.v1";

export class Archive {
  private items: ArchivedCreature[] = [];
  /** How many saved creatures were dropped on load for being an old format. */
  droppedCount = 0;

  constructor() {
    this.load();
  }

  all(): ArchivedCreature[] {
    return this.items;
  }

  save(args: {
    genome: Genome;
    name: string;
    speciesName: string;
    generation: number;
    environment: string;
    notes?: string;
  }): ArchivedCreature {
    const genome = cloneGenome(args.genome);
    const item: ArchivedCreature = {
      id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      name: args.name,
      genome,
      speciesName: args.speciesName,
      generation: args.generation,
      diet: dietLabel(genome),
      environment: args.environment,
      notes: args.notes ?? "",
      icon: renderIcon(genome, 48),
      savedAt: Date.now(),
    };
    this.items.unshift(item);
    this.persist();
    return item;
  }

  remove(id: string): void {
    this.items = this.items.filter((i) => i.id !== id);
    this.persist();
  }

  setNotes(id: string, notes: string): void {
    const it = this.items.find((i) => i.id === id);
    if (it) {
      it.notes = notes;
      this.persist();
    }
  }

  /** Add a creature parsed from imported JSON. */
  add(item: ArchivedCreature): void {
    this.items.unshift(item);
    this.persist();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const all = JSON.parse(raw) as ArchivedCreature[];
      // Drop pre-overhaul creatures (no locomotion gene) per the v2 break.
      this.items = all.filter((it) => it?.genome?.locomotion);
      this.droppedCount = all.length - this.items.length;
      if (this.droppedCount > 0) this.persist();
    } catch {
      this.items = [];
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.items));
    } catch {
      // Storage full or unavailable — keep working in-memory.
    }
  }
}
