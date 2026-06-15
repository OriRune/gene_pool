import type { Vec2 } from "../core/vec2";

/** Pan/zoom camera mapping world space to canvas pixels. */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;

  constructor(public viewW: number, public viewH: number) {}

  worldToScreen(p: Vec2): Vec2 {
    return { x: (p.x - this.x) * this.zoom + this.viewW / 2, y: (p.y - this.y) * this.zoom + this.viewH / 2 };
  }

  screenToWorld(p: Vec2): Vec2 {
    return { x: (p.x - this.viewW / 2) / this.zoom + this.x, y: (p.y - this.viewH / 2) / this.zoom + this.y };
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
  }

  /** Zoom keeping the world point under the cursor fixed. */
  zoomAt(screen: Vec2, factor: number): void {
    const before = this.screenToWorld(screen);
    this.zoom = Math.max(0.15, Math.min(6, this.zoom * factor));
    const after = this.screenToWorld(screen);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  centerOn(p: Vec2): void {
    this.x = p.x;
    this.y = p.y;
  }

  /**
   * Smoothly ease the camera toward a target (frame-rate independent), so
   * following a jittery, fast-moving creature glides instead of snapping.
   */
  follow(p: Vec2, dt: number, k = 4): void {
    const t = 1 - Math.exp(-k * dt);
    this.x += (p.x - this.x) * t;
    this.y += (p.y - this.y) * t;
  }

  resize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
  }
}
