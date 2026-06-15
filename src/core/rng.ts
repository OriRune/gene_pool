/**
 * Seedable PRNG (mulberry32). A single instance is threaded through the whole
 * simulation so a given seed reproduces an ecosystem exactly — required for
 * shareable pools / challenge seeds and for deterministic tests.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    // Avoid a zero state which would stick mulberry32 at 0.
    this.state = (seed | 0) || 0x9e3779b9;
  }

  /** Float in [0, 1). */
  next(): number {
    this.state |= 0;
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Integer in [min, max). */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Pick a random element. */
  pick<T>(arr: readonly T[]): T {
    return arr[Math.min(arr.length - 1, Math.floor(this.next() * arr.length))];
  }

  /** Approx. standard normal via sum of uniforms (cheap, good enough for jitter). */
  gaussian(mean = 0, std = 1): number {
    const s = this.next() + this.next() + this.next() + this.next() - 2;
    return mean + s * std;
  }

  /** Fork an independent stream (e.g. per-creature) deterministically. */
  fork(salt: number): Rng {
    return new Rng((this.state ^ Math.imul(salt | 1, 0x85ebca6b)) | 0);
  }
}
