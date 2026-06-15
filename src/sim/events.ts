/** Domain events emitted by the simulation, consumed by UI / fossil record / achievements. */
export interface SimEvents {
  birth: { creatureId: number; speciesId: number; generation: number };
  death: { creatureId: number; speciesId: number; cause: DeathCause; age: number };
  speciesEmerged: { speciesId: number; name: string; parentSpeciesId: number | null };
  speciesExtinct: { speciesId: number; name: string; peakPopulation: number };
  reseed: { count: number; reason: string };
  milestone: { key: string; label: string };
  log: { text: string; importance: number };
}

export type DeathCause =
  | "starved"
  | "eaten"
  | "age"
  | "temperature"
  | "killed";
