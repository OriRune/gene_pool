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
/** Max per-step node displacement (px). Caps Verlet blow-ups that teleport bodies. */
const MAX_STEP = 7;
/** Forward bias so swimmers default to moving nose-first (not a coin-flip). */
const FORWARD_RECTIFY = 0.5;

export function stepPhysics(c: Creature, env: Environment, dt: number): void {
  // Autotrophs are rooted plants — they sway in place instead of swimming.
  if (c.genome.trophic === "autotroph") {
    stepRootedPhysics(c, env, dt);
    return;
  }
  const ph = c.phenotype;
  const nodes = ph.nodes;
  const mode = c.genome.locomotion.mode;

  c.phase += dt * Math.PI * 2;

  applyAnisotropicDrag(ph.segments, nodes);
  integrate(c, env, dt);

  // Joint-bending modes animate their bodies inside the constraint loop.
  const joint = mode === "undulate" || mode === "fish" || mode === "row";
  for (let it = 0; it < CONSTRAINT_ITERATIONS; it++) {
    if (joint) jointDrive(c, dt, mode);
    satisfyDistance(ph.segments, nodes);
  }
  // Bound total per-step motion (after muscle + constraint moves) so an unstable
  // body can't teleport across the pool. `prev` still holds the pre-integrate pos.
  clampStep(nodes);

  // Propulsion impulses apply as velocity for the next step (after the clamp).
  if (mode === "pulse") pulseDrive(c);
  else if (mode === "drift") driftDrive(c);
  else if (mode === "row") rowDrive(c);
  else if (joint) forwardRectify(c);

  confineToPool(nodes, env);
  updateHeading(c);
}

/** Limit each node's net displacement this step to MAX_STEP (anti-teleport). */
function clampStep(nodes: Node[]): void {
  for (const n of nodes) {
    const dx = n.pos.x - n.prev.x;
    const dy = n.pos.y - n.prev.y;
    const d = Math.hypot(dx, dy);
    if (d > MAX_STEP) {
      const s = MAX_STEP / d;
      n.pos.x = n.prev.x + dx * s;
      n.pos.y = n.prev.y + dy * s;
    }
  }
}

/** A gentle push along the heading so joint swimmers default to moving forward. */
function forwardRectify(c: Creature): void {
  const drive = c.intent.drive;
  if (drive < 0.01) return;
  let hasMuscle = false;
  for (const seg of c.phenotype.segments)
    if (seg.muscle) {
      hasMuscle = true;
      break;
    }
  if (!hasMuscle) return;
  const thrust = drive * FORWARD_RECTIFY;
  const fx = Math.cos(c.heading) * thrust;
  const fy = Math.sin(c.heading) * thrust;
  for (const n of c.phenotype.nodes) {
    n.prev.x -= fx;
    n.prev.y -= fy;
  }
}

/**
 * Rooted plant physics: the base segment holds fast at the anchor (a holdfast),
 * upper nodes sway gently with the current + a slow wobble, and buoyant fronds
 * drift upward — kelp/branch-like motion with no propulsion.
 */
export function stepRootedPhysics(c: Creature, env: Environment, dt: number): void {
  const ph = c.phenotype;
  c.phase += dt * Math.PI * 2;
  applyAnisotropicDrag(ph.segments, ph.nodes);
  integrate(c, env, dt);
  // A faint wobble so plants feel alive even in still water.
  const sway = Math.sin(c.phase * 0.5) * 0.05;
  for (const n of ph.nodes) n.pos.x += sway;
  for (let it = 0; it < CONSTRAINT_ITERATIONS; it++) satisfyDistance(ph.segments, ph.nodes);
  clampStep(ph.nodes);
  // Hold the base segment at the anchor (rooted), killing its velocity.
  const base = ph.nodes[ph.segments[0].baseNode];
  if (base) {
    base.pos.x += (c.anchor.x - base.pos.x) * 0.25;
    base.pos.y += (c.anchor.y - base.pos.y) * 0.25;
    base.prev.x = base.pos.x;
    base.prev.y = base.pos.y;
  }
  confineToPool(ph.nodes, env);
}

/** Passive drift for a corpse: water resistance + currents + constraints, no muscles. */
export function stepCorpsePhysics(c: Creature, env: Environment, dt: number): void {
  const ph = c.phenotype;
  applyAnisotropicDrag(ph.segments, ph.nodes);
  integrate(c, env, dt);
  for (let it = 0; it < CONSTRAINT_ITERATIONS; it++) satisfyDistance(ph.segments, ph.nodes);
  confineToPool(ph.nodes, env);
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
    let vx = n.pos.x - n.prev.x + cur.x * dt * 0.5;
    let vy = n.pos.y - n.prev.y + cur.y * dt * 0.5 - buoyancy * dt;
    // Clamp velocity so an unstable body can't fling a node across the pool.
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_STEP) {
      const s = MAX_STEP / sp;
      vx *= s;
      vy *= s;
    }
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

  // One coherent body rhythm (root-most muscle) so the head->tail wave stays in
  // phase and propels consistently nose-first, instead of desyncing per segment.
  const rhythm = bodyRhythmOf(ph) * (isFish ? 1.3 : 1);
  const isRow = mode === "row";

  for (const seg of ph.segments) {
    if (!seg.muscle || seg.parent < 0) continue;
    const depth = seg.chainDepth;
    const tail = depth / maxD; // 0 at front, 1 at tail

    let amp: number;
    let phaseOff: number;
    if (isFish) {
      // Stiff front, snapping tail.
      amp = seg.muscle.flexRange * (0.12 + tail * (0.7 + loco.tailBias));
      phaseOff = depth * 0.5;
    } else if (isRow) {
      // Rowing: side limbs sweep in unison (synchronized stroke).
      amp = seg.muscle.flexRange * 0.95;
      phaseOff = 0;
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

/** Root-most muscle rhythm — the single coherent body cadence. */
function bodyRhythmOf(ph: Creature["phenotype"]): number {
  for (const seg of ph.segments) if (seg.muscle) return seg.muscle.rhythm;
  return 2.4;
}

/**
 * Rowing: side limbs sweep (animated in jointDrive); a forward lurch is applied
 * on the power-stroke half of each cycle, then the creature glides — a visible
 * row-and-glide rather than continuous thrust.
 */
function rowDrive(c: Creature): void {
  const loco = c.genome.locomotion;
  const drive = c.intent.drive;
  if (drive < 0.01) return;
  // A forward push (so rowers reliably go nose-first) modulated by the stroke so
  // it lurches on the power stroke and glides on the recovery.
  const stroke = Math.max(0, Math.sin(c.phase * bodyRhythmOf(c.phenotype)));
  const thrust = drive * FORWARD_RECTIFY * (0.5 + (0.4 + loco.rowPower * 0.6) * stroke * stroke);
  const fwd = c.heading + c.intent.turn * 0.35;
  const fx = Math.cos(fwd) * thrust;
  const fy = Math.sin(fwd) * thrust;
  for (const n of c.phenotype.nodes) {
    n.prev.x -= fx;
    n.prev.y -= fy;
  }
  rotateBody(c, c.intent.turn * 0.025 * drive);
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

/**
 * Heading points from the body centroid toward the nose (root segment base),
 * low-pass filtered so it doesn't wobble with the swim cycle — a stable heading
 * keeps the forward rectifier pushing in one direction instead of averaging out.
 */
function updateHeading(c: Creature): void {
  const ph = c.phenotype;
  if (!ph.segments.length) return;
  const nose = ph.nodes[ph.segments[0].baseNode].pos;
  const ctr = c.position();
  const dx = nose.x - ctr.x;
  const dy = nose.y - ctr.y;
  if (dx * dx + dy * dy > 0.01) {
    const target = Math.atan2(dy, dx);
    c.heading += angleDelta(c.heading, target) * 0.18;
  }
}
