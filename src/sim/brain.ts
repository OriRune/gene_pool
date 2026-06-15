import type { Creature, BrainIntent } from "./creature";
import type { Environment } from "./environment";
import { angleDelta, type Vec2 } from "../core/vec2";
import type { Rng } from "../core/rng";

/**
 * Weighted-desire brain (not a neural net, per the concept): each step the
 * creature scores competing urges, and the strongest one steers behavior. The
 * genome's brain weights scale the urges, producing personality-like variation
 * cheap enough to run for hundreds of creatures.
 */
export function think(c: Creature, env: Environment, rng: Rng, dt: number): void {
  if (c.reproCooldown > 0) c.reproCooldown -= dt;

  const b = c.genome.brain;
  const p = c.perception;
  const hungerLevel = 1 - c.energyFraction();

  // --- Score urges ---
  const hunger = hungerLevel * b.hungerUrgency * (p.foodDir ? 1.2 : 0.4);
  const fear =
    p.threatDir && p.threatDist < Infinity
      ? b.fearSensitivity * clamp01(1 - p.threatDist / 200) * (1.2 - b.riskTolerance * 0.6)
      : 0;
  const mateUrge =
    c.energyFraction() > c.genome.metabolism.reproThreshold && c.reproCooldown <= 0 && p.mateDir
      ? b.matePriority
      : 0;
  const lightSeek =
    c.phenotype.hasLeaf && env.isNight() === false ? b.lightPreference * 0.5 * Math.abs(p.lightGradient) : 0;
  const wander = b.wander * 0.3;

  // --- Arbitrate ---
  const urges: Array<[string, number, () => Partial<BrainIntent>]> = [
    ["flee", fear, () => steerAway(c, p.threatDir)],
    ["hunt", hunger, () => steerToward(c, p.foodDir, true)],
    ["mate", mateUrge, () => steerToward(c, p.mateDir, false, true)],
    ["bask", lightSeek, () => seekLight(c, p.lightGradient)],
    ["wander", wander, () => wanderMove(c, rng)],
  ];

  let bestName = "idle";
  let bestScore = 0.02;
  let chosen: Partial<BrainIntent> = { drive: 0.05, turn: 0 };
  for (const [name, score, act] of urges) {
    if (score > bestScore) {
      bestScore = score;
      bestName = name;
      chosen = act();
    }
  }

  c.intent = {
    drive: clamp01(chosen.drive ?? 0),
    turn: clampSym(chosen.turn ?? 0),
    bite: chosen.bite ?? false,
    mate: chosen.mate ?? false,
    state: bestName,
  };
}

function steerToward(c: Creature, dir: Vec2 | null, bite = false, mate = false): Partial<BrainIntent> {
  if (!dir) return { drive: 0.3, turn: 0 };
  const want = Math.atan2(dir.y, dir.x);
  const turn = angleDelta(c.heading, want);
  const aligned = Math.abs(turn) < 0.5;
  return { drive: aligned ? 1 : 0.6, turn, bite: bite && aligned, mate: mate && aligned };
}

function steerAway(c: Creature, dir: Vec2 | null): Partial<BrainIntent> {
  if (!dir) return { drive: 0.3, turn: 0 };
  const away = Math.atan2(-dir.y, -dir.x);
  return { drive: 1, turn: angleDelta(c.heading, away) };
}

function seekLight(c: Creature, gradient: number): Partial<BrainIntent> {
  // Positive gradient = brighter above; steer upward (negative y).
  const want = gradient >= 0 ? -Math.PI / 2 : Math.PI / 2;
  return { drive: 0.5, turn: angleDelta(c.heading, want) };
}

function wanderMove(_c: Creature, rng: Rng): Partial<BrainIntent> {
  return { drive: 0.5, turn: rng.gaussian(0, 0.4) };
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const clampSym = (x: number): number => (x < -1 ? -1 : x > 1 ? 1 : x);
