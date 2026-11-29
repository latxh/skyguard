/**
 * Voxel models: a small 3D grid of palette indices, built into a flat-shaded triangle mesh with
 * per-vertex ambient occlusion. Only faces that touch empty space are emitted.
 *
 * Vertex layout (10 floats): position xyz, normal xyz, colour rgb (AO baked in), emissive.
 */

export const FLOATS_PER_VERTEX = 10;

export interface PaletteEntry {
  rgb: [number, number, number];
  /** Emissive voxels ignore lighting and feed the post-process glow. */
  emissive?: boolean;
}

export function hex(h: string, emissive = false): PaletteEntry {
  const n = parseInt(h.slice(1), 16);
  return { rgb: [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], emissive };
}

export class VoxelGrid {
  readonly data: Uint8Array;
  constructor(
    readonly sx: number,
    readonly sy: number,
    readonly sz: number,
  ) {
    this.data = new Uint8Array(sx * sy * sz);
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x: number, y: number, z: number): number {
    return this.inside(x, y, z) ? this.data[(y * this.sz + z) * this.sx + x] : 0;
  }

  set(x: number, y: number, z: number, c: number): this {
    if (this.inside(x, y, z)) this.data[(y * this.sz + z) * this.sx + x] = c;
    return this;
  }

  /** Fill an inclusive box. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number): this {
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c);
    return this;
  }

  /** Fill an ellipsoid (centre and radii in voxels; voxel centres tested). */
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: number): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const dz = (z - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1) this.set(x, y, z, c);
        }
    return this;
  }

  /** Repaint every filled voxel matching `test`. */
  paint(test: (x: number, y: number, z: number, c: number) => boolean, c: number): this {
    for (let y = 0; y < this.sy; y++)
      for (let z = 0; z < this.sz; z++)
        for (let x = 0; x < this.sx; x++) {
          const v = this.get(x, y, z);
          if (v && test(x, y, z, v)) this.set(x, y, z, c);
        }
    return this;
  }

  /** Copy the half z < sz/2 onto the other half (models are left/right symmetric). */
  mirrorZ(): this {
    for (let y = 0; y < this.sy; y++)
      for (let z = 0; z < this.sz / 2; z++)
        for (let x = 0; x < this.sx; x++) {
          const v = this.get(x, y, z);
          if (v) this.set(x, y, this.sz - 1 - z, v);
        }
    return this;
  }
}

/** The six face directions: normal + the two tangent axes spanning the face. */
const FACES: { n: [number, number, number]; u: [number, number, number]; v: [number, number, number] }[] = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];

const AO_LEVELS = [0.55, 0.72, 0.87, 1];

export interface MeshData {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** Growable vertex/index arrays, shared by models and terrain chunks (typed, so no big JS arrays). */
export class MeshBuilder {
  private v = new Float32Array(FLOATS_PER_VERTEX * 1024);
  private i = new Uint32Array(1536);
  private nv = 0;
  private ni = 0;

  get vertexCount(): number {
    return this.nv / FLOATS_PER_VERTEX;
  }

  /** Room for `v` more vertex floats and `i` more indices. */
  private reserve(v: number, i: number): void {
    if (this.nv + v > this.v.length) {
      const g = new Float32Array(Math.max(this.v.length * 2, this.nv + v));
      g.set(this.v.subarray(0, this.nv));
      this.v = g;
    }
    if (this.ni + i > this.i.length) {
      const g = new Uint32Array(Math.max(this.i.length * 2, this.ni + i));
      g.set(this.i.subarray(0, this.ni));
      this.i = g;
    }
  }

  /**
   * One quad. `corners` are 4 positions in order (counter-clockwise seen from the normal side);
   * `shade` per corner multiplies the colour (AO).
   */
  quad(
    corners: number[][],
    n: number[],
    rgb: number[],
    emissive: number,
    shade: number[] = [1, 1, 1, 1],
  ): void {
    this.reserve(4 * FLOATS_PER_VERTEX, 6);
    const base = this.vertexCount;
    const v = this.v;
    let o = this.nv;
    for (let k = 0; k < 4; k++) {
      const p = corners[k];
      const s = emissive ? 1 : shade[k];
      v[o++] = p[0];
      v[o++] = p[1];
      v[o++] = p[2];
      v[o++] = n[0];
      v[o++] = n[1];
      v[o++] = n[2];
      v[o++] = rgb[0] * s;
      v[o++] = rgb[1] * s;
      v[o++] = rgb[2] * s;
      v[o++] = emissive;
    }
    this.nv = o;
    // Flip the diagonal so AO interpolates without the classic anisotropy artefact.
    const ix = this.i;
    const j = this.ni;
    if (shade[0] + shade[2] < shade[1] + shade[3]) {
      ix[j] = base + 1;
      ix[j + 1] = base + 2;
      ix[j + 2] = base + 3;
      ix[j + 3] = base + 1;
      ix[j + 4] = base + 3;
      ix[j + 5] = base;
    } else {
      ix[j] = base;
      ix[j + 1] = base + 1;
      ix[j + 2] = base + 2;
      ix[j + 3] = base;
      ix[j + 4] = base + 2;
      ix[j + 5] = base + 3;
    }
    this.ni = j + 6;
  }

  build(): MeshData {
    return { vertices: this.v.slice(0, this.nv), indices: this.i.slice(0, this.ni) };
  }
}

/**
 * Append a voxel grid to a mesh builder. Voxel (x,y,z) occupies [x,x+1]·size + offset.
 * `colorOf` may vary a palette entry per voxel (texture jitter).
 */
export function appendVoxels(
  mb: MeshBuilder,
  g: VoxelGrid,
  palette: PaletteEntry[],
  size: number,
  offset: [number, number, number],
  jitter = 0.05,
  seed = 1,
): void {
  for (let y = 0; y < g.sy; y++)
    for (let z = 0; z < g.sz; z++)
      for (let x = 0; x < g.sx; x++) {
        const c = g.get(x, y, z);
        if (!c) continue;
        const pe = palette[c];
        // Tiny per-voxel brightness jitter reads as texture at low resolution.
        const j =
          1 +
          jitter *
            (((Math.imul((x * 73856093) ^ (y * 19349663) ^ (z * 83492791), seed) >>> 0) % 1000) / 500 - 1);
        const rgb = pe.emissive ? pe.rgb : [pe.rgb[0] * j, pe.rgb[1] * j, pe.rgb[2] * j];
        for (const f of FACES) {
          const nx = x + f.n[0];
          const ny = y + f.n[1];
          const nz = z + f.n[2];
          if (g.get(nx, ny, nz)) continue;
          const corners: number[][] = [];
          const shade: number[] = [];
          for (const [a, b] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ]) {
            // Corner position: voxel min + (n>0) + a·u + b·v.
            const cx = x + (f.n[0] > 0 ? 1 : 0) + a * f.u[0] + b * f.v[0];
            const cy = y + (f.n[1] > 0 ? 1 : 0) + a * f.u[1] + b * f.v[1];
            const cz = z + (f.n[2] > 0 ? 1 : 0) + a * f.u[2] + b * f.v[2];
            corners.push([cx * size + offset[0], cy * size + offset[1], cz * size + offset[2]]);
            // AO: the two edge neighbours and the corner neighbour in the layer in front of the face.
            const du = a ? 1 : -1;
            const dv = b ? 1 : -1;
            const s1 = g.get(nx + du * f.u[0], ny + du * f.u[1], nz + du * f.u[2]) ? 1 : 0;
            const s2 = g.get(nx + dv * f.v[0], ny + dv * f.v[1], nz + dv * f.v[2]) ? 1 : 0;
            const cr = g.get(
              nx + du * f.u[0] + dv * f.v[0],
              ny + du * f.u[1] + dv * f.v[1],
              nz + du * f.u[2] + dv * f.v[2],
            )
              ? 1
              : 0;
            shade.push(AO_LEVELS[s1 && s2 ? 0 : 3 - (s1 + s2 + cr)]);
          }
          mb.quad(corners, f.n, rgb, pe.emissive ? 1 : 0, shade);
        }
      }
}

/** Build a centred model mesh: x/z centred, y from the bottom (pivot) unless `centreY`. */
export function voxelMesh(
  g: VoxelGrid,
  palette: PaletteEntry[],
  size: number,
  centreY = true,
  jitter = 0.05,
): MeshData {
  const mb = new MeshBuilder();
  appendVoxels(
    mb,
    g,
    palette,
    size,
    [(-g.sx * size) / 2, centreY ? (-g.sy * size) / 2 : 0, (-g.sz * size) / 2],
    jitter,
  );
  return mb.build();
}
