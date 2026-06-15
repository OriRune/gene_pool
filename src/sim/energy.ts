import type { Creature } from "./creature";
import type { Environment } from "./environment";

/**
 * The energy economy — the universal resource. Creatures earn energy from
 * photosynthesis (leaves × light × exposure × season) and spend it on
 * maintenance, movement, senses, and temperature stress. Every body part costs
 * upkeep so evolution can't freely pile on parts. Sets death flags when energy
 * runs out, age is exceeded, or temperature is intolerable for too long.
 */
const PHOTO_GAIN = 9;
const MOVE_COST = 0.5;

export function stepEnergy(c: Creature, env: Environment, dt: number): void {
  const pos = c.position();

  // --- Income: photosynthesis ---
  if (c.phenotype.photoArea > 0) {
    const light = env.lightAt(pos);
    const tempPenalty = tempComfort(c, env, pos);
    c.energy += c.phenotype.photoArea * light * PHOTO_GAIN * tempPenalty * dt;
  }

  // --- Costs ---
  // Maintenance of all body parts/materials.
  let cost = c.phenotype.maintenanceCost;
  cost += c.genome.metabolism.baseDrain * c.phenotype.totalMass * 0.1;
  // Movement: muscle effort scales with drive, body mass, and swim style
  // (fish burn fast for speed; drifters are cheap; pulse/eel in between).
  cost += c.intent.drive * c.intent.drive * MOVE_COST * moveCostFactor(c) * Math.sqrt(c.phenotype.totalMass);
  // Temperature stress: being far from preferred temperature drains energy.
  const comfort = tempComfort(c, env, pos);
  cost += (1 - comfort) * 0.4;

  c.energy -= cost * dt;

  // --- Growth & healing when in surplus ---
  if (c.energyFraction() > 0.85) {
    healBody(c, dt);
  }

  c.age += dt;
  c.maxEnergy = c.computeMaxEnergy();
  if (c.energy > c.maxEnergy) c.energy = c.maxEnergy;

  // --- Death checks ---
  if (c.energy <= 0) {
    c.alive = false;
    c.deathCause = "starved";
  } else if (c.age >= c.ageLimit) {
    c.alive = false;
    c.deathCause = "age";
  } else if (comfort <= 0.02) {
    // Sustained lethal temperature.
    c.energy -= 2 * dt;
    if (c.energy <= 0) {
      c.alive = false;
      c.deathCause = "temperature";
    }
  }
}

/** Per-swim-style movement-cost multiplier (keeps modes ecologically balanced). */
function moveCostFactor(c: Creature): number {
  switch (c.genome.locomotion.mode) {
    case "fish":
      return 1.3;
    case "row":
      return 1.1;
    case "pulse":
      return 0.85;
    case "drift":
      return 0.4;
    default:
      return 1; // undulate
  }
}

/** 1 = perfectly comfortable, 0 = at the edge of tolerance. */
function tempComfort(c: Creature, env: Environment, pos: { x: number; y: number }): number {
  const t = env.tempAt(pos);
  const pref = c.genome.metabolism.tempPreference;
  const tol = Math.max(0.1, c.genome.metabolism.tempTolerance);
  const diff = Math.abs(t - pref);
  return clamp01(1 - diff / tol);
}

function healBody(c: Creature, dt: number): void {
  const rate = c.genome.metabolism.healRate * dt;
  let healed = 0;
  for (const seg of c.phenotype.segments) {
    if (seg.health < 1) {
      seg.health = Math.min(1, seg.health + rate);
      healed += rate;
    }
  }
  if (healed > 0) c.energy -= healed * 2;
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
