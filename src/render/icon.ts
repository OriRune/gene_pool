import type { Genome } from "../genome/genome";
import { buildPhenotype, refreshPartTransforms } from "../morphology/builder";
import { chainsOf } from "../morphology/phenotype";
import { addRibbon } from "./creatureRender";
import type { Vec2 } from "../core/vec2";

/**
 * Render a small icon of a creature from its genome (used as the archive
 * thumbnail). Builds the phenotype, fits it to a square canvas, and draws the
 * segments + a few signature parts. Returns a PNG data URL, or "" when no DOM is
 * available (e.g. headless tests).
 */
export function renderIcon(genome: Genome, size: number): string {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const ph = buildPhenotype(genome, { x: 0, y: 0 }, 0);
  refreshPartTransforms(ph);

  // Fit body bounds into the icon with padding.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of ph.nodes) {
    minX = Math.min(minX, n.pos.x);
    minY = Math.min(minY, n.pos.y);
    maxX = Math.max(maxX, n.pos.x);
    maxY = Math.max(maxY, n.pos.y);
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const pad = size * 0.15;
  const scale = Math.min((size - pad * 2) / w, (size - pad * 2) / h);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const tx = (x: number) => (x - cx) * scale + size / 2;
  const ty = (y: number) => (y - cy) * scale + size / 2;

  ctx.fillStyle = "#0a1018";
  ctx.fillRect(0, 0, size, size);

  const a = genome.appearance;
  const alpha = Math.max(0.45, 1 - a.transparency * 0.5);

  // Autotrophs render as green stems + leaf blades (matches the plant renderer).
  if (genome.trophic === "autotroph") {
    ctx.lineCap = "round";
    for (const seg of ph.segments) {
      const base = ph.nodes[seg.baseNode].pos;
      const tip = ph.nodes[seg.tipNode].pos;
      ctx.strokeStyle = "hsla(110, 50%, 32%, 0.95)";
      ctx.lineWidth = Math.max(1, seg.width * 0.35 * scale);
      ctx.beginPath();
      ctx.moveTo(tx(base.x), ty(base.y));
      ctx.lineTo(tx(tip.x), ty(tip.y));
      ctx.stroke();
    }
    for (const seg of ph.segments) {
      for (const part of seg.parts) {
        if (part.def.type !== "leaf") continue;
        ctx.fillStyle = "rgba(120,205,130,0.9)";
        dot(ctx, tx(part.worldPos.x), ty(part.worldPos.y), Math.max(1.5, 2.5));
      }
    }
    return canvas.toDataURL("image/png");
  }

  // Spine-ribbon silhouette (one path, filled once — matches the live look).
  const path = new Path2D();
  for (const chain of chainsOf(ph)) {
    const segs = chain.map((i) => ph.segments[i]);
    const P: Vec2[] = [{ x: tx(ph.nodes[segs[0].baseNode].pos.x), y: ty(ph.nodes[segs[0].baseNode].pos.y) }];
    const half: number[] = [Math.max(0.8, segs[0].width * 0.42 * scale)];
    segs.forEach((s, k) => {
      P.push({ x: tx(ph.nodes[s.tipNode].pos.x), y: ty(ph.nodes[s.tipNode].pos.y) });
      const taper = 1 - 0.5 * ((k + 1) / segs.length);
      half.push(Math.max(0.6, s.width * 0.42 * scale * taper));
    });
    addRibbon(path, P, half);
  }
  ctx.fillStyle = `hsla(${a.hue}, ${a.saturation * 100}%, ${a.lightness * 100}%, ${alpha})`;
  ctx.fill(path);
  ctx.strokeStyle = `hsla(${a.hue}, ${a.saturation * 100}%, ${a.lightness * 42}%, ${alpha})`;
  ctx.lineWidth = 0.8;
  ctx.stroke(path);

  for (const seg of ph.segments) {
    for (const part of seg.parts) {
      if (part.def.type === "eye") {
        ctx.fillStyle = "#fff";
        dot(ctx, tx(part.worldPos.x), ty(part.worldPos.y), 1.6);
      } else if (part.def.type === "leaf") {
        ctx.fillStyle = "rgba(110,200,120,0.85)";
        dot(ctx, tx(part.worldPos.x), ty(part.worldPos.y), 2);
      }
    }
  }
  return canvas.toDataURL("image/png");
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
