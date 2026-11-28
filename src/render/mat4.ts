/** Minimal column-major 4×4 matrix helpers (WebGL layout). */
export type Mat4 = Float32Array;

export function identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function multiply(a: Mat4, b: Mat4, out: Mat4 = new Float32Array(16)): Mat4 {
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}

export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

export function lookAt(eye: number[], target: number[], up: number[]): Mat4 {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz);
  zx /= l;
  zy /= l;
  zz /= l;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz);
  xx /= l;
  xy /= l;
  xz /= l;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx;
  m[1] = yx;
  m[2] = zx;
  m[4] = xy;
  m[5] = yy;
  m[6] = zy;
  m[8] = xz;
  m[9] = yz;
  m[10] = zz;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[15] = 1;
  return m;
}

/** Model matrix: translate · rotY · rotZ · rotX · uniform scale. */
export function model(
  x: number,
  y: number,
  z: number,
  ry = 0,
  rz = 0,
  rx = 0,
  s = 1,
  out: Mat4 = new Float32Array(16),
): Mat4 {
  const cy = Math.cos(ry),
    sy = Math.sin(ry);
  const cz = Math.cos(rz),
    sz = Math.sin(rz);
  const cx = Math.cos(rx),
    sx = Math.sin(rx);
  // R = Ry * Rz * Rx
  const r00 = cy * cz;
  const r01 = cy * -sz * cx + sy * sx;
  const r02 = cy * sz * sx + sy * cx;
  const r10 = sz;
  const r11 = cz * cx;
  const r12 = -cz * sx;
  const r20 = -sy * cz;
  const r21 = sy * sz * cx + cy * sx;
  const r22 = -sy * sz * sx + cy * cx;
  out[0] = r00 * s;
  out[1] = r10 * s;
  out[2] = r20 * s;
  out[3] = 0;
  out[4] = r01 * s;
  out[5] = r11 * s;
  out[6] = r21 * s;
  out[7] = 0;
  out[8] = r02 * s;
  out[9] = r12 * s;
  out[10] = r22 * s;
  out[11] = 0;
  out[12] = x;
  out[13] = y;
  out[14] = z;
  out[15] = 1;
  return out;
}
