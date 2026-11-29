/** GLSL sources. Everything renders into a low-resolution target, then gets blown up with NEAREST. */

/** Shared lighting/fog for meshes and instanced boxes. */
const LIT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uEye;
uniform vec3 uFogCol;
uniform float uFogStart;
uniform float uFogDensity;
uniform vec4 uTint;
uniform vec3 uAmbHemi;
uniform vec3 uAmbBase;
uniform vec3 uSunCol;
in vec3 vN;
in vec4 vC;
in vec3 vW;
out vec4 outColor;
vec3 shadeC(vec4 vC) {
  vec3 n = normalize(vN);
  float dif = max(dot(n, uSun), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 light = uAmbHemi * hemi + uAmbBase + uSunCol * dif * 0.9;
  vec3 col = mix(vC.rgb * light, vC.rgb * 1.1, vC.a);
  col *= uTint.rgb;
  col = mix(col, vec3(1.0), uTint.a);
  float dist = length(vW - uEye);
  float f = 1.0 - exp(-max(dist - uFogStart, 0.0) * uFogDensity);
  return mix(col, uFogCol, clamp(f, 0.0, 0.88) * (1.0 - vC.a * 0.6));
}
vec3 shade() {
  return shadeC(vC);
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

/**
 * The sea in front of the cliff (chase and cockpit views): a few flat quads per chunk, with the
 * per-cell colours (surf, two-tone chop, glow) worked out here instead of one quad per cell.
 */
export const SEA_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
uniform mat4 uModel;
uniform mat4 uVP;
${CURVE}
out vec3 vN;
out vec4 vC;
out vec3 vW;
out vec2 vL;
void main() {
  vec3 w = bend((uModel * vec4(aPos, 1.0)).xyz);
  vW = w;
  vN = aNormal;
  vC = aColor;
  vL = aPos.xz;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const SEA_FS = /* glsl */ `#version 300 es
precision highp float;
${LIT}
in vec2 vL;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uFoam;
uniform float uGlow;
uniform float uFoamGlow;
uniform float uCell;
uniform float uCols;
uniform float uFront;
float cellHash(vec2 c, float salt) {
  vec3 p = fract(vec3(c, salt) * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
void main() {
  // Cell column within the chunk and row out from the cliff (clamped against edge rounding).
  vec2 c = vec2(clamp(floor(vL.x / uCell), 0.0, uCols - 1.0), max(floor((vL.y - uFront) / uCell), 0.0));
  float r = cellHash(c, 41.0);
  bool glow = uGlow > 0.5;
  bool foamGlow = uFoamGlow > 0.5;
  bool foam = c.y < 0.5 || (c.y < 1.5 && r < 0.5) || (foamGlow && !glow && r > 0.985);
  vec3 rgb = foam ? uFoam : r < 0.5 ? uDeep : uMid;
  if (glow && !foam) rgb *= 0.8 + 0.25 * cellHash(c, 9.0);
  float em = glow || (foam && foamGlow) ? 1.0 : 0.0;
  vec4 col = vec4(rgb, em);
  outColor = vec4(shadeC(col), em);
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

/**
 * The planet's sky: gradient, pixel stars, a gas giant (ringed or not) and a moon with parallax, plus
 * one effect per planet — a desert sun, aurora curtains, rising embers or a nebula.
 */
export const SKY_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform vec2 uRes;
uniform float uHorizon;
uniform float uScroll;
uniform float uTime;
uniform float uDanger;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uLow;
uniform vec3 uPlanetA;
uniform vec3 uPlanetB;
uniform vec4 uRing;
uniform vec3 uMoon;
uniform int uFx;
out vec4 outColor;
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = floor(vUV * uRes);
  float y = vUV.y;
  float t = clamp((y - uHorizon) / (1.0 - uHorizon), 0.0, 1.0);
  vec3 col = mix(uLow, uMid, smoothstep(0.0, 0.35, t));
  col = mix(col, uTop, smoothstep(0.3, 1.0, t));
  float asp = uRes.x / uRes.y;
  vec2 q = vec2(vUV.x * asp, vUV.y);
  // Pixel-snapped coordinates for the effects so they stay chunky.
  vec2 pq = floor(q * uRes.y * 0.5) / (uRes.y * 0.5);
  float scrollU = uScroll * 0.00005;

  if (uFx == 4) {
    // Nebula: two layers of slow cloud in teal and violet.
    vec2 np = pq * vec2(3.0, 4.0) + vec2(scrollU * 6.0, 0.0);
    float n = vnoise(np) * 0.6 + vnoise(np * 2.3 + 7.0) * 0.4;
    float n2 = vnoise(np * 1.7 - vec2(uTime * 0.02, 3.0));
    float band = smoothstep(0.45, 0.85, n) * smoothstep(0.1, 0.6, t);
    col += vec3(0.35, 0.1, 0.5) * floor(band * 4.0) / 4.0 * 0.7;
    col += vec3(0.05, 0.45, 0.4) * floor(smoothstep(0.6, 0.9, n2) * smoothstep(0.2, 0.7, t) * 3.0) / 3.0 * 0.5;
  }
  if (uFx == 2) {
    // Aurora: wavy green/teal curtains high in the sky.
    float x = pq.x * 2.0 + scrollU * 4.0;
    float wave = sin(x * 3.0 + uTime * 0.4) * 0.05 + sin(x * 7.3 - uTime * 0.7) * 0.025;
    float yy = t - 0.55 - wave;
    float curtain = smoothstep(0.0, 0.03, yy + 0.18) * (1.0 - smoothstep(0.0, 0.22, yy));
    float rays = 0.55 + 0.45 * sin(x * 40.0 + uTime * 1.2 + sin(x * 9.0) * 2.0);
    float a = curtain * rays;
    a = floor(a * 4.0) / 4.0;
    col += mix(vec3(0.1, 0.9, 0.55), vec3(0.4, 0.3, 0.9), smoothstep(-0.1, 0.2, yy)) * a * 0.55;
  }

  col = mix(col, vec3(0.5, 0.06, 0.08) * (0.6 + 0.4 * (1.0 - t)), uDanger);
  // Stars (single low-res pixels), drifting slowly with the camera.
  vec2 sp = px + vec2(floor(uScroll * 0.08), 0.0);
  float s = h21(sp);
  float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 60.0);
  float starLine = uFx == 4 ? 0.988 : uFx == 1 ? 0.997 : 0.994;
  if (s > starLine && t > 0.15) col += vec3(0.9, 0.85, 1.0) * tw * smoothstep(0.15, 0.5, t);

  if (uFx == 1) {
    // A huge low desert sun with a hazy glow and heat bands.
    vec2 sc = vec2(fract(0.4 - uScroll * 0.00003) * (asp + 0.8) - 0.4, uHorizon + 0.12);
    float sd = length(pq - sc);
    col += vec3(1.0, 0.55, 0.2) * floor(smoothstep(0.5, 0.0, sd) * 5.0) / 5.0 * 0.35;
    if (sd < 0.11) {
      float bands = step(0.5, fract((pq.y - sc.y) * 40.0 + uTime * 0.3)) * step(pq.y, sc.y - 0.02);
      col = mix(vec3(1.0, 0.92, 0.6), vec3(1.0, 0.6, 0.3), smoothstep(0.0, 0.11, sd));
      col = mix(col, uLow, bands * 0.6);
    }
  }

  // Gas giant with bands, and a ring if this planet's sky has one.
  vec2 pc = vec2(fract(0.72 - uScroll * 0.00004) * (asp + 0.6) - 0.3, uHorizon + (uFx == 1 ? 0.45 : 0.28));
  vec2 d = q - pc;
  float r = uFx == 3 ? 0.2 : uFx == 1 ? 0.06 : 0.13;
  float dist = length(d);
  vec2 rd = vec2(d.x, d.y * 4.2 + d.x * 0.9);
  float rl = length(rd);
  float ring = uRing.a * ((rl > r * 1.55 && rl < r * 1.8 ? 0.75 : 0.0) + (rl > r * 1.88 && rl < r * 1.98 ? 0.45 : 0.0));
  col = mix(col, uRing.rgb, ring);
  if (dist < r) {
    float band = sin((d.y / r + d.x * 0.3) * 9.0) * 0.5 + 0.5;
    band = floor(band * 3.0) / 3.0;
    vec3 pcol = mix(uPlanetA, uPlanetB, band);
    float lit = clamp(0.35 + dot(normalize(vec3(d / r, sqrt(max(0.0, 1.0 - dot(d / r, d / r))))), normalize(vec3(-0.6, 0.5, 0.6))), 0.15, 1.0);
    lit = floor(lit * 4.0) / 4.0;
    col = pcol * lit;
    if (uFx == 3) col += vec3(1.0, 0.35, 0.1) * step(0.92, fract(band * 7.0 + d.x * 3.0)) * 0.5;
    if (d.y * 4.2 + d.x * 0.9 < 0.0) col = mix(col, uRing.rgb * 0.9, ring);
  }
  // Small moon.
  vec2 mc = vec2(fract(0.25 - uScroll * 0.00007) * (asp + 0.4) - 0.2, uHorizon + 0.52);
  float md = length(q - mc);
  if (md < 0.035) {
    float c = h21(floor((q - mc) * uRes.y * 0.5));
    col = uMoon * (c > 0.8 ? 0.8 : 1.0);
  }
  if (uFx == 3) {
    // Embers drifting up from the lava, and a hot glow along the horizon.
    col += vec3(0.6, 0.15, 0.02) * (1.0 - smoothstep(0.0, 0.25, t)) * 0.6;
    vec2 ep = vec2(px.x + floor(uScroll * 0.05), px.y - floor(uTime * 14.0));
    float e = h21(floor(ep / vec2(1.0, 1.0)));
    float ex = h21(floor(ep / 3.0) + 11.0);
    if (e > 0.996 && ex > 0.3) col = mix(col, vec3(1.0, 0.6 + 0.3 * ex, 0.2), 0.9 * (1.0 - t * 0.7));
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
