import type { Vec2 } from "./vec2";

/**
 * Uniform-grid spatial hash for broad-phase neighbor queries. Shared by senses,
 * collisions, feeding, and chemosensors — built once, reused everywhere.
 *
 * Generic over the stored item; the caller supplies positions on insert.
 */
export class SpatialHash<T> {
  private cells = new Map<number, T[]>();
  readonly cellSize: number;

  constructor(cellSize: number) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cy: number): number {
    // Pack two signed 16-bit-ish cell coords into one number key.
    return (cx + 32768) * 65536 + (cy + 32768);
  }

  clear(): void {
    this.cells.clear();
  }

  insert(item: T, pos: Vec2): void {
    const cx = Math.floor(pos.x / this.cellSize);
    const cy = Math.floor(pos.y / this.cellSize);
    const k = this.key(cx, cy);
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    bucket.push(item);
  }

  /** Invoke `fn` for every item within `radius` of `pos` (broad-phase; may include slightly outside). */
  queryRadius(pos: Vec2, radius: number, fn: (item: T) => void): void {
    const minCx = Math.floor((pos.x - radius) / this.cellSize);
    const maxCx = Math.floor((pos.x + radius) / this.cellSize);
    const minCy = Math.floor((pos.y - radius) / this.cellSize);
    const maxCy = Math.floor((pos.y + radius) / this.cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (bucket) for (let i = 0; i < bucket.length; i++) fn(bucket[i]);
      }
    }
  }

  /** Collect items within radius into an array (convenience over queryRadius). */
  collectRadius(pos: Vec2, radius: number): T[] {
    const out: T[] = [];
    this.queryRadius(pos, radius, (it) => out.push(it));
    return out;
  }
}
