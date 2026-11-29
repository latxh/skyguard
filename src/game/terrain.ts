/**
 * The planet's landscape: a voxel heightfield that wraps round the ring. The play lane (z near 0,
 * where humans walk and the ship flies) is flat ground; behind it hills climb into mountains.
 */
import { WORLD_W, hash, periodicNoise, clamp } from './world';

/** Terrain voxel size in world units. */
export const TV = 3;
export const NX = WORLD_W / TV;
/** z of the back edge of the terrain (far mountains) and the front edge (the diorama cliff). */
export const Z_BACK = -213;
export const Z_FRONT = 33;
export const NZ = (Z_FRONT - Z_BACK) / TV;
/** Rows nearer than this are the flat play lane. */
const LANE_BACK = -15;

/** How a planet's landscape is shaped. */
export interface TerrainStyle {
  /** Peak height of the back mountains (voxels) and how sharp the ridges are. */
  mountains: number;
  ridgePow: number;
  /** Foothill height right behind the lane. */
  hills: number;
  /** Rolling sand dunes instead of lumpy foothills. */
  dunes?: boolean;
  /** Flat-topped mesas: heights snap to steps this tall (0 = off). */
  terrace?: number;
  /** Chance per column of a tall thin spire. */
  spires?: number;
  /** Low basins in the foothills that sit at ground level (lava pools). */
  basins?: number;
}

export const DEFAULT_STYLE: TerrainStyle = { mountains: 40, ridgePow: 1.35, hills: 4 };

export interface Decor {
  /** a / b: the planet's two kinds of scenery behind the lane; c: things on the foreground strip. */
  kind: 'a' | 'b' | 'c';
  /** Column + row indices. */
  i: number;
  k: number;
  seed: number;
}

export class Terrain {
  /** Height in voxels per (i, k): top surface at y = h · TV. */
  readonly h: Int16Array;
  /** Highest top per column (scanner skyline), in world units. */
  readonly skyline: Float32Array;
  readonly decor: Decor[] = [];

  /** Rows computed so far (see `step`); the terrain is usable once `done`. */
  private rows = 0;
  done = false;

  /**
   * `lazy`: compute nothing yet, and let the caller spread the work over frames with `step`
   * (the renderer builds the next planet in the background this way).
   */
  constructor(
    readonly seed = 7,
    readonly style: TerrainStyle = DEFAULT_STYLE,
    lazy = false,
  ) {
    this.h = new Int16Array(NX * NZ);
    this.skyline = new Float32Array(NX);
    if (!lazy) while (!this.done) this.step(NZ);
  }

  /** Compute up to `rows` more rows of heights (then the skyline and scenery); true when done. */
  step(rows = 8): boolean {
    if (this.done) return true;
    const end = Math.min(NZ, this.rows + rows);
    for (let k = this.rows; k < end; k++) {
      const z = Z_BACK + (k + 0.5) * TV;
      for (let i = 0; i < NX; i++) this.h[k * NX + i] = this.compute(i, k, z);
    }
    this.rows = end;
    if (end < NZ) return false;
    for (let i = 0; i < NX; i++) {
      let m = 0;
      for (let k = 0; k < NZ; k++) m = Math.max(m, this.h[k * NX + i]);
      this.skyline[i] = m * TV;
    }
    this.placeDecor();
    this.done = true;
    return true;
  }

  /** Height in voxels; column i wraps round the ring, rows outside the field are 0. */
  at(i: number, k: number): number {
    if (k < 0 || k >= NZ) return k < 0 ? 0 : -999;
    i = ((i % NX) + NX) % NX;
    return this.h[k * NX + i];
  }

  /** Row index for a world z. */
  static row(z: number): number {
    return Math.floor((z - Z_BACK) / TV);
  }

  private compute(i: number, k: number, z: number): number {
    const s = this.seed;
    if (z > LANE_BACK) {
      // Flat lane, a few pebbles in the foreground strip.
      return z > 14 && hash(i, k, s, 3) < 0.035 ? 1 : 0;
    }
    const st = this.style;
    const d = clamp((LANE_BACK - z) / 170, 0, 1);
    const big = periodicNoise(i / 50, k / 9, NX / 50, s);
    const mid = periodicNoise(i / 20, k / 5, NX / 20, s + 1);
    const fine = periodicNoise(i / 8, k / 3, NX / 8, s + 2);
    const ridge = big * 0.6 + mid * 0.3 + fine * 0.1;
    // Foothills right behind the lane, mountains further back.
    let hills = 1.5 + st.hills * mid * Math.min(1, d * 8);
    if (st.dunes) {
      // Long wind-blown ridges.
      const w = Math.sin((i / NX) * Math.PI * 2 * 24 + k * 0.35 + mid * 5);
      hills = 1 + st.hills * (0.5 + 0.5 * w) * (0.6 + 0.6 * mid) * Math.min(1, d * 8);
    }
    const mountains = Math.pow(d, 0.85) * st.mountains * Math.pow(ridge, st.ridgePow);
    let h = hills * Math.min(1, d * 6) + mountains + (st.dunes ? 0 : fine * 1.5 * d);
    if (st.terrace) {
      const step = st.terrace;
      if (h > step) h = Math.floor(h / step) * step + (h % step > step * 0.85 ? step : 0);
    }
    if (st.basins && d < 0.45 && d > 0.04 && big < st.basins) return 0;
    if (st.spires && d > 0.08 && hash(i, k, s, 21) < st.spires) h += 8 + hash(i, k, s, 22) * 18 * (0.4 + d);
    return Math.max(0, Math.floor(h));
  }

  /** Lava (or other glowing) basin: a ground-level cell behind the lane. */
  isBasin(i: number, k: number): boolean {
    const z = Z_BACK + (k + 0.5) * TV;
    return !!this.style.basins && z < LANE_BACK && this.at(i, k) === 0;
  }

  private placeDecor(): void {
    const s = this.seed;
    for (let i = 0; i < NX; i++) {
      for (let k = 0; k < NZ; k++) {
        const z = Z_BACK + (k + 0.5) * TV;
        const r = hash(i, k, s, 11);
        if (z < LANE_BACK && z > -45) {
          if (this.isBasin(i, k)) continue;
          if (r < 0.025) this.decor.push({ kind: 'a', i, k, seed: hash(i, k, 5) * 1000 });
          else if (r < 0.03) this.decor.push({ kind: 'b', i, k, seed: hash(i, k, 6) * 1000 });
        } else if (z > 14 && z < 30 && r < 0.006) {
          this.decor.push({ kind: 'c', i, k, seed: hash(i, k, 7) * 1000 });
        }
      }
    }
  }

  /** Skyline height at world x (for the scanner). */
  skylineAt(x: number): number {
    const i = Math.floor((((x % WORLD_W) + WORLD_W) % WORLD_W) / TV);
    return this.skyline[i];
  }
}
