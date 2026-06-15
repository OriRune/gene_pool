import { cloneGenome, PART_TYPES } from "./genome";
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
  const modes = ["undulate", "fish", "pulse", "drift"] as const;
  const next = rng.pick(modes.filter((m) => m !== g.locomotion.mode));
  g.locomotion.mode = next;
  if (next === "fish") {
    const hasFin = g.segments.some((s) => s.parts.some((p) => p.type === "fin"));
    if (!hasFin) g.segments[g.segments.length - 1].parts.push(makePart("fin", { along: 1, params: { size: 1.4 } }));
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

function addSegment(g: Genome, rng: Rng): void {
  const parent = rng.int(0, g.segments.length);
  const withMuscle = rng.chance(0.7);
  g.segments.push({
    parent,
    length: rng.range(6, 14),
    width: rng.range(3, 8),
    angle: rng.gaussian(0, 0.5),
    material: rng.pick(["soft", "soft", "rigid"] as const),
    muscle: withMuscle ? { strength: rng.range(0.6, 1.6), rhythm: rng.range(1.5, 3.5), phase: rng.range(0, Math.PI * 2), flexRange: rng.range(0.4, 1) } : null,
    parts: [],
  });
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
  const type = rng.pick(PART_TYPES);
  seg.parts.push(makePart(type, { along: rng.next(), side: rng.chance(0.5) ? 1 : -1, facing: rng.range(-Math.PI, Math.PI) }));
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
  copy.parent = src;
  copy.angle += rng.gaussian(0, 0.4);
  g.segments.push(copy);
}

const clamp = (x: number, min: number, max: number): number =>
  x < min ? min : x > max ? max : x;
