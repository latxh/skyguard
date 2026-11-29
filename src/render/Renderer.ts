/**
 * The renderer: draws a frame description into a low-resolution target (≈270 px tall), runs a
 * pixel-art post pass (outlines, glow, dither) and blows it up to the canvas with NEAREST filtering.
 */
import { deltaX } from '../game/world';
import { BoxList, Program } from './gl';
import { lookAt, model, multiply, perspective, type Mat4 } from './mat4';
import {
  BOX_FS,
  BOX_VS,
  FULLSCREEN_VS,
  GLOW_FS,
  MESH_FS,
  MESH_VS,
  POST_FS,
  SEA_FS,
  SEA_VS,
  SHADOW_FS,
  SHADOW_VS,
  SKY_FS,
} from './shaders';
import { Z_FRONT } from '../game/terrain';
import { buildSea, CHUNK_COLS, CHUNK_W, CHUNKS } from './terrainMesh';
import { THEMES, type Theme } from './themes';
import { FLOATS_PER_VERTEX, type MeshData, VoxelGrid, voxelMesh, hex } from './voxel';

export interface ModelDraw {
  mesh: string;
  x: number;
  y: number;
  z?: number;
  ry?: number;
  rz?: number;
  rx?: number;
  s?: number;
  /** rgb multiplier + white flash amount. */
  tint?: [number, number, number, number];
}

/** Where the camera is this frame (world coords, x placed next to `Frame.camX`). */
export interface Cam {
  eye: [number, number, number];
  target: [number, number, number];
  fovY: number;
  /** Planet curvature is centred on this x, dropping y by `curve` per unit² of distance. */
  curveX: number;
  curve: number;
  /** 0 = side view, 1 = chase view (in between while the camera swings over). */
  chase: number;
  /** Sky scroll (parallax of the stars and planets). */
  skyScroll: number;
}

export interface Frame {
  /** Reference x: everything is placed the short way round from here. */
  camX: number;
  cam: Cam;
  time: number;
  models: ModelDraw[];
  boxes: BoxList;
  glows: BoxList;
  shadows: BoxList;
  flash: [number, number, number, number];
  danger: number;
  terrain: boolean;
}

/** Target height of the low-resolution image in pixels. */
const TARGET_H = 270;
export const FOV_Y = (38 * Math.PI) / 180;
/** Side camera: height above and distance in front of the play plane. */
export const EYE_UP = 36;
export const EYE_BACK = 205;
/** Planet curvature in the side view: drop in y per unit² of distance from the camera centre. */
export const CURVE = 0.00055;
const NEAR = 4;
const FAR = 1000;
/** Slack on culling boxes: the curvature bends edges between the corners we test. */
const CULL_PAD = 3;
const SUN = (() => {
  const v = [-0.45, 0.75, 0.5];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l);
})();

interface GpuMesh {
  vao: WebGLVertexArrayObject;
  count: number;
  /** Local bounds: min x, y, z, max x, y, z. */
  box: number[];
}

/** Axis-aligned bounds of a mesh's vertices. */
function bounds(m: MeshData): number[] {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const v = m.vertices;
  for (let o = 0; o < v.length; o += FLOATS_PER_VERTEX) {
    for (let k = 0; k < 3; k++) {
      if (v[o + k] < b[k]) b[k] = v[o + k];
      if (v[o + k] > b[k + 3]) b[k + 3] = v[o + k];
    }
  }
  return b;
}

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** Low-res size and the integer upscale factor. */
  lw = 1;
  lh = 1;
  scale = 1;
  private meshes = new Map<string, GpuMesh>();
  private chunks: (GpuMesh | undefined)[] = [];
  /** One strip of sea, drawn in front of every visible chunk; colours come from the theme. */
  private sea: GpuMesh;
  /** Uploaded terrain per planet, chunk by chunk (built ahead of time, kept after). */
  private terrainSets = new Map<number, (GpuMesh | undefined)[]>();
  theme: Theme = THEMES[0];
  private mesh: Program;
  private box: Program;
  private glow: Program;
  private shadow: Program;
  private sky: Program;
  private post: Program;
  private seaProg: Program;
  private boxVao: WebGLVertexArrayObject;
  private boxInst: WebGLBuffer;
  private boxCount: number;
  private quadVao: WebGLVertexArrayObject;
  private quadInst: WebGLBuffer;
  /** Bytes allocated in each instance buffer (grown, never shrunk; filled with bufferSubData). */
  private instCap = new Map<WebGLBuffer, number>();
  /** Chunk positions drawn this frame (the sea pass reuses them). */
  private drawn: number[] = [];
  private corners = new Float32Array(32);
  private emptyVao: WebGLVertexArrayObject;
  private fboA: WebGLFramebuffer | null = null;
  private colA: WebGLTexture | null = null;
  private depA: WebGLTexture | null = null;
  private vp: Mat4 = new Float32Array(16);
  private eye = [0, 0, 0];
  private camX = 0;
  private curveX = 0;
  private curve = CURVE;
  private m = new Float32Array(16);

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.mesh = new Program(gl, MESH_VS, MESH_FS, 'mesh');
    this.box = new Program(gl, BOX_VS, BOX_FS, 'box');
    this.glow = new Program(gl, BOX_VS, GLOW_FS, 'glow');
    this.shadow = new Program(gl, SHADOW_VS, SHADOW_FS, 'shadow');
    this.sky = new Program(gl, FULLSCREEN_VS, SKY_FS, 'sky');
    this.post = new Program(gl, FULLSCREEN_VS, POST_FS, 'post');
    this.seaProg = new Program(gl, SEA_VS, SEA_FS, 'sea');
    const sea = buildSea();
    this.sea = { vao: this.meshVao(sea), count: sea.indices.length, box: bounds(sea) };

    // Unit cube for instanced boxes.
    const cube = voxelMesh(new VoxelGrid(1, 1, 1).set(0, 0, 0, 1), [hex('#000'), hex('#fff')], 1, true, 0);
    this.boxInst = gl.createBuffer()!;
    this.boxVao = this.meshVao(cube, this.boxInst);
    this.boxCount = cube.indices.length;
    // Unit quad (xz) for shadows.
    const quad: MeshData = {
      vertices: new Float32Array([
        -0.5, 0, -0.5, 0, 1, 0, 0, 0, 0, 0, -0.5, 0, 0.5, 0, 1, 0, 0, 0, 0, 0, 0.5, 0, 0.5, 0, 1, 0, 0, 0, 0,
        0, 0.5, 0, -0.5, 0, 1, 0, 0, 0, 0, 0,
      ]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    };
    this.quadInst = gl.createBuffer()!;
    this.quadVao = this.meshVao(quad, this.quadInst);
    this.emptyVao = gl.createVertexArray()!;
  }

  /** Upload a mesh: interleaved vertices, optional per-instance buffer at locations 3–5. */
  private meshVao(m: MeshData, instances?: WebGLBuffer): WebGLVertexArrayObject {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW);
    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
    if (instances) {
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      const is = 10 * 4;
      for (const [loc, size, off] of [
        [3, 3, 0],
        [4, 3, 12],
        [5, 4, 24],
      ]) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, is, off);
        gl.vertexAttribDivisor(loc, 1);
      }
    }
    gl.bindVertexArray(null);
    return vao;
  }

  addMesh(name: string, m: MeshData): void {
    this.meshes.set(name, { vao: this.meshVao(m), count: m.indices.length, box: bounds(m) });
  }

  /** Upload one chunk of a planet's terrain. */
  addTerrainChunk(id: number, c: number, m: MeshData): void {
    let set = this.terrainSets.get(id);
    if (!set) this.terrainSets.set(id, (set = []));
    set[c] = { vao: this.meshVao(m), count: m.indices.length, box: bounds(m) };
  }

  /** Switch to a planet: its terrain, sky, light and fog. */
  useTheme(id: number): void {
    this.chunks = this.terrainSets.get(id) ?? [];
    this.theme = THEMES[id];
  }

  /** Match the canvas to the window and size the low-res targets. */
  resize(cssW: number, cssH: number, dpr: number): void {
    const gl = this.gl;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    this.scale = Math.max(1, Math.round(h / TARGET_H));
    const lw = Math.ceil(w / this.scale);
    const lh = Math.ceil(h / this.scale);
    // The canvas itself is low-res: the page blows it up (CSS, image-rendering: pixelated), so
    // there's no full-screen buffer to fill and blit every frame.
    if (this.canvas.width !== lw) this.canvas.width = lw;
    if (this.canvas.height !== lh) this.canvas.height = lh;
    if (lw === this.lw && lh === this.lh && this.fboA) return;
    this.lw = lw;
    this.lh = lh;
    for (const t of [this.colA, this.depA]) if (t) gl.deleteTexture(t);
    if (this.fboA) gl.deleteFramebuffer(this.fboA);
    const tex = (internal: number, format: number, type: number) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, lw, lh, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.colA = tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.depA = tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    this.fboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.colA, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depA, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  get aspect(): number {
    return this.lw / this.lh;
  }

  /** Half the visible width at the play plane (z = 0) in the side view. */
  get viewHalf(): number {
    return Math.hypot(EYE_UP, EYE_BACK) * Math.tan(FOV_Y / 2) * this.aspect;
  }

  private camera(f: Frame): void {
    const c = f.cam;
    this.camX = f.camX;
    this.curveX = c.curveX;
    this.curve = c.curve;
    this.eye = c.eye;
    const view = lookAt(c.eye, c.target, [0, 1, 0]);
    this.vp = multiply(perspective(c.fovY, this.aspect, NEAR, FAR), view);
  }

  /** World point → low-res pixel (y down), or null when behind the camera. */
  project(x: number, y: number, z = 0): [number, number] | null {
    const wx = this.camX + deltaX(this.camX, x);
    const dc = wx - this.curveX;
    const wy = y - dc * dc * this.curve;
    const m = this.vp;
    const cx = m[0] * wx + m[4] * wy + m[8] * z + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9] * z + m[13];
    const cw = m[3] * wx + m[7] * wy + m[11] * z + m[15];
    if (cw <= 0.5) return null;
    return [((cx / cw) * 0.5 + 0.5) * this.lw, (1 - ((cy / cw) * 0.5 + 0.5)) * this.lh];
  }

  private litUniforms(p: Program, f: Frame): void {
    const FOG = this.theme.fog;
    const L = this.theme.light;
    p.m4('uVP', this.vp)
      .f('uAmbHemi', L.hemi[0], L.hemi[1], L.hemi[2])
      .f('uAmbBase', L.base[0], L.base[1], L.base[2])
      .f('uSunCol', L.sun[0], L.sun[1], L.sun[2])
      .f('uCamX', this.curveX)
      .f('uCurve', this.curve)
      .f('uSun', SUN[0], SUN[1], SUN[2])
      .f('uEye', this.eye[0], this.eye[1], this.eye[2])
      .f(
        'uFogCol',
        FOG[0] * (1 - f.danger) + 0.35 * f.danger,
        FOG[1] * (1 - f.danger) + 0.06 * f.danger,
        FOG[2] * (1 - f.danger) + 0.1 * f.danger,
      )
      .f('uFogStart', 215)
      .f('uFogDensity', 0.0052)
      .f('uTint', 1, 1, 1, 0);
  }

  private drawBoxes(list: BoxList, vao: WebGLVertexArrayObject, buf: WebGLBuffer, count: number): void {
    if (!list.count) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const bytes = list.count * 40;
    if ((this.instCap.get(buf) ?? 0) < bytes) {
      const cap = Math.max(bytes, list.data.byteLength);
      gl.bufferData(gl.ARRAY_BUFFER, cap, gl.DYNAMIC_DRAW);
      this.instCap.set(buf, cap);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, list.data, 0, list.count * 10);
    gl.bindVertexArray(vao);
    gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0, list.count);
  }

  /**
   * Frustum test for a box placed at world x `ox` (its local bounds `b`): bend its 8 corners with
   * the planet curvature, then reject it if they all lie outside the left, right, near or far
   * plane. (Top and bottom are skipped: between the corners the curved ground bulges above the
   * straight edge, so a box whose corners are all below the screen can still show.)
   */
  private boxVisible(ox: number, b: number[]): boolean {
    const m = this.vp;
    const p = this.corners;
    let n = 0;
    for (let ix = 0; ix < 2; ix++) {
      const x = ox + (ix ? b[3] + CULL_PAD : b[0] - CULL_PAD);
      const dc = x - this.curveX;
      const drop = dc * dc * this.curve;
      for (let iy = 0; iy < 2; iy++) {
        const y = (iy ? b[4] + CULL_PAD : b[1] - CULL_PAD) - drop;
        for (let iz = 0; iz < 2; iz++) {
          const z = iz ? b[5] + CULL_PAD : b[2] - CULL_PAD;
          p[n++] = m[0] * x + m[4] * y + m[8] * z + m[12];
          p[n++] = m[2] * x + m[6] * y + m[10] * z + m[14];
          p[n++] = m[3] * x + m[7] * y + m[11] * z + m[15];
          n++;
        }
      }
    }
    let left = true;
    let right = true;
    let near = true;
    let far = true;
    for (let o = 0; o < 32; o += 4) {
      const cx = p[o];
      const cz = p[o + 1];
      const cw = p[o + 2];
      if (cx >= -cw) left = false;
      if (cx <= cw) right = false;
      if (cz >= -cw) near = false;
      if (cz <= cw) far = false;
    }
    return !(left || right || near || far);
  }

  /** Sky horizon as a fraction of the screen height (0 = bottom). */
  private horizon(f: Frame): number {
    const c = f.cam;
    // Side view: a point far behind the play plane.
    const side = this.project(c.eye[0], 0, -3000);
    let h = side ? 1 - side[1] / this.lh : 0.3;
    if (c.chase > 0) {
      // Chase view: where the line of sight grazes the curved ground ahead.
      const fx = c.target[0] - c.eye[0];
      const fz = c.target[2] - c.eye[2];
      const l = Math.hypot(fx, fz) || 1;
      const d = Math.min(900, Math.sqrt(Math.max(4, c.eye[1]) / Math.max(1e-5, c.curve)));
      const p = this.project(c.eye[0] + (fx / l) * d, 0, c.eye[2] + (fz / l) * d);
      const hc = p ? 1 - p[1] / this.lh : 0.4;
      h = h + (hc - h) * c.chase;
    }
    return h;
  }

  render(f: Frame): void {
    const gl = this.gl;
    if (!this.fboA) return;
    this.camera(f);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA);
    gl.viewport(0, 0, this.lw, this.lh);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky.
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    this.sky
      .use()
      .f('uRes', this.lw, this.lh)
      .f('uHorizon', this.horizon(f))
      .f('uScroll', f.cam.skyScroll)
      .f('uTime', f.time)
      .f('uDanger', f.danger);
    const S = this.theme.sky;
    this.sky
      .f('uTop', ...S.top)
      .f('uMid', ...S.mid)
      .f('uLow', ...S.low)
      .f('uPlanetA', ...S.planetA)
      .f('uPlanetB', ...S.planetB)
      .f('uRing', ...(S.ring ?? [0, 0, 0]), S.ring ? 1 : 0)
      .f('uMoon', ...S.moon)
      .i('uFx', S.fx);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // Terrain chunks in view.
    this.mesh.use();
    this.litUniforms(this.mesh, f);
    // The sea beyond the front cliff only shows from the chase and cockpit cameras.
    const withSea = f.cam.chase > 0.01;
    const drawn = this.drawn;
    drawn.length = 0;
    if (f.terrain) {
      for (let c = 0; c < CHUNKS; c++) {
        const x0 = f.camX + deltaX(f.camX, c * CHUNK_W + CHUNK_W / 2) - CHUNK_W / 2;
        const ch = this.chunks[c];
        if (!ch) continue;
        const showChunk = this.boxVisible(x0, ch.box);
        const showSea = withSea && this.boxVisible(x0, this.sea.box);
        if (showSea) drawn.push(x0);
        if (!showChunk) continue;
        this.mesh.m4('uModel', model(x0, 0, 0, 0, 0, 0, 1, this.m));
        gl.bindVertexArray(ch.vao);
        gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_INT, 0);
      }
    }
    if (drawn.length) {
      const W = this.theme.sea;
      const sp = this.seaProg.use();
      this.litUniforms(sp, f);
      sp.f('uDeep', ...W.deep)
        .f('uMid', ...W.mid)
        .f('uFoam', ...W.foam)
        .f('uGlow', W.glow ? 1 : 0)
        .f('uFoamGlow', W.foamGlow ? 1 : 0)
        .f('uCell', CHUNK_W / CHUNK_COLS)
        .f('uCols', CHUNK_COLS)
        .f('uFront', Z_FRONT);
      gl.bindVertexArray(this.sea.vao);
      for (const x0 of drawn) {
        sp.m4('uModel', model(x0, 0, 0, 0, 0, 0, 1, this.m));
        gl.drawElements(gl.TRIANGLES, this.sea.count, gl.UNSIGNED_INT, 0);
      }
      this.mesh.use();
    }
    // Models.
    for (const d of f.models) {
      const g = this.meshes.get(d.mesh);
      if (!g) continue;
      const x = f.camX + deltaX(f.camX, d.x);
      this.mesh.m4('uModel', model(x, d.y, d.z ?? 0, d.ry ?? 0, d.rz ?? 0, d.rx ?? 0, d.s ?? 1, this.m));
      const t = d.tint;
      if (t) this.mesh.f('uTint', t[0], t[1], t[2], t[3]);
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
      if (t) this.mesh.f('uTint', 1, 1, 1, 0);
    }
    // Instanced boxes (particles, lasers, bullets).
    this.box.use();
    this.litUniforms(this.box, f);
    this.drawBoxes(f.boxes, this.boxVao, this.boxInst, this.boxCount);

    // Shadows (alpha blend, leave the emissive mask alone).
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, true, true, false);
    gl.disable(gl.CULL_FACE);
    this.shadow.use().m4('uVP', this.vp).f('uCamX', this.curveX).f('uCurve', this.curve);
    this.drawBoxes(f.shadows, this.quadVao, this.quadInst, 6);
    gl.colorMask(true, true, true, true);

    // Additive glows (tractor beams).
    gl.blendFunc(gl.ONE, gl.ONE);
    this.glow.use().m4('uVP', this.vp).f('uCamX', this.curveX).f('uCurve', this.curve).f('uTime', f.time);
    this.drawBoxes(f.glows, this.boxVao, this.boxInst, this.boxCount);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    // Post straight into the (low-res) canvas.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.lw, this.lh);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.colA);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depA);
    this.post
      .use()
      .i('uColor', 0)
      .i('uDepth', 1)
      .f('uNearFar', NEAR, FAR)
      .f('uRes', this.lw, this.lh)
      .f('uFlash', f.flash[0], f.flash[1], f.flash[2], f.flash[3]);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
}
