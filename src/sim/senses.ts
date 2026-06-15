import type { Creature } from "./creature";
import type { Environment } from "./environment";
import type { SpatialHash } from "../core/spatialHash";
import { angleDelta, type Vec2 } from "../core/vec2";

/**
 * Builds each creature's perception: nearest food, threat, and mate, plus a
 * light gradient cue. Vision is deliberately limited and costed — a creature
 * with no eye and no chemosensor is effectively blind. Eyes see within a FOV
 * cone; chemosensors sense omnidirectionally but only food/mates, not threats.
 */
export function senseWorld(c: Creature, grid: SpatialHash<Creature>, env: Environment): void {
  const p = c.perception;
  p.foodDir = null;
  p.threatDir = null;
  p.mateDir = null;
  p.mateRef = null;
  p.mateDist = Infinity;
  p.threatDist = Infinity;

  const eye = bestEye(c);
  const chem = bestChem(c);
  const range = Math.max(eye?.range ?? 0, chem?.range ?? 0);

  // Light gradient: positive means brighter above (encourage upward seeking).
  const pos = c.position();
  p.lightGradient =
    env.lightAt({ x: pos.x, y: pos.y - 30 }) - env.lightAt({ x: pos.x, y: pos.y + 30 });

  if (range <= 0) return; // blind & scentless

  const meatPref = dietPreference(c); // -1 plant .. +1 animal
  let bestFood = Infinity;
  let bestThreat = Infinity;
  let bestMate = Infinity;

  grid.queryRadius(pos, range, (other) => {
    // Corpses count as food (scavenging) but never as threats or mates.
    if (other === c || (!other.alive && !other.corpse)) return;
    const opos = other.position();
    const dx = opos.x - pos.x;
    const dy = opos.y - pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 1 || d > range) return;
    const dir: Vec2 = { x: dx / d, y: dy / d };

    const visibleByEye = eye ? d <= eye.range && withinFov(c.heading, dir, eye.fov) : false;
    const visibleByChem = chem ? d <= chem.range : false;

    // Food: herbivores want autotrophs, carnivores want animals.
    const otherIsPlant = other.isAutotroph();
    const wantsThis = meatPref >= 0 ? !otherIsPlant : otherIsPlant;
    if ((visibleByEye || visibleByChem) && wantsThis && c.phenotype.hasMouth && d < bestFood) {
      bestFood = d;
      p.foodDir = dir;
      p.foodIsPlant = otherIsPlant;
    }

    // Threat: a larger LIVING predator, seen by eye.
    if (visibleByEye && other.alive && isPredatorTo(other, c) && d < bestThreat) {
      bestThreat = d;
      p.threatDir = dir;
      p.threatDist = d;
    }

    // Mate: same-ish species, compatible sexual reproduction.
    if (
      (visibleByEye || visibleByChem) &&
      other.alive &&
      c.phenotype.hasSexual &&
      other.phenotype.hasSexual &&
      other.speciesId === c.speciesId &&
      d < bestMate
    ) {
      bestMate = d;
      p.mateDir = dir;
      p.mateRef = other;
      p.mateDist = d;
    }
  });
}

interface EyeStats {
  range: number;
  fov: number;
}
function bestEye(c: Creature): EyeStats | null {
  let best: EyeStats | null = null;
  for (const seg of c.phenotype.segments)
    for (const part of seg.parts)
      if (part.def.type === "eye") {
        const range = part.gene.params.range ?? 0;
        if (!best || range > best.range) best = { range, fov: part.gene.params.fov ?? 1 };
      }
  return best;
}

function bestChem(c: Creature): { range: number } | null {
  let range = 0;
  for (const seg of c.phenotype.segments)
    for (const part of seg.parts) if (part.def.type === "chemosensor") range = Math.max(range, part.gene.params.range ?? 0);
  return range > 0 ? { range } : null;
}

function withinFov(heading: number, dir: Vec2, fov: number): boolean {
  const dirAngle = Math.atan2(dir.y, dir.x);
  return Math.abs(angleDelta(heading, dirAngle)) <= fov * 0.5;
}

/** -1 = pure plant eater .. +1 = pure animal eater. */
export function dietPreference(c: Creature): number {
  let plant = 0;
  let animal = 0;
  for (const seg of c.phenotype.segments)
    for (const part of seg.parts)
      if (part.def.type === "mouth") {
        plant += part.gene.params.plantEff ?? 0;
        animal += part.gene.params.animalEff ?? 0;
      }
  const t = plant + animal;
  return t < 1e-6 ? 0 : (animal - plant) / t;
}

/** Is `pred` a meaningful predator threat to `prey`? */
function isPredatorTo(pred: Creature, prey: Creature): boolean {
  if (!pred.phenotype.hasMouth) return false;
  if (dietPreference(pred) < 0.1) return false; // not an animal-eater
  return pred.phenotype.totalMass > prey.phenotype.totalMass * 1.1;
}
