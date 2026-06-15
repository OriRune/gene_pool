import type { World } from "../sim/world";
import type { Creature } from "../sim/creature";
import { Camera } from "./camera";
import { drawCreatureBody } from "./creatureRender";
import {
  drawCreatureOverlays,
  drawInspectDetail,
  drawEnvMap,
  defaultOverlays,
  type OverlayFlags,
} from "./overlays";

/**
 * Canvas 2D renderer. Draws the pool background (tinted by day/night + depth
 * light), then each creature's segments and parts. Readability over realism:
 * bodies are smooth capsules, parts are simple glyphs, the selection is haloed.
 */
export class Renderer {
  ctx: CanvasRenderingContext2D;
  camera: Camera;

  constructor(public canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.camera = new Camera(canvas.width, canvas.height);
  }

  draw(world: World, selected: Creature | null, overlays: OverlayFlags = defaultOverlays()): void {
    const { ctx, camera } = this;
    this.drawBackground(world);
    if (overlays.map !== "off") drawEnvMap(ctx, camera, world.env, overlays.map);

    const anyOverlay = overlays.vision || overlays.energy || overlays.forces;
    for (const c of world.creatures) {
      // Cull off-screen creatures cheaply.
      const s = camera.worldToScreen(c.position());
      const r = c.phenotype.boundRadius * camera.zoom;
      if (s.x < -r || s.y < -r || s.x > camera.viewW + r || s.y > camera.viewH + r) continue;
      this.drawCreature(c, world.env);
      if (anyOverlay) drawCreatureOverlays(ctx, camera, c, overlays);
    }

    if (selected && selected.alive) {
      this.drawSelectionHalo(selected);
      drawInspectDetail(ctx, camera, selected, overlays.labels);
    }

    this.drawVignette();
  }

  /** Soft edge darkening for a calmer, more focused image. */
  private drawVignette(): void {
    const { ctx, camera } = this;
    const w = camera.viewW;
    const h = camera.viewH;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  private drawBackground(world: World): void {
    const { ctx, camera } = this;
    const day = world.env.daylight;
    // Vertical gradient: lighter near the surface, darkening with depth & night.
    const top = camera.worldToScreen({ x: 0, y: 0 }).y;
    const bottom = camera.worldToScreen({ x: 0, y: world.env.cfg.worldHeight }).y;
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    const surface = mix(8, 18, 40, 20, 60, 90, day);
    const deep = mix(2, 6, 14, 6, 18, 30, day);
    grad.addColorStop(0, surface);
    grad.addColorStop(1, deep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, camera.viewW, camera.viewH);

    // Pool border.
    const tl = camera.worldToScreen({ x: 0, y: 0 });
    ctx.strokeStyle = "rgba(120,180,220,0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(tl.x, tl.y, world.env.cfg.worldWidth * camera.zoom, world.env.cfg.worldHeight * camera.zoom);
  }

  private drawCreature(c: Creature, env: World["env"]): void {
    const { ctx, camera } = this;
    drawCreatureBody(ctx, camera, c, env);

    // Energy tint dot at centroid when low (helps spot dying creatures).
    if (c.alive && c.energyFraction() < 0.25) {
      const ctr = camera.worldToScreen(c.position());
      ctx.fillStyle = "rgba(255,90,90,0.5)";
      ctx.beginPath();
      ctx.arc(ctr.x, ctr.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSelectionHalo(c: Creature): void {
    const { ctx, camera } = this;
    const s = camera.worldToScreen(c.position());
    ctx.strokeStyle = "rgba(255,220,120,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, (c.phenotype.boundRadius + 6) * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function mix(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number, t: number): string {
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${b})`;
}
