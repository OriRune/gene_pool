import type { Genome } from "../genome/genome";
import type { ArchivedCreature } from "./archive";
import type { World } from "../sim/world";
import { GENOME_FORMAT_VERSION, IncompatibleGenomeError } from "../genome/serialize";
import { normalizeGenome } from "../genome/genome";

/**
 * Sharing: export/import individual creatures and whole ecosystems as JSON, and
 * trigger browser file downloads. This is what lets players say "look what
 * evolved in my pool" — challenge seeds and shareable pools.
 */

export interface CreatureFile {
  kind: "creature";
  v: number;
  creature: ArchivedCreature;
}

export interface EcosystemFile {
  kind: "ecosystem";
  v: number;
  seed: number;
  config: Record<string, number>;
  time: number;
  genomes: Genome[];
}

export function exportCreature(c: ArchivedCreature): string {
  const file: CreatureFile = { kind: "creature", v: GENOME_FORMAT_VERSION, creature: c };
  return JSON.stringify(file, null, 2);
}

export function importCreature(text: string): ArchivedCreature {
  const data = JSON.parse(text) as CreatureFile;
  if (data.kind !== "creature" || !data.creature?.genome) throw new Error("Not a creature file");
  if (typeof data.v === "number" && data.v < GENOME_FORMAT_VERSION) throw new IncompatibleGenomeError(data.v);
  normalizeGenome(data.creature.genome);
  return data.creature;
}

/** Snapshot every living creature's genome plus the environment config + seed. */
export function exportEcosystem(world: World): string {
  const cfg = world.env.cfg;
  const file: EcosystemFile = {
    kind: "ecosystem",
    v: GENOME_FORMAT_VERSION,
    seed: world.seedValue,
    config: {
      worldWidth: cfg.worldWidth,
      worldHeight: cfg.worldHeight,
      dayLength: cfg.dayLength,
      seasonLength: cfg.seasonLength,
      baseTemperature: cfg.baseTemperature,
      currentStrength: cfg.currentStrength,
      mutationRate: cfg.mutationRate,
      carryingCapacity: cfg.carryingCapacity,
    },
    time: world.env.time,
    genomes: world.creatures.filter((c) => c.alive).map((c) => c.genome),
  };
  return JSON.stringify(file);
}

export function parseEcosystem(text: string): EcosystemFile {
  const data = JSON.parse(text) as EcosystemFile;
  if (data.kind !== "ecosystem" || !Array.isArray(data.genomes)) throw new Error("Not an ecosystem file");
  if (typeof data.v === "number" && data.v < GENOME_FORMAT_VERSION) throw new IncompatibleGenomeError(data.v);
  data.genomes.forEach(normalizeGenome);
  return data;
}

/** Trigger a browser download of `text` as `filename`. */
export function downloadJson(text: string, filename: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Open a file picker and resolve the chosen file's text. */
export function pickJsonFile(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") return reject(new Error("no DOM"));
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return reject(new Error("no file"));
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
    input.click();
  });
}
