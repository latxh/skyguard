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

export interface Decor {
  kind: 'tree' | 'crystal' | 'rock';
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

  constructor(readonly seed = 7) {
    this.h = new Int16Array(NX * NZ);
    this.skyline = new Float32Array(NX);
    for (let k = 0; k < NZ; k++) {
      const z = Z_BACK + (k + 0.5) * TV;
      for (let i = 0; i < NX; i++) this.h[k * NX + i] = this.compute(i, k, z);
    }
    for (let i = 0; i < NX; i++) {
      let m = 0;
      for (let k = 0; k < NZ; k++) m = Math.max(m, this.h[k * NX + i]);
      this.skyline[i] = m * TV;
    }
    this.placeDecor();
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
    const d = clamp((LANE_BACK - z) / 170, 0, 1);
    const big = periodicNoise(i / 50, k / 9, NX / 50, s);
    const mid = periodicNoise(i / 20, k / 5, NX / 20, s + 1);
    const fine = periodicNoise(i / 8, k / 3, NX / 8, s + 2);
    const ridge = big * 0.6 + mid * 0.3 + fine * 0.1;
    // Foothills right behind the lane, mountains further back.
    const hills = 1.5 + 4 * mid * Math.min(1, d * 8);
    const mountains = Math.pow(d, 0.85) * 40 * Math.pow(ridge, 1.35);
    return Math.max(0, Math.floor(hills * Math.min(1, d * 6) + mountains + fine * 1.5 * d));
  }

  private placeDecor(): void {
    const s = this.seed;
    for (let i = 0; i < NX; i++) {
      for (let k = 0; k < NZ; k++) {
        const z = Z_BACK + (k + 0.5) * TV;
        const r = hash(i, k, s, 11);
        if (z < LANE_BACK && z > -45) {
          if (r < 0.025) this.decor.push({ kind: 'tree', i, k, seed: hash(i, k, 5) * 1000 });
          else if (r < 0.03) this.decor.push({ kind: 'crystal', i, k, seed: hash(i, k, 6) * 1000 });
        } else if (z > 14 && z < 30 && r < 0.006) {
          this.decor.push({ kind: 'crystal', i, k, seed: hash(i, k, 7) * 1000 });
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
