import { cloneGenome, allowedParts, sanitizeTrophic } from "./genome";
import type { Genome, SegmentGene, PartGene } from "./genome";
import { PART_REGISTRY } from "../morphology/partRegistry";
import { makePart } from "./genes";
import type { Rng } from "../core/rng";

/**
 * Tiered mutation per the concept: common (parameter jitter), medium
 * (structural changes), rare (mode/diet/limb-duplication). `rate` (0..~3) is the
 * environment's mutation-rate slider; it scales every probability.
 */
export function mutate(parent: Genome, rng: Rng, rate: number): Genome {
  const g = cloneGenome(parent);

  // --- Common: jitter numeric genes ---
  jitterBrain(g, rng, rate);
  jitterMetabolism(g, rng, rate);
  jitterAppearance(g, rng, rate);
  for (const seg of g.segments) {
    // Slight bias toward elongation (longer, slimmer) so bodies read as bodies,
    // not balls, and parts spread out instead of clumping.
    if (rng.chance(0.5 * rate)) seg.length = clampPos(seg.length * rng.range(0.88, 1.2));
    if (rng.chance(0.5 * rate)) seg.width = clampPos(seg.width * rng.range(0.82, 1.12));
    if (rng.chance(0.4 * rate)) seg.angle += rng.gaussian(0, 0.25 * rate);
    if (seg.muscle && rng.chance(0.5 * rate)) jitterMuscle(seg, rng, rate);
    for (const part of seg.parts) if (rng.chance(0.5 * rate)) jitterPart(part, rng, rate);
  }

  // --- Medium: structural changes ---
  if (rng.chance(0.12 * rate)) addSegment(g, rng);
  if (rng.chance(0.06 * rate) && g.segments.length > 1) removeSegment(g, rng);
  if (rng.chance(0.15 * rate)) addPart(g, rng);
  if (rng.chance(0.08 * rate)) removePart(g, rng);
  if (rng.chance(0.06 * rate)) toggleMuscle(g, rng);
  if (rng.chance(0.05 * rate)) mutateMaterial(g, rng);

  // --- Locomotion: common param tuning, rare style switch ---
  jitterLocomotion(g, rng, rate);
  if (rng.chance(0.018 * rate)) switchLocomotion(g, rng);

  // --- Rare: mode / diet / duplication ---
  if (rng.chance(0.02 * rate)) flipReproduction(g, rng);
  if (rng.chance(0.015 * rate)) duplicateChain(g, rng);
  if (rng.chance(0.008 * rate)) switchTrophic(g, rng);

  // Enforce the plant XOR animal rule on whatever the mutations produced.
  sanitizeTrophic(g);
  return g;
}

const clampPos = (x: number): number => Math.max(2, x);

function jitterBrain(g: Genome, rng: Rng, rate: number): void {
  const b = g.brain as unknown as Record<string, number>;
  for (const k of Object.keys(b)) if (rng.chance(0.4 * rate)) b[k] = Math.max(0, b[k] + rng.gaussian(0, 0.15 * rate));
}

function jitterMetabolism(g: Genome, rng: Rng, rate: number): void {
  const m = g.metabolism as unknown as Record<string, number>;
  for (const k of Object.keys(m)) if (rng.chance(0.35 * rate)) m[k] = Math.max(0, m[k] + rng.gaussian(0, 0.08 * rate));
  g.metabolism.reproThreshold = clamp(g.metabolism.reproThreshold, 0.3, 0.95);
  g.metabolism.tempPreference = clamp(g.metabolism.tempPreference, 0, 1);
}

function jitterAppearance(g: Genome, rng: Rng, rate: number): void {
  if (rng.chance(0.5 * rate)) g.appearance.hue = (g.appearance.hue + rng.gaussian(0, 20 * rate) + 360) % 360;
  if (rng.chance(0.3 * rate)) g.appearance.saturation = clamp(g.appearance.saturation + rng.gaussian(0, 0.1), 0, 1);
  if (rng.chance(0.3 * rate)) g.appearance.lightness = clamp(g.appearance.lightness + rng.gaussian(0, 0.1), 0.1, 0.9);
  if (rng.chance(0.2 * rate)) g.appearance.transparency = clamp(g.appearance.transparency + rng.gaussian(0, 0.08), 0, 0.6);
  if (rng.chance(0.08 * rate)) g.appearance.patternKind = rng.int(0, 4);
  if (rng.chance(0.2 * rate)) g.appearance.pattern = clamp(g.appearance.pattern + rng.gaussian(0, 0.2), 0, 1);
  biasHueByTrophic(g);
}

/**
 * Keep color reading plant-vs-animal as it evolves: pull autotrophs gently into
 * the green/teal band; nudge heterotrophs out of the pure-green band.
 */
function biasHueByTrophic(g: Genome): void {
  let h = g.appearance.hue;
  if (g.trophic === "autotroph") {
    // Soft pull toward green (center ~140), staying in ~[100,190].
    h = h + (140 - h) * 0.15;
    if (h < 100) h = 100;
    if (h > 190) h = 190;
  } else if (h > 110 && h < 170) {
    // Push animals away from the plant band toward the nearer edge.
    h = h < 140 ? 105 : 175;
  }
  g.appearance.hue = (h + 360) % 360;
}

/** Tune the active swim style's parameters. */
function jitterLocomotion(g: Genome, rng: Rng, rate: number): void {
  const l = g.locomotion;
  if (rng.chance(0.4 * rate)) l.tailBias = clamp(l.tailBias + rng.gaussian(0, 0.1 * rate), 0, 1);
  if (rng.chance(0.3 * rate)) l.pulseRate = clamp(l.pulseRate + rng.gaussian(0, 0.15 * rate), 0.4, 2.5);
  if (rng.chance(0.3 * rate)) l.rowPower = clamp(l.rowPower + rng.gaussian(0, 0.1 * rate), 0, 1);
}

/** Rare: switch swim style. Switching to fish nudges a tail fin in (free-form). */
function switchLocomotion(g: Genome, rng: Rng): void {
  const modes = ["undulate", "fish", "pulse", "drift", "row"] as const;
  const next = rng.pick(modes.filter((m) => m !== g.locomotion.mode));
  g.locomotion.mode = next;
  if (next === "fish") {
    const hasFin = g.segments.some((s) => s.parts.some((p) => p.type === "fin"));
    if (!hasFin) g.segments[g.segments.length - 1].parts.push(makePart("fin", { along: 1, params: { size: 1.4 } }));
  } else if (next === "row") {
    // Ensure a mirrored pair of finned, muscled side arms to row with.
    const hasArms = g.segments.some((s) => s.muscle && Math.abs(s.angle) > 0.7);
    if (!hasArms) {
      const root = 0;
      for (const side of [1, -1] as const) {
        g.segments.push({
          parent: root,
          length: rng.range(8, 12),
          width: 3,
          angle: side * rng.range(0.9, 1.3),
          material: "soft",
          muscle: { strength: 1.3, rhythm: 2, phase: 0, flexRange: 0.9 },
          parts: [makePart("fin", { along: 1, side, facing: side * 1.1, params: { size: 1.6 } })],
        });
      }
    }
  }
}

function jitterMuscle(seg: SegmentGene, rng: Rng, rate: number): void {
  const m = seg.muscle!;
  m.strength = clampPos(m.strength * rng.range(0.85, 1.2));
  m.rhythm = clamp(m.rhythm + rng.gaussian(0, 0.3 * rate), 0.3, 6);
  m.phase += rng.gaussian(0, 0.3 * rate);
  m.flexRange = clamp(m.flexRange + rng.gaussian(0, 0.1 * rate), 0.1, 1.6);
}

function jitterPart(part: PartGene, rng: Rng, rate: number): void {
  const def = PART_REGISTRY[part.type];
  for (const key of Object.keys(part.params)) {
    if (!rng.chance(0.5 * rate)) continue;
    const [min, max] = def.clamps[key] ?? [-Infinity, Infinity];
    part.params[key] = clamp(part.params[key] + rng.gaussian(0, (max - min) * 0.08), min, max);
  }
  if (rng.chance(0.2 * rate)) part.facing += rng.gaussian(0, 0.3);
  if (rng.chance(0.15 * rate)) part.along = clamp(part.along + rng.gaussian(0, 0.15), 0, 1);
}

/** Moderate symmetry bias: how often a new segment/part is mirrored left<->right. */
const MIRROR_CHANCE = 0.6;

function addSegment(g: Genome, rng: Rng): void {
  if (g.trophic === "autotroph") {
    addSegmentPlant(g, rng);
    return;
  }
  const parent = rng.int(0, g.segments.length);
  const withMuscle = rng.chance(0.7);
  const muscle = withMuscle
    ? { strength: rng.range(0.6, 1.6), rhythm: rng.range(1.5, 3.5), phase: rng.range(0, Math.PI * 2), flexRange: rng.range(0.4, 1) }
    : null;
  const length = rng.range(8, 16);
  const width = rng.range(3, 7);
  const material = rng.pick(["soft", "soft", "rigid"] as const);
  const angle = rng.gaussian(0, 0.5);
  g.segments.push({ parent, length, width, angle, material, muscle, parts: [] });
  // Bias toward bilateral symmetry: usually add a mirrored sibling.
  if (Math.abs(angle) > 0.05 && rng.chance(MIRROR_CHANCE)) {
    g.segments.push({
      parent,
      length,
      width,
      angle: -angle,
      material,
      muscle: muscle ? { ...muscle } : null,
      parts: [],
    });
  }
}

/**
 * Plant growth: branch off a random existing segment (tree-like), often add a
 * radial fan around the hub, and tip new growth with leaves — producing
 * coral/rosette/kelp/algae forms. Plenty of randomness leaves room for
 * unstructured plants. Plants are rooted, so segments carry no muscle.
 */
function addSegmentPlant(g: Genome, rng: Rng): void {
  const parent = rng.int(0, g.segments.length);
  const baseAngle = rng.gaussian(0, 0.7);
  const len = rng.range(7, 14);
  const width = rng.range(2.5, 5);
  const grow = (angle: number, scale: number): SegmentGene => {
    const seg: SegmentGene = {
      parent,
      length: len * scale,
      width: width * scale,
      angle,
      material: rng.pick(["soft", "soft", "rigid"] as const),
      muscle: null,
      parts: [],
    };
    if (rng.chance(0.6)) seg.parts.push(makePart("leaf", { along: 1, side: angle >= 0 ? 1 : -1, params: { area: rng.range(0.8, 2) } }));
    return seg;
  };
  g.segments.push(grow(baseAngle, 1));
  // Radial fan: a few more branches around the same hub at rotated angles.
  if (rng.chance(0.4)) {
    const fan = rng.int(1, 3);
    for (let k = 1; k <= fan; k++) {
      const a = baseAngle + k * rng.range(0.5, 1.0) * (rng.chance(0.5) ? 1 : -1);
      g.segments.push(grow(a, rng.range(0.7, 1.05)));
    }
  }
}

function removeSegment(g: Genome, rng: Rng): void {
  // Remove a leaf segment (one with no children) to avoid orphaning a chain.
  const hasChild = new Set(g.segments.map((s) => s.parent));
  const leaves = g.segments.map((_, i) => i).filter((i) => i > 0 && !hasChild.has(i));
  if (!leaves.length) return;
  const idx = rng.pick(leaves);
  g.segments.splice(idx, 1);
  for (const s of g.segments) if (s.parent > idx) s.parent--;
}

function addPart(g: Genome, rng: Rng): void {
  const seg = rng.pick(g.segments);
  // Only parts allowed for this trophic type (autotrophs can't grow mouths, etc.).
  const type = rng.pick(allowedParts(g.trophic));
  const along = rng.next();
  const side = rng.chance(0.5) ? 1 : -1;
  const facing = rng.range(-Math.PI, Math.PI);
  seg.parts.push(makePart(type, { along, side, facing }));
  // Bias toward symmetry: usually add the matching part on the opposite side.
  if (rng.chance(MIRROR_CHANCE)) {
    seg.parts.push(makePart(type, { along, side: -side, facing: -facing }));
  }
}

/** Rare: flip trophic type, stripping conflicting parts and adding the new energy organ. */
function switchTrophic(g: Genome, rng: Rng): void {
  if (g.trophic === "autotroph") {
    g.trophic = "heterotroph";
    sanitizeTrophic(g); // drop leaves
    if (!g.segments.some((s) => s.parts.some((p) => p.type === "mouth"))) {
      rng.pick(g.segments).parts.push(makePart("mouth", { along: 0, facing: Math.PI }));
    }
  } else {
    g.trophic = "autotroph";
    sanitizeTrophic(g); // drop mouths + digestive
    if (!g.segments.some((s) => s.parts.some((p) => p.type === "leaf"))) {
      rng.pick(g.segments).parts.push(makePart("leaf", { along: 0.6, params: { area: 1.2, efficiency: 0.6 } }));
    }
  }
  biasHueByTrophic(g); // recolor toward the new trophic band
}

function removePart(g: Genome, rng: Rng): void {
  const withParts = g.segments.filter((s) => s.parts.length);
  if (!withParts.length) return;
  const seg = rng.pick(withParts);
  seg.parts.splice(rng.int(0, seg.parts.length), 1);
}

function toggleMuscle(g: Genome, rng: Rng): void {
  const candidates = g.segments.filter((s) => s.parent >= 0);
  if (!candidates.length) return;
  const seg = rng.pick(candidates);
  seg.muscle = seg.muscle
    ? null
    : { strength: rng.range(0.6, 1.6), rhythm: rng.range(1.5, 3.5), phase: rng.range(0, Math.PI * 2), flexRange: rng.range(0.4, 1) };
}

function mutateMaterial(g: Genome, rng: Rng): void {
  const seg = rng.pick(g.segments);
  seg.material = rng.pick(["soft", "rigid", "shell"] as const);
}

function flipReproduction(g: Genome, rng: Rng): void {
  const modes = ["asexual", "sexual", "both"] as const;
  g.reproduction = rng.pick(modes);
  // Ensure structural support: sexual modes want a sexual organ; budding wants a bud.
  const hasBud = g.segments.some((s) => s.parts.some((p) => p.type === "bud"));
  const hasSex = g.segments.some((s) => s.parts.some((p) => p.type === "sexual"));
  if ((g.reproduction === "sexual" || g.reproduction === "both") && !hasSex) {
    rng.pick(g.segments).parts.push(makePart("sexual", { along: rng.next() }));
  }
  if ((g.reproduction === "asexual" || g.reproduction === "both") && !hasBud) {
    rng.pick(g.segments).parts.push(makePart("bud", { along: 1 }));
  }
}

function duplicateChain(g: Genome, rng: Rng): void {
  if (g.segments.length > 10) return;
  const src = rng.int(0, g.segments.length);
  const copy: SegmentGene = JSON.parse(JSON.stringify(g.segments[src]));
  copy.parent = g.segments[src].parent >= 0 ? g.segments[src].parent : src;
  // Bias toward a mirrored limb (paired appendage) rather than a random offshoot.
  copy.angle = rng.chance(MIRROR_CHANCE) ? -g.segments[src].angle : copy.angle + rng.gaussian(0, 0.4);
  g.segments.push(copy);
}

const clamp = (x: number, min: number, max: number): number =>
  x < min ? min : x > max ? max : x;
