import type { Genome } from "../genome/genome";
import { dietPreferenceOf } from "./traits";
import type { Rng } from "../core/rng";

/**
 * Procedural species names in the style of a nature guide: a descriptive
 * adjective + a body/behavior noun, biased by the genome's actual traits so the
 * name hints at what the creature is ("Spined Green Drifter", "Redjaw Flicker").
 */
const COLORS: Array<[number, string]> = [
  [15, "Red"],
  [45, "Amber"],
  [75, "Gold"],
  [150, "Green"],
  [195, "Teal"],
  [240, "Blue"],
  [285, "Violet"],
  [330, "Rose"],
];

const PLANT_NOUNS = ["Drifter", "Frond", "Bloom", "Sunbud", "Raft", "Reef", "Stalk"];
const HERBIVORE_NOUNS = ["Grazer", "Nibbler", "Browser", "Cropper", "Glider"];
const CARNIVORE_NOUNS = ["Hunter", "Jaw", "Flicker", "Lancer", "Stalker", "Snapper"];
const TRAIT_ADJ = ["Spined", "Broadleaf", "Longfin", "Armored", "Glass", "Coil", "Needle", "Swift"];

/** Adjectives hinting at the swim style, so names read with the motion. */
const MOTION_ADJ: Record<Genome["locomotion"]["mode"], string[]> = {
  undulate: ["Coiling", "Rippling", "Serpent", "Wavy"],
  fish: ["Darting", "Flicker", "Swift", "Quick"],
  pulse: ["Pulsing", "Bell", "Throbbing", "Drift"],
  drift: ["Drifting", "Wafting", "Floating", "Idle"],
  row: ["Rowing", "Oared", "Paddling", "Sweeping"],
};

export function generateName(genome: Genome, rng: Rng): string {
  const color = nearestColor(genome.appearance.hue);
  const diet = dietPreferenceOf(genome);
  const partCount = genome.segments.reduce((n, s) => n + s.parts.length, 0);
  const hasSpike = genome.segments.some((s) => s.parts.some((p) => p.type === "spike"));
  const isAuto = genome.trophic === "autotroph";

  const nouns = isAuto ? PLANT_NOUNS : diet > 0.2 ? CARNIVORE_NOUNS : HERBIVORE_NOUNS;
  const noun = rng.pick(nouns);
  const adj = hasSpike && rng.chance(0.5)
    ? "Spined"
    : partCount > 6 && rng.chance(0.4)
      ? "Broadleaf"
      : !isAuto && rng.chance(0.55)
        ? rng.pick(MOTION_ADJ[genome.locomotion.mode])
        : rng.pick(TRAIT_ADJ);

  return `${adj} ${color} ${noun}`;
}

function nearestColor(hue: number): string {
  let best = COLORS[0];
  let bestD = 999;
  for (const c of COLORS) {
    const d = Math.min(Math.abs(hue - c[0]), 360 - Math.abs(hue - c[0]));
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best[1];
}
