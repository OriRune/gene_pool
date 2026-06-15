import type { Creature } from "./creature";
import type { SpatialHash } from "../core/spatialHash";
import { distSq } from "../core/vec2";
import { finalizeAggregates } from "../morphology/builder";

const BITE_REACH = 9;
/** Energy yielded per unit of edible tissue consumed. */
const TISSUE_ENERGY = 20;

/**
 * Resolve biting. For each creature attempting a bite, its mouth(s) look for the
 * nearest reachable segment of another creature, damage it, and transfer energy
 * scaled by the mouth's plant/animal digestion efficiency and the tissue's
 * edibility. Destroyed segments can kill prey. Spikes on the victim retaliate.
 */
export function resolveFeeding(c: Creature, grid: SpatialHash<Creature>, dt: number): void {
  if (!c.intent.bite || !c.phenotype.hasMouth) return;

  for (const seg of c.phenotype.segments) {
    for (const mouth of seg.parts) {
      if (mouth.def.type !== "mouth") continue;
      const reach = BITE_REACH + (mouth.gene.params.biteWidth ?? 0.5) * 6;
      const queryR = reach + 50;

      let victim: Creature | null = null;
      let victimSegIdx = -1;
      let bestD = reach * reach;

      grid.queryRadius(mouth.worldPos, queryR, (other) => {
        // Living prey and lingering corpses are both edible.
        if (other === c || (!other.alive && !other.corpse)) return;
        for (let i = 0; i < other.phenotype.segments.length; i++) {
          const oseg = other.phenotype.segments[i];
          const mid = segMidpoint(other, oseg);
          const d2 = distSq(mouth.worldPos, mid);
          if (d2 < bestD) {
            bestD = d2;
            victim = other;
            victimSegIdx = i;
          }
        }
      });

      if (victim && victimSegIdx >= 0) {
        bite(c, mouth.gene.params, victim, victimSegIdx, dt);
      }
    }
  }
}

/** Sum digestive-organ boosts for the relevant food type (0..~1). */
function digestiveBoost(eater: Creature, isPlant: boolean): number {
  let boost = 0;
  for (const seg of eater.phenotype.segments)
    for (const p of seg.parts)
      if (p.def.type === "digestive") boost += (isPlant ? p.gene.params.plantBoost : p.gene.params.animalBoost) ?? 0;
  return boost;
}

function bite(
  eater: Creature,
  m: Record<string, number>,
  victim: Creature,
  segIdx: number,
  dt: number,
): void {
  const seg = victim.phenotype.segments[segIdx];
  const isPlant = victim.isAutotroph();
  // A digestive organ specialised for this food type raises usable energy.
  const baseEff = isPlant ? m.plantEff ?? 0 : m.animalEff ?? 0;
  const digestEff = Math.min(1, baseEff * (1 + digestiveBoost(eater, isPlant)));
  if (digestEff <= 0.01) return; // wrong mouth for this food

  const biteForce = m.biteForce ?? 1;
  const biteSpeed = m.biteSpeed ?? 1;

  // Armor resists damage; soft tissue is easy to eat.
  const damage = (biteForce * biteSpeed * dt * 2) / (1 + seg.armor);
  seg.health -= damage;

  // Energy extracted from the tissue this bite, capped by victim energy.
  const tissue = seg.restLength * seg.width * seg.edible * 0.01;
  let gained = digestEff * biteForce * biteSpeed * tissue * TISSUE_ENERGY * dt;
  gained = Math.min(gained, victim.energy * 0.5 + 1);

  victim.energy -= gained;
  eater.energy = Math.min(eater.maxEnergy, eater.energy + gained * 0.85);
  eater.energyEaten += gained;

  // Spike retaliation and toxins make a victim costly to eat.
  for (const part of seg.parts) {
    if (part.def.type === "spike") {
      const sharp = part.gene.params.sharpness ?? 1;
      eater.energy -= sharp * 1.5 * dt;
    } else if (part.def.type === "toxin") {
      const potency = part.gene.params.potency ?? 1;
      eater.energy -= potency * 3 * dt;
    }
  }

  if (seg.health <= 0) destroySegment(victim, segIdx);
}

export function destroySegment(victim: Creature, segIdx: number): void {
  // Losing the root (head) or dropping below one segment finishes the body off.
  if (segIdx === 0 || victim.phenotype.segments.length <= 1) {
    if (victim.corpse) {
      victim.corpseTimer = 0; // fully scavenged -> remove next step
    } else {
      victim.alive = false;
      victim.deathCause = "eaten";
    }
    return;
  }
  const seg = victim.phenotype.segments[segIdx];
  seg.health = 0;
  seg.parts = [];
  // Detach: orphan children become non-muscled stubs (kept for simplicity).
  victim.phenotype.segments.splice(segIdx, 1);
  for (const s of victim.phenotype.segments) {
    if (s.parent === segIdx) s.parent = -1;
    else if (s.parent > segIdx) s.parent--;
  }
  finalizeAggregates(victim.phenotype);
  victim.maxEnergy = victim.computeMaxEnergy();
}

function segMidpoint(c: Creature, seg: { baseNode: number; tipNode: number }) {
  const a = c.phenotype.nodes[seg.baseNode].pos;
  const b = c.phenotype.nodes[seg.tipNode].pos;
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}
