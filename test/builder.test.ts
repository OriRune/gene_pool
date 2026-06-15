import { describe, it, expect } from "vitest";
import { Rng } from "../src/core/rng";
import { seedGrazer } from "../src/genome/genes";
import { validateGenome, isReleasable } from "../src/builder/validation";
import {
  exportCreature,
  importCreature,
  parseEcosystem,
} from "../src/persistence/exportImport";
import type { ArchivedCreature } from "../src/persistence/archive";
import type { Genome } from "../src/genome/genome";

describe("builder validation", () => {
  it("flags a creature with no energy source and no reproduction as unreleasable", () => {
    const genome: Genome = {
      segments: [{ parent: -1, length: 10, width: 6, angle: 0, material: "soft", muscle: null, parts: [] }],
      brain: seedGrazer(new Rng(1)).brain,
      metabolism: seedGrazer(new Rng(1)).metabolism,
      appearance: { hue: 0, saturation: 0.5, lightness: 0.5, pattern: 0, patternKind: 0, transparency: 0 },
      locomotion: { mode: "undulate", tailBias: 0.5, pulseRate: 1, rowPower: 0.4 },
      trophic: "heterotroph",
      reproduction: "asexual",
    };
    const warnings = validateGenome(genome);
    expect(warnings.some((w) => w.level === "error")).toBe(true);
    expect(isReleasable(warnings)).toBe(false);
  });

  it("accepts a viable seeded grazer", () => {
    const g = seedGrazer(new Rng(2));
    expect(isReleasable(validateGenome(g))).toBe(true);
  });
});

describe("export / import", () => {
  it("round-trips a creature through JSON", () => {
    const g = seedGrazer(new Rng(3));
    const item: ArchivedCreature = {
      id: "x",
      name: "Test",
      genome: g,
      speciesName: "Sp",
      generation: 2,
      diet: "herbivore",
      environment: "spring",
      notes: "hi",
      icon: "",
      savedAt: 0,
    };
    const back = importCreature(exportCreature(item));
    expect(back.genome).toEqual(g);
    expect(back.name).toBe("Test");
  });

  it("rejects malformed files", () => {
    expect(() => importCreature("{}")).toThrow();
    expect(() => parseEcosystem('{"kind":"creature"}')).toThrow();
  });
});
