/** Builds the terrain into chunk meshes (16 columns wide), decor voxels merged in. */
import { NX, NZ, TV, Terrain, Z_BACK, Z_FRONT } from '../game/terrain';
import { hash } from '../game/world';
import { crystalModel, PALETTE, treeModel } from './models';
import { appendVoxels, hex, MeshBuilder, type MeshData } from './voxel';

export const CHUNK_COLS = 16;
export const CHUNK_W = CHUNK_COLS * TV;
export const CHUNKS = NX / CHUNK_COLS;
/** How far the front cliff drops below the ground. */
const FRONT_DEPTH = 5;

const C = {
  grassA: hex('#3f9a54').rgb,
  grassB: hex('#378a4b').rgb,
  path: hex('#a58257').rgb,
  pathB: hex('#977650').rgb,
  dirtA: hex('#6e4c37').rgb,
  dirtB: hex('#5e3f2f').rgb,
  bedrock: hex('#3b2a33').rgb,
  rockA: hex('#6d5c92').rgb,
  rockB: hex('#5f5084').rgb,
  rockTop: hex('#8a7bb5').rgb,
  high: hex('#a99ad0').rgb,
  snow: hex('#ece6ff').rgb,
  pebble: hex('#8f87a8').rgb,
};

function mul(c: number[], k: number): number[] {
  return [c[0] * k, c[1] * k, c[2] * k];
}

function topColor(i: number, k: number, h: number): number[] {
  const z = Z_BACK + (k + 0.5) * TV;
  const j = 0.94 + 0.12 * hash(i, k, 99);
  if (h <= 0) {
    if (Math.abs(z) < 4.5) return mul(hash(i, k, 4) < 0.5 ? C.path : C.pathB, j);
    return mul((i + k) % 2 ? C.grassA : C.grassB, j);
  }
  if (z > 0) return mul(C.pebble, j);
  if (h < 5) return mul((i + k) % 2 ? C.grassA : C.grassB, j * 0.95);
  if (h < 16) return mul(C.rockTop, j);
  if (h < 27) return mul(C.high, j);
  return mul(C.snow, j);
}

function sideColor(level: number, top: number, i: number, k: number): number[] {
  const j = 0.92 + 0.1 * hash(i, k, level, 5);
  if (level < 0) return mul(level < -3 ? C.bedrock : level % 2 ? C.dirtA : C.dirtB, j);
  if (top <= 4) return mul(level === top - 1 ? C.grassB : C.dirtA, j);
  if (level >= 27) return mul(C.snow, j * 0.92);
  return mul(Math.floor(level / 2) % 2 ? C.rockA : C.rockB, j);
}

/** Mesh for chunk `c`; positions are local to the chunk's left edge. */
export function buildChunk(t: Terrain, c: number): MeshData {
  const mb = new MeshBuilder();
  const i0 = c * CHUNK_COLS;
  for (let k = 0; k < NZ; k++) {
    const z0 = Z_BACK + k * TV;
    const z1 = z0 + TV;
    for (let ci = 0; ci < CHUNK_COLS; ci++) {
      const i = i0 + ci;
      const h = t.at(i, k);
      const x0 = ci * TV;
      const x1 = x0 + TV;
      const y = h * TV;
      // Top face with heightfield AO.
      const ao = (dx: number, dz: number) => {
        const sx = dx ? 1 : -1;
        const sz = dz ? 1 : -1;
        const a = t.at(i + sx, k) > h ? 1 : 0;
        const b = t.at(i, k + sz) > h ? 1 : 0;
        const d = t.at(i + sx, k + sz) > h ? 1 : 0;
        return a && b ? 0.6 : 1 - (a + b + d) * 0.13;
      };
      mb.quad(
        [
          [x0, y, z0],
          [x0, y, z1],
          [x1, y, z1],
          [x1, y, z0],
        ],
        [0, 1, 0],
        topColor(i, k, h),
        0,
        [ao(0, 0), ao(0, 1), ao(1, 1), ao(1, 0)],
      );
      // Sides toward +x, −x and +z (−z faces are never seen from the camera).
      const sides: [number, number, number][] = [
        [t.at(i + 1, k), 1, 0],
        [t.at(i - 1, k), -1, 0],
        [k === NZ - 1 ? -FRONT_DEPTH : t.at(i, k + 1), 0, 1],
      ];
      for (const [hn, nx, nz] of sides) {
        for (let lv = Math.max(hn, -FRONT_DEPTH); lv < h; lv++) {
          const ya = lv * TV;
          const yb = ya + TV;
          const s0 = Math.min(1, 0.68 + 0.11 * (lv - hn));
          const s1 = Math.min(1, 0.68 + 0.11 * (lv + 1 - hn));
          const col = sideColor(lv, h, i, k);
          if (nx > 0) {
            mb.quad(
              [
                [x1, ya, z0],
                [x1, yb, z0],
                [x1, yb, z1],
                [x1, ya, z1],
              ],
              [1, 0, 0],
              col,
              0,
              [s0, s1, s1, s0],
            );
          } else if (nx < 0) {
            mb.quad(
              [
                [x0, ya, z0],
                [x0, ya, z1],
                [x0, yb, z1],
                [x0, yb, z0],
              ],
              [-1, 0, 0],
              col,
              0,
              [s0, s0, s1, s1],
            );
          } else if (nz > 0) {
            mb.quad(
              [
                [x0, ya, z1],
                [x1, ya, z1],
                [x1, yb, z1],
                [x0, yb, z1],
              ],
              [0, 0, 1],
              col,
              0,
              [s0, s0, s1, s1],
            );
          }
        }
      }
    }
  }
  // Decor voxels sitting on their column.
  for (const d of t.decor) {
    if (d.i < i0 || d.i >= i0 + CHUNK_COLS) continue;
    const g = d.kind === 'tree' ? treeModel(Math.floor(d.seed)) : crystalModel(Math.floor(d.seed));
    const size = d.kind === 'tree' ? 1.5 : 1.1;
    const x = (d.i - i0) * TV + TV / 2 - (g.sx * size) / 2;
    const z = Z_BACK + d.k * TV + TV / 2 - (g.sz * size) / 2;
    appendVoxels(mb, g, PALETTE, size, [x, t.at(d.i, d.k) * TV, z], 0.06, Math.floor(d.seed) | 1);
  }
  return mb.build();
}

/** How far the sea reaches out from the front cliff (only the chase camera looks out over it). */
const SEA_REACH = 480;
const SEA_Y = -2.4 * TV;

/** One chunk-wide strip of sea in front of the cliff, in the same local coords as a chunk. */
export function buildSea(): MeshData {
  const mb = new MeshBuilder();
  const deep = hex('#2b4f8f').rgb;
  const mid = hex('#335c9e').rgb;
  const foam = hex('#7fa6dd').rgb;
  const rows = SEA_REACH / TV;
  for (let k = 0; k < rows; k++) {
    const z0 = Z_FRONT + k * TV;
    const z1 = z0 + TV;
    for (let ci = 0; ci < CHUNK_COLS; ci++) {
      const x0 = ci * TV;
      const x1 = x0 + TV;
      const r = hash(ci, k, 41);
      // Pale surf along the foot of the cliff, then a gentle two-tone chop.
      const rgb = k === 0 || (k === 1 && r < 0.5) ? foam : r < 0.5 ? deep : mid;
      mb.quad(
        [
          [x0, SEA_Y, z0],
          [x0, SEA_Y, z1],
          [x1, SEA_Y, z1],
          [x1, SEA_Y, z0],
        ],
        [0, 1, 0],
        rgb,
        0,
      );
    }
  }
  return mb.build();
}
