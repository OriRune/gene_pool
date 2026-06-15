/** Minimal 2D vector. Stored as a plain {x, y} object for cheap allocation and serialization. */
export interface Vec2 {
  x: number;
  y: number;
}

export const v = (x = 0, y = 0): Vec2 => ({ x, y });
export const clone = (a: Vec2): Vec2 => ({ x: a.x, y: a.y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const lenSq = (a: Vec2): number => a.x * a.x + a.y * a.y;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);

export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const distSq = (a: Vec2, b: Vec2): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
};

export const normalize = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};

export const fromAngle = (angle: number, mag = 1): Vec2 => ({
  x: Math.cos(angle) * mag,
  y: Math.sin(angle) * mag,
});

export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x);

/** Shortest signed angular difference from `a` to `b`, in (-pi, pi]. */
export const angleDelta = (a: number, b: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** In-place mutators (avoid GC churn inside the hot physics loop). */
export const addMut = (a: Vec2, b: Vec2): Vec2 => {
  a.x += b.x;
  a.y += b.y;
  return a;
};
export const scaleMut = (a: Vec2, s: number): Vec2 => {
  a.x *= s;
  a.y *= s;
  return a;
};
