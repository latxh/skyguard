/**
 * The planet is a ring: the playfield wraps around in x, like Defender's. Everything that lives in
 * the world stores x in [0, WORLD_W); distances always go the short way round.
 */

/** Circumference of the planet in world units (about eight screens). */
export const WORLD_W = 2400;
/** Ground level: humans walk here. */
export const GROUND_Y = 0;
/** The top of the sky: a lander that lifts a human this high turns into a mutant. */
export const CEILING_Y = 128;
/** The ship can't fly lower than this (its belly would scrape the ground). */
export const SHIP_MIN_Y = 7;
/** A carried human is set down once the ship flies this low. */
export const DROP_OFF_Y = 16;
/** A falling human survives a drop from this high (measured from where they started falling). */
export const SAFE_FALL = 40;

/** x wrapped into [0, WORLD_W). */
export function wrapX(x: number): number {
  const r = x % WORLD_W;
  return r < 0 ? r + WORLD_W : r;
}

/** Signed shortest distance from a to b around the ring, in (-WORLD_W/2, WORLD_W/2]. */
export function deltaX(a: number, b: number): number {
  let d = (b - a) % WORLD_W;
  if (d > WORLD_W / 2) d -= WORLD_W;
  else if (d <= -WORLD_W / 2) d += WORLD_W;
  return d;
}

/** Seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash → [0, 1). */
export function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * Value noise that tiles every `period` lattice cells in x (so terrain wraps seamlessly round the
 * planet). Returns [0, 1).
 */
export function periodicNoise(x: number, y: number, period: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = (i: number) => ((i % period) + period) % period;
  const a = hash(p(xi), yi, seed);
  const b = hash(p(xi + 1), yi, seed);
  const c = hash(p(xi), yi + 1, seed);
  const d = hash(p(xi + 1), yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Frame-rate independent approach factor: move `rate` of the way per second (exponential). */
export function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}
