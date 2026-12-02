/* GLSL for the zoom dive. Every tuning number comes from dive-math.js, so the unit-tested values are the ones
   the GPU uses (tests/dive-math.test.mjs checks the source). Single pass: each pixel is taken from the one
   picture that shows there; only inside a soft edge are two blended. */
import { EDGE, LOD_BIAS, SHARPEN_FROM, SHARPEN_GAIN, SHARPEN_MAX, WATER_AMP_PX, glsl as g } from './dive-math.js?v=20261202';

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uA0, uB0, uA1, uB1, uA2, uB2;
uniform vec4 uSize0, uSize1, uSize2;     // xy: size of A (shown), zw: size of B (fading in)
uniform vec3 uMix;                       // how far B has faded in, per layer
uniform vec3 uZoom;                      // 1, or 1/2^n when a missing picture is drawn from an earlier one's middle
uniform vec4 uWater0, uWater1, uWater2;  // top, half width, widen, on
uniform vec2 uRes;
uniform float uCover, uF, uEdge1, uEdge2, uFade1, uFade2, uTime, uWaterOn;
out vec4 outColor;

float edgeDist(vec2 p) { vec2 q = min(p, 1.0 - p); return min(q.x, q.y); }
float layerAlpha(vec2 p, float w) {
  float e = edgeDist(p);
  if (e <= 0.0) return 0.0;
  if (w <= 0.0) return 1.0;
  return smoothstep(0.0, w, e);
}
/* Trilinear tap at the mip level for the on-screen size; a picture drawn larger than its file is firmed up:
   pushed away from the average of its four neighbours, never past the lightest/darkest of them (the centre
   texel is included in that range so a lone bright or dark texel is never dulled). */
vec3 tap(sampler2D t, vec2 size, vec2 uv, float side) {
  float texPx = max(size.x, size.y);
  float lod = max(0.0, log2(texPx / side) + (${g(LOD_BIAS)}));
  vec3 c = textureLod(t, uv, lod).rgb;
  float s = clamp((side / texPx - ${g(SHARPEN_FROM)}) * ${g(SHARPEN_GAIN)}, 0.0, ${g(SHARPEN_MAX)});
  if (s > 0.0) {
    vec2 o = 1.0 / size;
    vec3 n1 = textureLod(t, uv + vec2(o.x, 0.0), 0.0).rgb;
    vec3 n2 = textureLod(t, uv - vec2(o.x, 0.0), 0.0).rgb;
    vec3 n3 = textureLod(t, uv + vec2(0.0, o.y), 0.0).rgb;
    vec3 n4 = textureLod(t, uv - vec2(0.0, o.y), 0.0).rgb;
    vec3 lo = min(min(min(n1, n2), min(n3, n4)), c);
    vec3 hi = max(max(max(n1, n2), max(n3, n4)), c);
    c = clamp(c + s * (c - 0.25 * (n1 + n2 + n3 + n4)), lo, hi);
  }
  return c;
}
/* Still water breathes: inside the picture's own ring (outside the next picture), a fraction of a pixel. */
vec2 water(vec2 p, vec4 w, float side, out float glint) {
  glint = 0.0;
  if (w.w * uWaterOn <= 0.0 || p.y < w.x) return p;
  float inner = max(abs(p.x - 0.5), abs(p.y - 0.5)) - 0.25;
  float ring = smoothstep(0.0, ${g(EDGE)}, inner) * smoothstep(0.0, ${g(EDGE)}, edgeDist(p));
  if (ring <= 0.0) return p;
  float t = clamp((p.y - w.x) / max(0.001, 1.0 - w.x), 0.0, 1.0);
  float hw = w.y + w.z * t;
  float m = ring * smoothstep(w.x, w.x + 0.012, p.y) * (1.0 - smoothstep(hw - 0.02, hw, abs(p.x - 0.5)));
  if (m <= 0.0) return p;
  float ph = p.y * 560.0 + sin(p.x * 9.0 + uTime * 0.35) * 1.6 - uTime * 1.1;
  glint = 0.035 * m * pow(max(sin(ph * 0.5 + p.x * 37.0 - uTime * 0.4), 0.0), 18.0);
  return vec2(p.x, p.y + sin(ph) * (${g(WATER_AMP_PX)} / side) * m);
}
vec3 layer(sampler2D a, sampler2D b, vec4 size, float mixB, vec4 w, vec2 p, float side, float zoom) {
  float gn = 0.0;
  vec2 q = zoom >= 1.0 ? water(p, w, side, gn) : 0.5 + (p - 0.5) * zoom;
  float sd = side / zoom;
  vec3 c;
  if (mixB >= 1.0) c = tap(b, size.zw, q, sd);
  else {
    c = tap(a, size.xy, q, sd);
    if (mixB > 0.0) c = mix(c, tap(b, size.zw, q, sd), mixB);
  }
  return c + gn;
}
void main() {
  vec2 d = vec2(gl_FragCoord.x - 0.5 * uRes.x, 0.5 * uRes.y - gl_FragCoord.y);
  float s0 = uCover * exp2(uF);
  vec2 p0 = d / s0 + 0.5;
  vec2 p1 = d / (s0 * 0.5) + 0.5;
  vec2 p2 = d / (s0 * 0.25) + 0.5;
  float a2 = layerAlpha(p2, uEdge2) * uFade2;
  float a1 = layerAlpha(p1, uEdge1) * uFade1;
  vec3 col;
  if (a2 >= 1.0) col = layer(uA2, uB2, uSize2, uMix.z, uWater2, p2, s0 * 0.25, uZoom.z);
  else {
    vec3 under;
    if (a1 >= 1.0) under = layer(uA1, uB1, uSize1, uMix.y, uWater1, p1, s0 * 0.5, uZoom.y);
    else {
      under = layer(uA0, uB0, uSize0, uMix.x, uWater0, p0, s0, uZoom.x);
      if (a1 > 0.0) under = mix(under, layer(uA1, uB1, uSize1, uMix.y, uWater1, p1, s0 * 0.5, uZoom.y), a1);
    }
    col = a2 > 0.0 ? mix(under, layer(uA2, uB2, uSize2, uMix.z, uWater2, p2, s0 * 0.25, uZoom.z), a2) : under;
  }
  outColor = vec4(col, 1.0);
}`;
