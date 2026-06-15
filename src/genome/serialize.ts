import { normalizeGenome, type Genome } from "./genome";

/**
 * Genome serialization. The genome is already a plain JSON-safe tree, so this is
 * a thin, versioned wrapper used by the archive and import/export. Reused by
 * persistence and sharing features.
 *
 * v2 introduced the locomotion gene block (the body/movement overhaul); v1 files
 * are incompatible and rejected on load.
 */
export const GENOME_FORMAT_VERSION = 2;

export class IncompatibleGenomeError extends Error {
  constructor(public foundVersion: number) {
    super(`Incompatible genome format (v${foundVersion}); expected v${GENOME_FORMAT_VERSION}`);
    this.name = "IncompatibleGenomeError";
  }
}

export interface SerializedGenome {
  v: number;
  genome: Genome;
}

export function serializeGenome(genome: Genome): string {
  const payload: SerializedGenome = { v: GENOME_FORMAT_VERSION, genome };
  return JSON.stringify(payload);
}

export function deserializeGenome(text: string): Genome {
  const data = JSON.parse(text) as SerializedGenome;
  if (typeof data !== "object" || data === null || !("genome" in data)) {
    throw new Error("Invalid genome payload");
  }
  if (typeof data.v === "number" && data.v < GENOME_FORMAT_VERSION) {
    throw new IncompatibleGenomeError(data.v);
  }
  return normalizeGenome(data.genome);
}
