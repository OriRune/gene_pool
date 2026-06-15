import type { Camera } from "./camera";
import type { Creature } from "../sim/creature";
import type { Part } from "../morphology/phenotype";
import { chainsOf } from "../morphology/phenotype";
import type { Environment } from "../sim/environment";
import type { Vec2 } from "../core/vec2";

/**
 * Organic creature rendering. Each body is drawn as smooth tapering SPINE
 * RIBBONS (one per chain of segments) — a defined rounded head and a pointed
 * tail — instead of a union of bulgy capsules. Swim mode adds a distinctive
 * accent (fish tail fin, eel ribbon, jelly bell, drift fronds), and parts are
 * big, color-coded, and animated by function (jaws chomp, eyes track prey, fins
 * beat, leaves shimmer) so an observer can tell at a glance what they do.
 *
 * Three LOD tiers keep hundreds of creatures cheap: blob (far) -> flat ribbon
 * (mid) -> full detail with shading, accents, and animated parts (close).
 */

type Tier = 0 | 1 | 2;

/** Functional color palette — overrides body hue so a part's role reads instantly. */
const PART_COLOR = {
  feed: "255,95,80", // mouth
  eye: "150,220,255", // iris
  photo: "110,205,130", // leaf
  defense: "232,236,244", // spike / plate (bone)
  repro: "255,170,210", // sexual organ
  chemo: "185,165,255", // chemosensor
  toxin: "205,255,95", // toxin gland
} as const;

export function drawCreatureBody(ctx: CanvasRenderingContext2D, cam: Camera, c: Creature, env: Environment): void {
  const ph = c.phenotype;
  const a = c.genome.appearance;
  const mode = c.genome.locomotion.mode;
  const z = cam.zoom;
  const screenR = ph.boundRadius * z;
  const tier: Tier = screenR < 5 ? 0 : screenR < 16 ? 1 : 2;

  // Autotrophs render as rooted plants (stems + fronds), never the animal body.
  if (c.genome.trophic === "autotroph" && !c.corpse) {
    drawPlant(ctx, cam, c, env, tier, screenR);
    return;
  }

  // Corpses desaturate and fade as they decay.
  const decay = c.corpse ? clamp(c.corpseTimer / Math.max(1, c.corpseLifetime), 0, 1) : 1;
  const hue = a.hue;
  const sat = c.corpse ? a.saturation * 0.18 : a.saturation;
  const lit = c.corpse ? a.lightness * 0.55 : a.lightness;

  // Firmer bodies; only true jellies / high-transparency genes stay translucent.
  const jelly = mode === "pulse" && !c.corpse;
  const baseAlpha = clamp(1 - a.transparency * (jelly ? 1 : 0.5), jelly ? 0.4 : 0.62, 1);
  const alpha = c.corpse ? clamp(0.15 + 0.5 * decay, 0.12, 0.7) : baseAlpha;

  // Pulse creatures squish their bell toward the centroid in render-space.
  const squish = jelly ? pulseSquish(c) : 0;
  const ctr = c.position();
  const wpos = (p: Vec2): Vec2 =>
    squish > 0 ? cam.worldToScreen({ x: lerp(p.x, ctr.x, squish), y: lerp(p.y, ctr.y, squish) }) : cam.worldToScreen(p);

  // --- Tier 0: a single soft blob, oriented along heading ---
  if (tier === 0) {
    const s = cam.worldToScreen(ctr);
    ctx.fillStyle = hsla(hue, sat, lit, alpha);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, Math.max(1.5, screenR * 0.85), Math.max(1, screenR * 0.5), c.heading, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const chains = chainsOf(ph);
  const mainChain = chains.find((ch) => ch[0] === 0) ?? chains[0];

  // --- Build the body silhouette from spine ribbons ---
  const path = new Path2D();
  for (const chain of chains) {
    const { P, half } = centerline(ph, chain, mode, z, wpos);
    addRibbon(path, P, half);
  }

  // Behind-body accents (bell dome, tail fin) so the body sits on top.
  if (!c.corpse) drawModeAccentBehind(ctx, cam, c, wpos, tier, alpha, mainChain);

  if (tier === 2) {
    // Subtle, flatter volume shading so the OUTLINE stays the dominant read.
    const s = cam.worldToScreen(ctr);
    const perp = { x: Math.cos(c.heading + Math.PI / 2), y: Math.sin(c.heading + Math.PI / 2) };
    const grad = ctx.createLinearGradient(
      s.x - perp.x * screenR,
      s.y - perp.y * screenR,
      s.x + perp.x * screenR,
      s.y + perp.y * screenR,
    );
    grad.addColorStop(0, hsla(hue, sat, lit * 0.82, alpha));
    grad.addColorStop(0.5, hsla(hue, sat, lit, alpha));
    grad.addColorStop(1, hsla(hue, sat, Math.min(0.95, lit + 0.1), alpha));
    ctx.fillStyle = grad;
    ctx.fill(path);
    if (!c.corpse) drawPattern(ctx, cam, path, c, alpha);
  } else {
    ctx.fillStyle = hsla(hue, sat, lit, alpha);
    ctx.fill(path);
  }

  // Bold dark rim outline — the body frame is the primary silhouette cue.
  ctx.strokeStyle = hsla(hue, Math.min(1, sat + 0.1), lit * 0.3, Math.min(1, alpha + 0.35));
  ctx.lineWidth = Math.max(1.2, 1.8 * z);
  ctx.lineJoin = "round";
  ctx.stroke(path);

  if (c.corpse) return; // decaying husk: no accents or animated parts

  drawModeAccentFront(ctx, cam, c, wpos, tier, alpha, mainChain);

  // --- Parts ---
  for (const seg of ph.segments) {
    for (const part of seg.parts) drawPart(ctx, cam, part, c, tier, wpos, env);
  }
}

// --- plant renderer ------------------------------------------------------
/**
 * Rooted autotroph: green stems/branches (tapering strokes following the segment
 * graph) with prominent leaf blades. Radial/branching/kelp/mat forms read
 * straight from the genome's segment layout; the body sways from physics.
 */
function drawPlant(ctx: CanvasRenderingContext2D, cam: Camera, c: Creature, env: Environment, tier: Tier, screenR: number): void {
  const ph = c.phenotype;
  const a = c.genome.appearance;
  const z = cam.zoom;
  // Pull the stem color firmly into green, keyed off the genome hue for variety.
  const stemHue = 95 + ((a.hue - 130) * 0.25 + 360) % 40;
  const alpha = clamp(1 - a.transparency * 0.4, 0.6, 1);

  if (tier === 0) {
    const s = cam.worldToScreen(c.position());
    ctx.fillStyle = hsla(stemHue, 0.55, 0.42, alpha);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, Math.max(1.5, screenR * 0.8), Math.max(1, screenR * 0.7), 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Holdfast nub at the base.
  const base0 = cam.worldToScreen(ph.nodes[ph.segments[0].baseNode].pos);
  ctx.fillStyle = hsla(35, 0.35, 0.3, alpha);
  dot(ctx, base0.x, base0.y, Math.max(1.5, 2.5 * z));

  // Stems (back to front: roots first).
  ctx.lineCap = "round";
  const maxD = Math.max(1, ph.maxChainDepth);
  for (const seg of ph.segments) {
    const base = cam.worldToScreen(ph.nodes[seg.baseNode].pos);
    const tip = cam.worldToScreen(ph.nodes[seg.tipNode].pos);
    const fade = 0.28 + 0.12 * (1 - seg.chainDepth / maxD);
    ctx.strokeStyle = hsla(stemHue + 10, 0.5, fade, alpha);
    ctx.lineWidth = Math.max(1, seg.width * 0.35 * z);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }

  // Leaf blades — the prominent, recognizably-plant element.
  for (const seg of ph.segments) {
    for (const part of seg.parts) {
      if (part.def.type !== "leaf") continue;
      const p = cam.worldToScreen(part.worldPos);
      const area = part.gene.params.area ?? 1;
      const light = env.lightAt(part.worldPos);
      const lh = stemHue + 15;
      ctx.fillStyle = hsla(lh, 0.6, 0.4 + 0.18 * light, alpha);
      ctx.strokeStyle = hsla(lh, 0.55, 0.28, alpha * 0.8);
      ctx.lineWidth = Math.max(0.5, 0.6 * z);
      const rx = Math.max(3, 4.5 * area * z);
      const ry = Math.max(1.6, 2.2 * area * z);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, part.worldFacing, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (tier === 2) {
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(part.worldFacing) * rx, p.y - Math.sin(part.worldFacing) * rx);
        ctx.lineTo(p.x + Math.cos(part.worldFacing) * rx, p.y + Math.sin(part.worldFacing) * rx);
        ctx.stroke();
      }
    }
  }
}

// --- spine ribbon --------------------------------------------------------
interface Centerline {
  P: Vec2[]; // screen-space centerline points
  half: number[]; // screen-space half-widths
}

function centerline(
  ph: Creature["phenotype"],
  chain: number[],
  mode: Creature["genome"]["locomotion"]["mode"],
  z: number,
  wpos: (p: Vec2) => Vec2,
): Centerline {
  const segs = chain.map((i) => ph.segments[i]);
  const P: Vec2[] = [wpos(ph.nodes[segs[0].baseNode].pos)];
  for (const s of segs) P.push(wpos(ph.nodes[s.tipNode].pos));
  const widths: number[] = [segs[0].width];
  for (const s of segs) widths.push(s.width);

  const m = P.length;
  const half: number[] = [];
  for (let j = 0; j < m; j++) {
    const t = m > 1 ? j / (m - 1) : 0;
    half.push(Math.max(1, widths[j] * 0.42 * z * widthProfile(mode, t)));
  }
  return { P, half };
}

/** Per-mode width profile along the body (t: 0 head .. 1 tail). */
function widthProfile(mode: Creature["genome"]["locomotion"]["mode"], t: number): number {
  switch (mode) {
    case "fish": {
      // Full near the front third, tapering to a slim tail.
      const peak = Math.exp(-((t - 0.28) * (t - 0.28)) / 0.08);
      return 0.55 + 0.85 * peak - 0.3 * t;
    }
    case "undulate":
      return 0.95 - 0.55 * t; // slim eel ribbon
    case "drift":
      return 1 - 0.35 * t;
    default:
      return 1 - 0.5 * t; // pulse spokes & default
  }
}

export function addRibbon(path: Path2D, P: Vec2[], half: number[]): void {
  const m = P.length;
  if (m === 1) {
    path.moveTo(P[0].x + half[0], P[0].y);
    path.arc(P[0].x, P[0].y, half[0], 0, Math.PI * 2);
    return;
  }
  const N: Vec2[] = [];
  for (let j = 0; j < m; j++) {
    const prev = P[Math.max(0, j - 1)];
    const next = P[Math.min(m - 1, j + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const l = Math.hypot(tx, ty) || 1;
    N.push({ x: -ty / l, y: tx / l });
  }
  const L = P.map((p, j) => ({ x: p.x + N[j].x * half[j], y: p.y + N[j].y * half[j] }));
  const R = P.map((p, j) => ({ x: p.x - N[j].x * half[j], y: p.y - N[j].y * half[j] }));

  // tail point (extend slightly past the last centerline point)
  const td = unit(sub(P[m - 1], P[m - 2]));
  const tail = { x: P[m - 1].x + td.x * half[m - 1] * 0.9, y: P[m - 1].y + td.y * half[m - 1] * 0.9 };
  // head back point (extend past the first point, opposite the body)
  const hd = unit(sub(P[0], P[1]));
  const head = { x: P[0].x + hd.x * half[0] * 0.9, y: P[0].y + hd.y * half[0] * 0.9 };

  path.moveTo(L[0].x, L[0].y);
  smoothSide(path, L);
  path.quadraticCurveTo(tail.x, tail.y, R[m - 1].x, R[m - 1].y);
  smoothSide(path, R.slice().reverse());
  path.quadraticCurveTo(head.x, head.y, L[0].x, L[0].y);
  path.closePath();
}

/** Continue the current sub-path smoothly through points S (already at S[0]). */
function smoothSide(path: Path2D, S: Vec2[]): void {
  const n = S.length;
  if (n <= 2) {
    if (n === 2) path.lineTo(S[1].x, S[1].y);
    return;
  }
  for (let i = 1; i < n - 1; i++) {
    const mx = (S[i].x + S[i + 1].x) / 2;
    const my = (S[i].y + S[i + 1].y) / 2;
    path.quadraticCurveTo(S[i].x, S[i].y, mx, my);
  }
  path.lineTo(S[n - 1].x, S[n - 1].y);
}

// --- patterns ------------------------------------------------------------
function drawPattern(ctx: CanvasRenderingContext2D, cam: Camera, path: Path2D, c: Creature, alpha: number): void {
  const a = c.genome.appearance;
  if (a.patternKind === 0) return;
  ctx.save();
  ctx.clip(path);
  const dark = hsla(a.hue, a.saturation, a.lightness * 0.5, alpha * 0.6);
  const light = hsla((a.hue + 30) % 360, a.saturation, Math.min(0.95, a.lightness + 0.25), alpha * 0.6);
  const ph = c.phenotype;
  if (a.patternKind === 1) {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2 * Math.max(1, cam.zoom * 0.5);
    for (const seg of ph.segments) {
      if (seg.chainDepth % 2 === 1) continue;
      const s1 = cam.worldToScreen(ph.nodes[seg.baseNode].pos);
      const s2 = cam.worldToScreen(ph.nodes[seg.tipNode].pos);
      const mx = (s1.x + s2.x) / 2;
      const my = (s1.y + s2.y) / 2;
      const px = -(s2.y - s1.y);
      const py = s2.x - s1.x;
      const l = Math.hypot(px, py) || 1;
      const r = seg.width * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(mx - (px / l) * r, my - (py / l) * r);
      ctx.lineTo(mx + (px / l) * r, my + (py / l) * r);
      ctx.stroke();
    }
  } else if (a.patternKind === 2) {
    ctx.fillStyle = light;
    for (const seg of ph.segments) {
      const s = cam.worldToScreen(ph.nodes[seg.baseNode].pos);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(1.5, cam.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.stroke(path);
  }
  ctx.restore();
}

// --- swim-style accents --------------------------------------------------
/** Accents drawn BEHIND the body (so the silhouette sits on top). */
function drawModeAccentBehind(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  c: Creature,
  wpos: (p: Vec2) => Vec2,
  tier: Tier,
  alpha: number,
  mainChain: number[],
): void {
  if (tier < 1 || !mainChain) return;
  const a = c.genome.appearance;
  const mode = c.genome.locomotion.mode;
  const ph = c.phenotype;

  if (mode === "fish") {
    // Forked caudal fin at the tail, swaying with the swim cycle.
    const tailSeg = ph.segments[mainChain[mainChain.length - 1]];
    const tip = wpos(ph.nodes[tailSeg.tipNode].pos);
    const base = wpos(ph.nodes[tailSeg.baseNode].pos);
    const ang = Math.atan2(tip.y - base.y, tip.x - base.x) + Math.sin(c.phase * 3) * 0.25;
    const finLen = (tailSeg.width + 6) * cam.zoom;
    ctx.fillStyle = hsla(a.hue, a.saturation, Math.min(0.9, a.lightness + 0.1), alpha * 0.45);
    for (const spread of [0.5, -0.5]) {
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x + Math.cos(ang + spread) * finLen, tip.y + Math.sin(ang + spread) * finLen);
      ctx.lineTo(tip.x + Math.cos(ang + spread * 0.3) * finLen * 0.6, tip.y + Math.sin(ang + spread * 0.3) * finLen * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (mode === "drift") {
    // Soft frond halo for plankton / autotrophs.
    const s = cam.worldToScreen(c.position());
    ctx.fillStyle = hsla(a.hue, a.saturation, Math.min(0.95, a.lightness + 0.2), alpha * 0.1);
    ctx.beginPath();
    ctx.arc(s.x, s.y, ph.boundRadius * cam.zoom * 1.35, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Accents drawn IN FRONT of the body (bell dome, tentacle wisps). */
function drawModeAccentFront(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  c: Creature,
  wpos: (p: Vec2) => Vec2,
  tier: Tier,
  alpha: number,
  mainChain: number[],
): void {
  if (tier < 2 || !mainChain) return;
  const a = c.genome.appearance;
  if (c.genome.locomotion.mode !== "pulse") return;
  const ph = c.phenotype;

  // Bell dome over the hub (first segment of the main chain).
  const hub = ph.segments[mainChain[0]];
  const base = wpos(ph.nodes[hub.baseNode].pos);
  const tip = wpos(ph.nodes[hub.tipNode].pos);
  const cx = (base.x + tip.x) / 2;
  const cy = (base.y + tip.y) / 2;
  const r = ph.boundRadius * cam.zoom * (1 - pulseSquish(c) * 1.5);
  ctx.fillStyle = hsla(a.hue, a.saturation, Math.min(0.92, a.lightness + 0.15), alpha * 0.3);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.95, r * 0.7, c.heading, 0, Math.PI * 2);
  ctx.fill();

  // Tentacle wisps trailing from the rear.
  const s = cam.worldToScreen(c.position());
  const back = c.heading + Math.PI;
  ctx.strokeStyle = hsla(a.hue, a.saturation, a.lightness, alpha * 0.35);
  ctx.lineWidth = Math.max(1, cam.zoom);
  for (let i = -2; i <= 2; i++) {
    const off = i * 0.25;
    const wob = Math.sin(c.phase * 1.5 + i) * 4 * cam.zoom;
    ctx.beginPath();
    ctx.moveTo(s.x + Math.cos(back + off) * r * 0.4, s.y + Math.sin(back + off) * r * 0.4);
    ctx.quadraticCurveTo(
      s.x + Math.cos(back + off) * r + wob,
      s.y + Math.sin(back + off) * r,
      s.x + Math.cos(back + off) * r * 1.8 + wob,
      s.y + Math.sin(back + off) * r * 1.8,
    );
    ctx.stroke();
  }
}

// --- parts ---------------------------------------------------------------
function drawPart(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  part: Part,
  c: Creature,
  tier: Tier,
  wpos: (p: Vec2) => Vec2,
  env: Environment,
): void {
  const z = cam.zoom;
  const p = wpos(part.worldPos);
  const type = part.def.type;
  if (tier === 1 && type !== "eye" && type !== "mouth" && type !== "leaf") return;

  switch (type) {
    case "eye": {
      const r = Math.max(2, 3.2 * z);
      ctx.fillStyle = "rgba(248,251,255,0.97)";
      dot(ctx, p.x, p.y, r);
      // Pupil glances toward the current target (threat > food > mate).
      const tgt = c.perception.threatDir ?? c.perception.foodDir ?? c.perception.mateDir;
      const gx = tgt ? tgt.x : Math.cos(c.heading);
      const gy = tgt ? tgt.y : Math.sin(c.heading);
      const gl = Math.hypot(gx, gy) || 1;
      const off = r * 0.4;
      const px = p.x + (gx / gl) * off;
      const py = p.y + (gy / gl) * off;
      ctx.fillStyle = `rgba(${PART_COLOR.eye},0.95)`;
      dot(ctx, px, py, r * 0.62);
      ctx.fillStyle = "rgba(15,20,30,0.95)";
      dot(ctx, px, py, r * 0.34);
      if (tier === 2) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        dot(ctx, px - r * 0.2, py - r * 0.2, r * 0.16);
      }
      break;
    }
    case "mouth": {
      const animal = (part.gene.params.animalEff ?? 0) > (part.gene.params.plantEff ?? 0);
      // Jaw opens when feeding / hunting.
      const open =
        c.intent.bite ? 1 : c.intent.state === "hunt" ? 0.3 + 0.3 * Math.abs(Math.sin(c.phase * 4)) : 0.12;
      const r = Math.max(2, (animal ? 3.6 : 3) * z);
      const ang = part.worldFacing;
      ctx.fillStyle = `rgba(${PART_COLOR.feed},0.92)`;
      ctx.beginPath();
      if (animal) {
        // angular maw (two jaws)
        const spread = 0.25 + open * 0.6;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(ang + spread) * r, p.y + Math.sin(ang + spread) * r);
        ctx.lineTo(p.x + Math.cos(ang) * r * 0.5, p.y + Math.sin(ang) * r * 0.5);
        ctx.lineTo(p.x + Math.cos(ang - spread) * r, p.y + Math.sin(ang - spread) * r);
        ctx.closePath();
      } else {
        // round grazing mouth
        ctx.ellipse(p.x, p.y, r, r * (0.4 + open * 0.6), ang, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    }
    case "leaf": {
      const area = part.gene.params.area ?? 1;
      const light = env.lightAt(part.worldPos);
      const shimmer = 0.45 + 0.45 * light;
      ctx.fillStyle = `rgba(${PART_COLOR.photo},${shimmer})`;
      ctx.strokeStyle = "rgba(70,150,80,0.6)";
      ctx.lineWidth = Math.max(0.5, 0.6 * z);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(3, 4 * area * z), Math.max(1.6, 2 * area * z), part.worldFacing, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // midrib
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(part.worldFacing) * 4 * area * z, p.y - Math.sin(part.worldFacing) * 4 * area * z);
      ctx.lineTo(p.x + Math.cos(part.worldFacing) * 4 * area * z, p.y + Math.sin(part.worldFacing) * 4 * area * z);
      ctx.stroke();
      break;
    }
    case "fin": {
      // Beating membrane on the body edge.
      const size = (part.gene.params.size ?? 1) * 7 * z;
      const beat = Math.sin(c.phase * 3 + part.gene.along * 4) * 0.4;
      const ang = part.worldFacing + Math.PI / 2 + beat;
      ctx.fillStyle = "rgba(175,215,240,0.3)";
      ctx.strokeStyle = "rgba(195,228,248,0.45)";
      ctx.lineWidth = Math.max(0.5, 0.7 * z);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(3, size), Math.max(1.2, size * 0.4), ang, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "spike": {
      const len = (part.gene.params.length ?? 1) * 8 * z;
      const w = 1.6 * z;
      const ang = part.worldFacing;
      ctx.fillStyle = `rgba(${PART_COLOR.defense},0.92)`;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len);
      ctx.lineTo(p.x + Math.cos(ang + 1.6) * w, p.y + Math.sin(ang + 1.6) * w);
      ctx.lineTo(p.x + Math.cos(ang - 1.6) * w, p.y + Math.sin(ang - 1.6) * w);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "plate":
      if (tier < 2) break;
      ctx.strokeStyle = `rgba(${PART_COLOR.defense},0.85)`;
      ctx.lineWidth = Math.max(1, 2 * z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2.5, 3.5 * z), part.worldFacing - 1, part.worldFacing + 1);
      ctx.stroke();
      break;
    case "chemosensor":
      if (tier < 2) break;
      ctx.fillStyle = `rgba(${PART_COLOR.chemo},0.75)`;
      dot(ctx, p.x, p.y, Math.max(1, 1.6 * z));
      ctx.strokeStyle = `rgba(${PART_COLOR.chemo},0.3)`;
      ctx.lineWidth = 0.6 * z;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, 3 * z), 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "toxin":
      if (tier < 2) break;
      ctx.fillStyle = `rgba(${PART_COLOR.toxin},0.78)`;
      dot(ctx, p.x, p.y, Math.max(1.3, 2.2 * z));
      break;
    case "sexual":
      if (tier < 2) break;
      ctx.fillStyle = `rgba(${PART_COLOR.repro},0.8)`;
      dot(ctx, p.x, p.y, Math.max(1.2, 2 * z));
      break;
    default:
      break;
  }
}

// --- helpers -------------------------------------------------------------
function pulseSquish(c: Creature): number {
  const stroke = Math.max(0, Math.sin(c.phase * 0.35 * c.genome.locomotion.pulseRate));
  return stroke * stroke * 0.16;
}
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function hsla(h: number, s: number, l: number, a: number): string {
  return `hsla(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%, ${a})`;
}
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const unit = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
