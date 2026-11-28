/** GLSL sources. Everything renders into a low-resolution target, then gets blown up with NEAREST. */

/** Shared lighting/fog for meshes and instanced boxes. */
const LIT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uEye;
uniform vec3 uFogCol;
uniform float uFogStart;
uniform float uFogDensity;
uniform vec4 uTint;
in vec3 vN;
in vec4 vC;
in vec3 vW;
out vec4 outColor;
vec3 shade() {
  vec3 n = normalize(vN);
  float dif = max(dot(n, uSun), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 light = vec3(0.22, 0.2, 0.42) * hemi + vec3(0.16, 0.12, 0.2) + vec3(1.0, 0.86, 0.74) * dif * 0.9;
  vec3 col = mix(vC.rgb * light, vC.rgb * 1.1, vC.a);
  col *= uTint.rgb;
  col = mix(col, vec3(1.0), uTint.a);
  float dist = length(vW - uEye);
  float f = 1.0 - exp(-max(dist - uFogStart, 0.0) * uFogDensity);
  return mix(col, uFogCol, clamp(f, 0.0, 0.88) * (1.0 - vC.a * 0.6));
}
`;

const CURVE = /* glsl */ `
uniform float uCamX;
uniform float uCurve;
vec3 bend(vec3 w) {
  float dx = w.x - uCamX;
  // The planet curves away at the screen edges.
  w.y -= dx * dx * uCurve;
  return w;
}
`;

export const MESH_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
uniform mat4 uModel;
uniform mat4 uVP;
${CURVE}
out vec3 vN;
out vec4 vC;
out vec3 vW;
void main() {
  vec3 w = bend((uModel * vec4(aPos, 1.0)).xyz);
  vW = w;
  vN = mat3(uModel) * aNormal;
  vC = aColor;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const MESH_FS = /* glsl */ `#version 300 es
precision highp float;
${LIT}
void main() {
  outColor = vec4(shade(), vC.a);
}`;

/** Instanced axis-aligned boxes: particles, lasers, bullets, mines, beams. */
export const BOX_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 3) in vec3 iPos;
layout(location = 4) in vec3 iSize;
layout(location = 5) in vec4 iColor;
uniform mat4 uVP;
${CURVE}
out vec3 vN;
out vec4 vC;
out vec3 vW;
void main() {
  vec3 w = bend(aPos * iSize + iPos);
  vW = w;
  vN = aNormal;
  vC = iColor;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const BOX_FS = MESH_FS;

/** Soft-edged additive boxes (tractor beams); alpha = strength. */
export const GLOW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vN;
in vec4 vC;
in vec3 vW;
uniform float uTime;
out vec4 outColor;
void main() {
  float scan = 0.65 + 0.35 * step(0.5, fract(vW.y * 0.25 - uTime * 3.0));
  // Low alpha: the post glow only picks up a hint of it.
  outColor = vec4(vC.rgb * vC.a * scan, vC.a * 0.25);
}`;

/** Blob shadows on the ground. Instance: centre, radius (x,z), alpha in colour.a. */
export const SHADOW_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec3 iPos;
layout(location = 4) in vec3 iSize;
layout(location = 5) in vec4 iColor;
uniform mat4 uVP;
${CURVE}
out vec2 vL;
out float vA;
void main() {
  vL = aPos.xz * 2.0;
  vA = iColor.a;
  vec3 w = bend(vec3(aPos.x * iSize.x, 0.0, aPos.z * iSize.z) + iPos);
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const SHADOW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vL;
in float vA;
out vec4 outColor;
void main() {
  float r = length(vL);
  if (r > 1.0) discard;
  float a = (r < 0.6 ? 0.55 : 0.32) * vA;
  outColor = vec4(0.04, 0.02, 0.1, a);
}`;

export const FULLSCREEN_VS = /* glsl */ `#version 300 es
out vec2 vUV;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Dusk sky: gradient, pixel stars, a ringed gas giant and a moon, with parallax. */
export const SKY_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform vec2 uRes;
uniform float uHorizon;
uniform float uScroll;
uniform float uTime;
uniform float uDanger;
out vec4 outColor;
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec2 px = floor(vUV * uRes);
  float y = vUV.y;
  float t = clamp((y - uHorizon) / (1.0 - uHorizon), 0.0, 1.0);
  vec3 top = vec3(0.035, 0.02, 0.11);
  vec3 mid = vec3(0.16, 0.07, 0.3);
  vec3 low = vec3(0.62, 0.25, 0.52);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.35, t));
  col = mix(col, top, smoothstep(0.3, 1.0, t));
  col = mix(col, vec3(0.5, 0.06, 0.08) * (0.6 + 0.4 * (1.0 - t)), uDanger);
  // Stars (single low-res pixels), drifting slowly with the camera.
  vec2 sp = px + vec2(floor(uScroll * 0.08), 0.0);
  float s = h21(sp);
  float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 60.0);
  if (s > 0.994 && t > 0.15) col += vec3(0.9, 0.85, 1.0) * tw * smoothstep(0.15, 0.5, t);
  // Gas giant with bands and a ring.
  float asp = uRes.x / uRes.y;
  vec2 q = vec2(vUV.x * asp, vUV.y);
  vec2 pc = vec2(fract(0.72 - uScroll * 0.00004) * (asp + 0.6) - 0.3, uHorizon + 0.28);
  vec2 d = q - pc;
  float r = 0.13;
  float dist = length(d);
  // Ring (behind/in front split by d.y).
  vec2 rd = vec2(d.x, d.y * 4.2 + d.x * 0.9);
  float rl = length(rd);
  float ring = (rl > r * 1.55 && rl < r * 1.8 ? 0.75 : 0.0) + (rl > r * 1.88 && rl < r * 1.98 ? 0.45 : 0.0);
  vec3 ringCol = vec3(0.95, 0.72, 0.62);
  col = mix(col, ringCol, ring);
  if (dist < r) {
    float band = sin((d.y / r + d.x * 0.3) * 9.0) * 0.5 + 0.5;
    band = floor(band * 3.0) / 3.0;
    vec3 pcol = mix(vec3(0.95, 0.55, 0.42), vec3(0.75, 0.32, 0.45), band);
    float lit = clamp(0.35 + dot(normalize(vec3(d / r, sqrt(max(0.0, 1.0 - dot(d / r, d / r))))), normalize(vec3(-0.6, 0.5, 0.6))), 0.15, 1.0);
    lit = floor(lit * 4.0) / 4.0;
    col = pcol * lit;
    // The near half of the ring crosses in front of the planet.
    if (d.y * 4.2 + d.x * 0.9 < 0.0) col = mix(col, ringCol * 0.9, ring);
  }
  // Small moon.
  vec2 mc = vec2(fract(0.25 - uScroll * 0.00007) * (asp + 0.4) - 0.2, uHorizon + 0.52);
  float md = length(q - mc);
  if (md < 0.035) {
    float c = h21(floor((q - mc) * uRes.y * 0.5));
    col = vec3(0.86, 0.84, 0.95) * (c > 0.8 ? 0.8 : 1.0);
  }
  outColor = vec4(col, 0.0);
}`;

/**
 * Low-res post: dark pixel outlines at depth edges, glow around emissive pixels, a hit flash,
 * vignette and ordered dithering to a reduced palette.
 */
export const POST_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform vec2 uNearFar;
uniform vec2 uRes;
uniform vec4 uFlash;
out vec4 outColor;
float lin(float d) {
  float n = uNearFar.x, f = uNearFar.y;
  float z = d * 2.0 - 1.0;
  return 2.0 * n * f / (f + n - z * (f - n));
}
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = ivec2(uRes) - 1;
  vec4 c = texelFetch(uColor, p, 0);
  float d = lin(texelFetch(uDepth, p, 0).r);
  float nearest = d;
  ivec2 o4[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  for (int i = 0; i < 4; i++) {
    float dn = lin(texelFetch(uDepth, clamp(p + o4[i], ivec2(0), hi), 0).r);
    nearest = min(nearest, dn);
  }
  vec3 col = c.rgb;
  // Outlines are strong up close and fade on the far mountains so the playfield reads first.
  float ink = 0.85 * (1.0 - smoothstep(240.0, 420.0, nearest));
  if (d - nearest > 0.035 * nearest + 2.0) col = mix(col, vec3(0.05, 0.02, 0.1), ink);
  // Glow from emissive neighbours (alpha marks emissive).
  vec3 glow = vec3(0.0);
  for (int y = -2; y <= 2; y++)
    for (int x = -2; x <= 2; x++) {
      vec4 s = texelFetch(uColor, clamp(p + ivec2(x, y), ivec2(0), hi), 0);
      float w = 1.0 / (1.0 + float(x * x + y * y));
      glow += s.rgb * s.a * w;
    }
  col += glow * 0.16;
  col = mix(col, uFlash.rgb, uFlash.a);
  vec2 uv = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(uv, uv) * 0.55;
  // Ordered dither, then quantize to 20 levels per channel.
  float b = BAYER[(p.y & 3) * 4 + (p.x & 3)] / 16.0 - 0.5;
  col = floor(col * 20.0 + 0.5 + b * 0.9) / 20.0;
  outColor = vec4(col, 1.0);
}`;
