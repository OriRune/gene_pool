import type { Camera } from "./camera";
import type { Creature } from "../sim/creature";
import type { Environment } from "../sim/environment";
import { angleOf } from "../core/vec2";

export type EnvMapMode = "off" | "light" | "temp";

/** Which debug/inspect overlays are currently drawn. Toggled from the UI. */
export interface OverlayFlags {
  vision: boolean;
  energy: boolean;
  forces: boolean;
  labels: boolean;
  map: EnvMapMode;
}

export const defaultOverlays = (): OverlayFlags => ({
  vision: false,
  energy: false,
  forces: false,
  labels: false,
  map: "off",
});

/**
 * Ecosystem-mode environment field overlay (the concept's "temperature/light
 * map"): samples the environment over a coarse grid across the visible pool and
 * tints each cell — warm reds for temperature, pale yellows for light.
 */
export function drawEnvMap(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  env: Environment,
  mode: EnvMapMode,
): void {
  if (mode === "off") return;
  const step = 36; // screen-space cell size
  for (let sx = 0; sx < cam.viewW; sx += step) {
    for (let sy = 0; sy < cam.viewH; sy += step) {
      const w = cam.screenToWorld({ x: sx + step / 2, y: sy + step / 2 });
      if (w.x < 0 || w.y < 0 || w.x > env.cfg.worldWidth || w.y > env.cfg.worldHeight) continue;
      if (mode === "light") {
        const l = env.lightAt(w);
        ctx.fillStyle = `rgba(255,235,150,${l * 0.18})`;
      } else {
        const t = env.tempAt(w);
        // Blue (cold) -> red (hot).
        ctx.fillStyle = `rgba(${(t * 255) | 0},${(80 - t * 60) | 0},${((1 - t) * 200) | 0},0.16)`;
      }
      ctx.fillRect(sx, sy, step, step);
    }
  }
}

/**
 * Inspect-mode overlays (the concept's "show vision cones / energy levels /
 * movement forces / body-part functions"). Drawn on top of the creatures. The
 * heavy per-creature ones are applied only to on-screen bodies; labels and
 * perception lines are reserved for the selected creature for readability.
 */
export function drawCreatureOverlays(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  c: Creature,
  flags: OverlayFlags,
): void {
  if (flags.vision) drawVisionCones(ctx, cam, c);
  if (flags.energy) drawEnergyBar(ctx, cam, c);
  if (flags.forces) drawForces(ctx, cam, c);
}

function drawVisionCones(ctx: CanvasRenderingContext2D, cam: Camera, c: Creature): void {
  for (const seg of c.phenotype.segments) {
    for (const part of seg.parts) {
      if (part.def.type !== "eye") continue;
      const range = (part.gene.params.range ?? 0) * cam.zoom;
      const fov = part.gene.params.fov ?? 1;
      const o = cam.worldToScreen(part.worldPos);
      // Eye looks along the body heading (senses use the creature heading).
      const a0 = c.heading - fov / 2;
      const a1 = c.heading + fov / 2;
      ctx.fillStyle = "rgba(120,200,255,0.06)";
      ctx.strokeStyle = "rgba(120,200,255,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.arc(o.x, o.y, range, a0, a1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawEnergyBar(ctx: CanvasRenderingContext2D, cam: Camera, c: Creature): void {
  const ctr = cam.worldToScreen(c.position());
  const w = 18;
  const top = ctr.y - (c.phenotype.boundRadius * cam.zoom + 8);
  const ef = c.energyFraction();
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(ctr.x - w / 2, top, w, 3);
  ctx.fillStyle = ef < 0.3 ? "#e06666" : ef < 0.6 ? "#e0c060" : "#6fd0a0";
  ctx.fillRect(ctr.x - w / 2, top, w * ef, 3);
}

function drawForces(ctx: CanvasRenderingContext2D, cam: Camera, c: Creature): void {
  ctx.strokeStyle = "rgba(255,200,120,0.6)";
  ctx.lineWidth = 1;
  for (const n of c.phenotype.nodes) {
    const vx = n.pos.x - n.prev.x;
    const vy = n.pos.y - n.prev.y;
    const s = cam.worldToScreen(n.pos);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + vx * 6 * cam.zoom, s.y + vy * 6 * cam.zoom);
    ctx.stroke();
  }
}

/** Part labels + perception lines for the selected creature (Inspect mode). */
export function drawInspectDetail(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  c: Creature,
  showLabels: boolean,
): void {
  // Perception lines: green to food, red to threat, pink to mate.
  const ctr = cam.worldToScreen(c.position());
  const ray = (dir: { x: number; y: number } | null, color: string) => {
    if (!dir) return;
    ctx.strokeStyle = color;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ctr.x, ctr.y);
    ctx.lineTo(ctr.x + dir.x * 40, ctr.y + dir.y * 40);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  ray(c.perception.foodDir, "rgba(120,230,140,0.8)");
  ray(c.perception.threatDir, "rgba(255,110,110,0.8)");
  ray(c.perception.mateDir, "rgba(255,150,220,0.8)");

  if (!showLabels) return;
  ctx.font = "10px system-ui";
  ctx.textBaseline = "middle";
  for (const seg of c.phenotype.segments) {
    for (const part of seg.parts) {
      const p = cam.worldToScreen(part.worldPos);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      const label = part.def.type;
      const w = ctx.measureText(label).width + 4;
      ctx.fillRect(p.x + 4, p.y - 6, w, 12);
      ctx.fillStyle = "rgba(230,238,245,0.95)";
      ctx.fillText(label, p.x + 6, p.y);
    }
  }
}

/** Heading arrow helper (used by inspect to show facing). */
export function headingArrow(c: Creature): number {
  return angleOf({ x: Math.cos(c.heading), y: Math.sin(c.heading) });
}
