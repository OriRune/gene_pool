import type { Genome, SegmentGene, PartGene } from "../genome/genome";
import { PART_REGISTRY, MATERIAL_PROPS } from "./partRegistry";
import type { Node, Part, Segment, Phenotype } from "./phenotype";
import { v, type Vec2 } from "../core/vec2";

/**
 * Morphogenesis: build a runtime phenotype from a genome. Invalid genes are
 * repaired (out-of-range parents become root, params clamped, missing fields
 * defaulted) so the simulation never crashes on a bad mutation.
 *
 * The body is laid out in local space then transformed to `origin` at `angle`.
 */
export function buildPhenotype(genome: Genome, origin: Vec2, angle: number): Phenotype {
  const nodes: Node[] = [];
  const segments: Segment[] = [];

  // Local-space placement: walk segments, each extends from its parent's tip.
  // We track each segment's tip position and absolute direction in local space.
  const segTipLocal: Vec2[] = [];
  const segDir: number[] = [];

  const segGenes = genome.segments.length ? genome.segments : [fallbackSegment()];

  for (let i = 0; i < segGenes.length; i++) {
    const g = segGenes[i];
    const parent = g.parent >= 0 && g.parent < i ? g.parent : -1;

    let baseLocal: Vec2;
    let dir: number;
    let baseNode: number;
    if (parent === -1) {
      baseLocal = v(0, 0);
      dir = g.angle;
      baseNode = pushNode(nodes, baseLocal, g.width);
    } else {
      baseLocal = segTipLocal[parent];
      dir = segDir[parent] + g.angle;
      baseNode = segments[parent].tipNode; // share the parent's tip node
    }

    const tipLocal: Vec2 = {
      x: baseLocal.x + Math.cos(dir) * g.length,
      y: baseLocal.y + Math.sin(dir) * g.length,
    };
    const tipNode = pushNode(nodes, tipLocal, g.width);

    const mat = MATERIAL_PROPS[g.material] ?? MATERIAL_PROPS.soft;
    const parts = g.parts.map((pg) => buildPart(pg)).filter((p): p is Part => p !== null);

    segments.push({
      parent,
      baseNode,
      tipNode,
      restLength: g.length,
      width: g.width,
      material: g.material,
      muscle: g.muscle,
      restAngle: g.angle,
      parts,
      health: 1,
      armor: mat.armor + plateArmor(parts),
      edible: mat.edible,
      finArea: finAreaOf(parts),
      // Parent is always an earlier index (repaired above), so its depth is set.
      chainDepth: parent === -1 ? 0 : segments[parent].chainDepth + 1,
    });
    segTipLocal[i] = tipLocal;
    segDir[i] = dir;
  }

  // Transform local -> world.
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  for (const n of nodes) {
    const lx = n.pos.x;
    const ly = n.pos.y;
    n.pos = { x: origin.x + lx * ca - ly * sa, y: origin.y + lx * sa + ly * ca };
    n.prev = { x: n.pos.x, y: n.pos.y };
  }

  return finalizeAggregates({
    nodes,
    segments,
    totalMass: 0,
    totalDrag: 0,
    photoArea: 0,
    maintenanceCost: 0,
    edibleMass: 0,
    boundRadius: 0,
    maxChainDepth: 0,
    hasMouth: false,
    hasEye: false,
    hasChemosensor: false,
    hasLeaf: false,
    hasBud: false,
    hasSexual: false,
  });
}

function pushNode(nodes: Node[], localPos: Vec2, width: number): number {
  nodes.push({ pos: { x: localPos.x, y: localPos.y }, prev: v(), radius: Math.max(1.5, width * 0.5) });
  return nodes.length - 1;
}

function buildPart(pg: PartGene): Part | null {
  const def = PART_REGISTRY[pg.type];
  if (!def) return null;
  // Clamp params to registry ranges, filling any missing with defaults.
  const params: Record<string, number> = { ...def.defaults };
  for (const key of Object.keys(def.defaults)) {
    const raw = pg.params?.[key];
    const [min, max] = def.clamps[key] ?? [-Infinity, Infinity];
    params[key] = clamp(raw ?? def.defaults[key], min, max);
  }
  return {
    gene: { ...pg, params, along: clamp(pg.along, 0, 1), side: pg.side >= 0 ? 1 : -1 },
    def,
    worldPos: v(),
    worldFacing: pg.facing,
    health: 1,
  };
}

function plateArmor(parts: Part[]): number {
  let a = 0;
  for (const p of parts) if (p.def.type === "plate") a += p.gene.params.hardness ?? 0;
  return a;
}

function finAreaOf(parts: Part[]): number {
  let a = 0;
  for (const p of parts) if (p.def.type === "fin") a += p.gene.params.size ?? 0;
  return a;
}

/** Compute mass/drag/photo/maintenance aggregates and capability flags. */
export function finalizeAggregates(p: Phenotype): Phenotype {
  let mass = 0;
  let drag = 0;
  let photo = 0;
  let maint = 0;
  let edible = 0;
  let maxDepth = 0;
  for (const seg of p.segments) {
    if (seg.chainDepth > maxDepth) maxDepth = seg.chainDepth;
    const mat = MATERIAL_PROPS[seg.material] ?? MATERIAL_PROPS.soft;
    const area = seg.restLength * seg.width;
    mass += area * mat.density;
    drag += area * mat.drag;
    maint += area * mat.maintenance;
    edible += area * mat.edible;
    for (const part of seg.parts) {
      mass += part.def.mass * partScale(part);
      drag += part.def.drag * partScale(part);
      maint += part.def.maintenance * partScale(part);
      if (part.def.type === "leaf") photo += (part.gene.params.area ?? 1) * (part.gene.params.efficiency ?? 0.5);
      if (part.def.type === "mouth") p.hasMouth = true;
      if (part.def.type === "eye") p.hasEye = true;
      if (part.def.type === "chemosensor") p.hasChemosensor = true;
      if (part.def.type === "leaf") p.hasLeaf = true;
      if (part.def.type === "bud") p.hasBud = true;
      if (part.def.type === "sexual") p.hasSexual = true;
    }
  }
  p.totalMass = Math.max(0.1, mass);
  p.totalDrag = Math.max(0.1, drag);
  p.photoArea = photo;
  p.maintenanceCost = maint;
  p.edibleMass = edible;
  p.maxChainDepth = maxDepth;

  // Bounding radius from centroid.
  let cx = 0;
  let cy = 0;
  for (const n of p.nodes) {
    cx += n.pos.x;
    cy += n.pos.y;
  }
  const inv = p.nodes.length ? 1 / p.nodes.length : 0;
  cx *= inv;
  cy *= inv;
  let r = 4;
  for (const n of p.nodes) r = Math.max(r, Math.hypot(n.pos.x - cx, n.pos.y - cy) + n.radius);
  p.boundRadius = r;
  return p;
}

/** Refresh each part's world position & facing from current node positions. Call after physics. */
export function refreshPartTransforms(p: Phenotype): void {
  for (const seg of p.segments) {
    const base = p.nodes[seg.baseNode].pos;
    const tip = p.nodes[seg.tipNode].pos;
    const axx = tip.x - base.x;
    const axy = tip.y - base.y;
    const axisAngle = Math.atan2(axy, axx);
    const len = Math.hypot(axx, axy) || 1;
    // Perpendicular unit (for lateral 'side' offset).
    const px = -axy / len;
    const py = axx / len;
    for (const part of seg.parts) {
      const t = part.gene.along;
      const off = part.gene.side * seg.width * 0.5;
      part.worldPos.x = base.x + axx * t + px * off;
      part.worldPos.y = base.y + axy * t + py * off;
      part.worldFacing = axisAngle + part.gene.facing;
    }
  }
}

const partScale = (part: Part): number => {
  // Bigger parameters cost more, keeping evolution from free over-building.
  const pr = part.gene.params;
  if (part.def.type === "leaf") return pr.area ?? 1;
  if (part.def.type === "fin") return pr.size ?? 1;
  if (part.def.type === "spike") return pr.length ?? 1;
  if (part.def.type === "plate") return pr.hardness ?? 1;
  if (part.def.type === "eye") return 0.5 + (pr.range ?? 80) / 200;
  if (part.def.type === "storage") return (pr.capacity ?? 20) / 20;
  return 1;
};

const clamp = (x: number, min: number, max: number): number =>
  x < min ? min : x > max ? max : x;

function fallbackSegment(): SegmentGene {
  return { parent: -1, length: 12, width: 6, angle: 0, material: "soft", muscle: null, parts: [] };
}
