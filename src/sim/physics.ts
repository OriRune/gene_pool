import type { Creature } from "./creature";
import type { Environment } from "./environment";
import type { Node, Segment } from "../morphology/phenotype";
import { angleOf, angleDelta } from "../core/vec2";
import type { LocomotionMode } from "../genome/genome";

/**
 * Simplified aquatic physics (no true fluid sim, per the concept). Bodies are
 * Verlet point masses linked by distance constraints, with ANISOTROPIC DRAG so
 * sideways motion bites the water far more than lengthwise motion.
 *
 * Locomotion is a gene: `applyLocomotion` dispatches on the creature's swim
 * mode, so eels ripple, fish snap a tail, jellies pulse-jet, and drifters waft —
 * all on the same free-form body, sharing the integrator below.
 */

const CONSTRAINT_ITERATIONS = 3;
const ALONG_DRAG = 0.04; // low drag lengthwise
const PERP_DRAG = 0.55; // high drag sideways -> propulsion
const MUSCLE_STIFFNESS = 0.35;

export function stepPhysics(c: Creature, env: Environment, dt: number): void {
  const ph = c.phenotype;
  const nodes = ph.nodes;
  const mode = c.genome.locomotion.mode;

  c.phase += dt * Math.PI * 2;

  applyAnisotropicDrag(ph.segments, nodes);
  integrate(c, env, dt);

  // Whole-body impulse modes act once per step (after integration).
  if (mode === "pulse") pulseDrive(c);
  else if (mode === "drift") driftDrive(c);

  for (let it = 0; it < CONSTRAINT_ITERATIONS; it++) {
    if (mode === "undulate" || mode === "fish") jointDrive(c, dt, mode);
    satisfyDistance(ph.segments, nodes);
  }
  confineToPool(nodes, env);
  updateHeading(c);
}

function applyAnisotropicDrag(segments: Segment[], nodes: Node[]): void {
  for (const seg of segments) {
    const a = nodes[seg.baseNode];
    const b = nodes[seg.tipNode];
    const ax = b.pos.x - a.pos.x;
    const ay = b.pos.y - a.pos.y;
    const len = Math.hypot(ax, ay) || 1;
    const ux = ax / len;
    const uy = ay / len;
    // Fins increase the perpendicular bite on the water -> more thrust per wiggle.
    const perpDrag = Math.min(0.85, PERP_DRAG + seg.finArea * 0.12);
    for (const n of [a, b]) {
      const vx = n.pos.x - n.prev.x;
      const vy = n.pos.y - n.prev.y;
      const along = vx * ux + vy * uy;
      const perpx = vx - along * ux;
      const perpy = vy - along * uy;
      const nvx = (along * (1 - ALONG_DRAG)) * ux + perpx * (1 - perpDrag);
      const nvy = (along * (1 - ALONG_DRAG)) * uy + perpy * (1 - perpDrag);
      n.prev.x = n.pos.x - nvx;
      n.prev.y = n.pos.y - nvy;
    }
  }
}

function integrate(c: Creature, env: Environment, dt: number): void {
  const ph = c.phenotype;
  const buoyancy = computeBuoyancy(c);
  for (const n of ph.nodes) {
    const cur = env.currentAt(n.pos);
    const vx = n.pos.x - n.prev.x + cur.x * dt * 0.5;
    const vy = n.pos.y - n.prev.y + cur.y * dt * 0.5 - buoyancy * dt;
    n.prev.x = n.pos.x;
    n.prev.y = n.pos.y;
    n.pos.x += vx;
    n.pos.y += vy;
  }
}

/** Slight net buoyancy keeps creatures drifting rather than piling on the floor. */
function computeBuoyancy(c: Creature): number {
  let b = 0;
  for (const seg of c.phenotype.segments) {
    for (const p of seg.parts) b += p.def.buoyancy;
  }
  return b * 6 - c.phenotype.totalMass * 0.015;
}

// --- Locomotion modes ----------------------------------------------------

/**
 * Joint-bending modes (eel & fish). Undulation runs a uniform traveling wave
 * down the chain; fish concentrate flex (and speed) in the tail for a stiff-body
 * snap. Both reuse the same "rotate the child segment toward a target angle".
 */
function jointDrive(c: Creature, dt: number, mode: LocomotionMode): void {
  const ph = c.phenotype;
  const nodes = ph.nodes;
  const drive = c.intent.drive;
  const loco = c.genome.locomotion;
  const isFish = mode === "fish";
  const turnBias = c.intent.turn * (isFish ? 0.7 : 0.45);
  const maxD = Math.max(1, ph.maxChainDepth);

  for (const seg of ph.segments) {
    if (!seg.muscle || seg.parent < 0) continue;
    const depth = seg.chainDepth;
    const tail = depth / maxD; // 0 at front, 1 at tail

    let amp: number;
    let phaseOff: number;
    let rhythm = seg.muscle.rhythm;
    if (isFish) {
      // Stiff front, snapping tail.
      amp = seg.muscle.flexRange * (0.12 + tail * (0.7 + loco.tailBias));
      phaseOff = depth * 0.5;
      rhythm *= 1.3;
    } else {
      // Eel: near-uniform amplitude, strong head->tail traveling wave.
      amp = seg.muscle.flexRange * (0.7 + 0.3 * tail);
      phaseOff = depth * 1.15;
    }

    const parent = ph.segments[seg.parent];
    const pa = nodes[parent.baseNode];
    const pb = nodes[parent.tipNode];
    const parentDir = angleOf({ x: pb.pos.x - pa.pos.x, y: pb.pos.y - pa.pos.y });

    const joint = nodes[seg.baseNode];
    const tip = nodes[seg.tipNode];
    const childDir = angleOf({ x: tip.pos.x - joint.pos.x, y: tip.pos.y - joint.pos.y });

    const osc = Math.sin(c.phase * rhythm - phaseOff) * amp * drive;
    const target = parentDir + seg.restAngle + osc + turnBias;
    const err = angleDelta(childDir, target);
    const k = MUSCLE_STIFFNESS * Math.min(1, seg.muscle.strength) * Math.min(1, dt * 60);
    rotateAround(tip, joint, err * k);
  }
}

/**
 * Jellyfish pulse-jet: a sharp power stroke drives the whole body forward, then
 * it glides. The visible bell squish is rendered from the same phase. Steering
 * gently rotates the body toward the desired heading.
 */
function pulseDrive(c: Creature): void {
  const loco = c.genome.locomotion;
  const drive = Math.max(0.25, c.intent.drive);
  const u = c.phase * 0.35 * loco.pulseRate;
  const stroke = Math.max(0, Math.sin(u));
  const thrust = stroke * stroke * drive * 1.1;
  const fwd = c.heading + c.intent.turn * 0.4;
  const fx = Math.cos(fwd) * thrust;
  const fy = Math.sin(fwd) * thrust;
  for (const n of c.phenotype.nodes) {
    n.prev.x -= fx;
    n.prev.y -= fy;
  }
  rotateBody(c, c.intent.turn * 0.03 * drive);
}

/** Drifters & rowers: weak steady forward thrust; mostly ride currents. */
function driftDrive(c: Creature): void {
  const loco = c.genome.locomotion;
  const drive = c.intent.drive;
  const thrust = loco.rowPower * drive * 0.3;
  if (thrust > 1e-4) {
    const fwd = c.heading + c.intent.turn * 0.3;
    const fx = Math.cos(fwd) * thrust;
    const fy = Math.sin(fwd) * thrust;
    for (const n of c.phenotype.nodes) {
      n.prev.x -= fx;
      n.prev.y -= fy;
    }
  }
  rotateBody(c, c.intent.turn * 0.02 * drive);
}

/** Rotate the whole body (positions and velocities) about its centroid. */
function rotateBody(c: Creature, ang: number): void {
  if (Math.abs(ang) < 1e-5) return;
  const ctr = c.position();
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  for (const n of c.phenotype.nodes) {
    const dx = n.pos.x - ctr.x;
    const dy = n.pos.y - ctr.y;
    n.pos.x = ctr.x + dx * ca - dy * sa;
    n.pos.y = ctr.y + dx * sa + dy * ca;
    const px = n.prev.x - ctr.x;
    const py = n.prev.y - ctr.y;
    n.prev.x = ctr.x + px * ca - py * sa;
    n.prev.y = ctr.y + px * sa + py * ca;
  }
}

function rotateAround(node: Node, pivot: Node, ang: number): void {
  const dx = node.pos.x - pivot.pos.x;
  const dy = node.pos.y - pivot.pos.y;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  node.pos.x = pivot.pos.x + dx * ca - dy * sa;
  node.pos.y = pivot.pos.y + dx * sa + dy * ca;
}

function satisfyDistance(segments: Segment[], nodes: Node[]): void {
  for (const seg of segments) {
    const a = nodes[seg.baseNode];
    const b = nodes[seg.tipNode];
    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const diff = (d - seg.restLength) / d;
    const stiff = seg.material === "soft" ? 0.5 : 0.9;
    const ox = dx * diff * 0.5 * stiff;
    const oy = dy * diff * 0.5 * stiff;
    a.pos.x += ox;
    a.pos.y += oy;
    b.pos.x -= ox;
    b.pos.y -= oy;
  }
}

function confineToPool(nodes: Node[], env: Environment): void {
  const w = env.cfg.worldWidth;
  const h = env.cfg.worldHeight;
  for (const n of nodes) {
    if (n.pos.x < n.radius) {
      n.pos.x = n.radius;
      n.prev.x = n.pos.x + (n.pos.x - n.prev.x) * 0.5;
    } else if (n.pos.x > w - n.radius) {
      n.pos.x = w - n.radius;
      n.prev.x = n.pos.x + (n.pos.x - n.prev.x) * 0.5;
    }
    if (n.pos.y < n.radius) {
      n.pos.y = n.radius;
      n.prev.y = n.pos.y + (n.pos.y - n.prev.y) * 0.5;
    } else if (n.pos.y > h - n.radius) {
      n.pos.y = h - n.radius;
      n.prev.y = n.pos.y + (n.pos.y - n.prev.y) * 0.5;
    }
  }
}

/** Heading points from the body centroid toward the nose (root segment base). */
function updateHeading(c: Creature): void {
  const ph = c.phenotype;
  if (!ph.segments.length) return;
  const nose = ph.nodes[ph.segments[0].baseNode].pos;
  const ctr = c.position();
  const dx = nose.x - ctr.x;
  const dy = nose.y - ctr.y;
  if (dx * dx + dy * dy > 0.01) c.heading = Math.atan2(dy, dx);
}
