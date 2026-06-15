import type { Vec2 } from "../core/vec2";
import type { Material, PartGene, MuscleGene } from "../genome/genome";
import type { PartDef } from "./partRegistry";

/** A point mass in the Verlet body. Nodes are shared at joints between segments. */
export interface Node {
  pos: Vec2;
  prev: Vec2;
  radius: number;
}

/** A runtime organ: the gene plus its registry definition and cached world transform. */
export interface Part {
  gene: PartGene;
  def: PartDef;
  /** World-space position, refreshed each physics step. */
  worldPos: Vec2;
  /** World-space facing angle, refreshed each physics step. */
  worldFacing: number;
  /** Health 0..1 — parts can be damaged/eaten. */
  health: number;
}

/** One articulated body segment: a capsule between two shared nodes. */
export interface Segment {
  parent: number; // segment index, -1 = root
  baseNode: number; // node index (joint to parent)
  tipNode: number; // node index (free / joint to children)
  restLength: number;
  width: number;
  material: Material;
  muscle: MuscleGene | null;
  /** Rest angle relative to parent direction. */
  restAngle: number;
  parts: Part[];
  /** Structural health 0..1; destroyed core segments can kill the creature. */
  health: number;
  armor: number;
  edible: number;
  /** Total fin surface on this segment; boosts thrust from sideways motion. */
  finArea: number;
  /** Distance (in segments) from the root; drives wave phasing & tail emphasis. */
  chainDepth: number;
}

/** The full derived body of a creature. Rebuilt from genome at birth. */
export interface Phenotype {
  nodes: Node[];
  segments: Segment[];
  // Aggregates used by the energy economy and physics.
  totalMass: number;
  totalDrag: number;
  photoArea: number;
  maintenanceCost: number;
  /** Sum of structural mass that counts as edible tissue (for being eaten). */
  edibleMass: number;
  /** Bounding radius from centroid, for broad-phase + culling. */
  boundRadius: number;
  /** Deepest chainDepth across segments (>=0). */
  maxChainDepth: number;
  // Capability flags derived from parts, used by brain/feeding/reproduction.
  hasMouth: boolean;
  hasEye: boolean;
  hasChemosensor: boolean;
  hasLeaf: boolean;
  hasBud: boolean;
  hasSexual: boolean;
}

/**
 * Partition the segment tree into maximal chains for spine-ribbon rendering.
 * A new chain starts at the root and at every branch child; it extends while a
 * segment has exactly one child. Every segment belongs to exactly one chain, so
 * a linear body is one ribbon, a jelly is a hub + radial spokes, and branch
 * mutants get extra ribbons. Returns arrays of segment indices.
 */
export function chainsOf(p: Phenotype): number[][] {
  const n = p.segments.length;
  if (n === 0) return [];
  const children: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const parent = p.segments[i].parent;
    if (parent >= 0 && parent < n) children[parent].push(i);
  }
  const chains: number[][] = [];
  for (let i = 0; i < n; i++) {
    const parent = p.segments[i].parent;
    const isHead = parent < 0 || parent >= n || children[parent].length > 1;
    if (!isHead) continue;
    const chain: number[] = [i];
    let cur = i;
    while (children[cur].length === 1) {
      cur = children[cur][0];
      chain.push(cur);
    }
    chains.push(chain);
  }
  return chains;
}

/** Centroid of all nodes (creature "position"). */
export const phenotypeCentroid = (p: Phenotype): Vec2 => {
  let x = 0;
  let y = 0;
  for (const n of p.nodes) {
    x += n.pos.x;
    y += n.pos.y;
  }
  const inv = p.nodes.length ? 1 / p.nodes.length : 0;
  return { x: x * inv, y: y * inv };
};
