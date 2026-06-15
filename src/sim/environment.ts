import type { Vec2 } from "../core/vec2";

export interface EnvironmentConfig {
  worldWidth: number;
  worldHeight: number;
  /** Length of a full day in sim-seconds. */
  dayLength: number;
  /** Length of a season in days. */
  seasonLength: number;
  baseTemperature: number; // 0..1
  currentStrength: number;
  mutationRate: number;
  carryingCapacity: number;
}

export type Season = "spring" | "summer" | "autumn" | "winter";
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

/**
 * The physical environment of the pool: day/night cycle, seasons, a vertical
 * light gradient (brighter near the surface), temperature, and gentle currents.
 * Provides cheap field samplers used by photosynthesis, senses, and physics.
 */
export class Environment {
  cfg: EnvironmentConfig;
  time = 0; // sim-seconds elapsed
  /** 0..1, 1 = noon, 0 = midnight. */
  daylight = 1;
  season: Season = "spring";
  seasonFactor = 1; // light/temp multiplier for the season

  constructor(cfg: EnvironmentConfig) {
    this.cfg = cfg;
  }

  update(dt: number): void {
    this.time += dt;
    const dayPhase = (this.time % this.cfg.dayLength) / this.cfg.dayLength; // 0..1
    // Smooth daylight: peak at midday, zero at night, with a short night floor.
    this.daylight = Math.max(0, Math.sin(dayPhase * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5);

    const dayNumber = Math.floor(this.time / this.cfg.dayLength);
    const seasonIndex = Math.floor(dayNumber / this.cfg.seasonLength) % 4;
    this.season = SEASONS[seasonIndex];
    this.seasonFactor = { spring: 0.9, summer: 1.2, autumn: 0.8, winter: 0.5 }[this.season];
  }

  /** Light level at a position (0..1). Brighter near the top of the pool. */
  lightAt(pos: Vec2): number {
    const depth = pos.y / this.cfg.worldHeight; // 0 top .. 1 bottom
    const depthFactor = 1 - depth * 0.7;
    return Math.max(0, this.daylight * this.seasonFactor * depthFactor);
  }

  /** Temperature at a position (0..1). Warmer near the surface and in summer. */
  tempAt(pos: Vec2): number {
    const depth = pos.y / this.cfg.worldHeight;
    const base = this.cfg.baseTemperature * this.seasonFactor;
    return clamp01(base + (0.15 - depth * 0.3) + this.daylight * 0.1);
  }

  /** Slow drifting current vector at a position. */
  currentAt(pos: Vec2): Vec2 {
    const s = this.cfg.currentStrength;
    if (s <= 0) return { x: 0, y: 0 };
    const t = this.time * 0.1;
    return {
      x: Math.sin(pos.y * 0.01 + t) * s,
      y: Math.cos(pos.x * 0.01 + t * 0.7) * s * 0.5,
    };
  }

  isNight(): boolean {
    return this.daylight < 0.25;
  }
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
