/* Pure maths for the endless zoom dive (docs/HERO-SPEC.md §2–§5). No DOM, no WebGL: unit tested in Node
   (tests/dive-math.test.mjs).

   Indexing: pictures are 0-based in code (PICTURES[0] … PICTURES[32]); the spec's table and chapter ranges count
   from 1. Position T = k + f puts 0-based picture k on screen, so the opening T = 4.1 shows PICTURES[4] = spec
   picture #5 "The Crown", and the Next card shows PICTURES[5] "Infinity Pool". */

export const N = 33;
export const START_T = 4.1;
export const DRIFT = 0.085;          // pictures/s when left alone
export const MAX_SPEED = 3.2;        // pictures/s either way
export const EASE_FAST = 1.6;        // /s while faster than the drift
export const EASE_SLOW = 0.8;        // /s while slower
export const WHEEL_CLAMP = 240;      // px
export const WHEEL_GAIN = 0.0022;    // pictures/s per px
export const DRAG_GAIN = 0.008;      // pictures/s per px dragged
export const KEY_PUSH = 0.9;
export const CARD_PUSH = 1.5;
export const EDGE = 0.03;            // soft edge, fraction of a picture's side
export const CLOSE_FROM = 0.72;      // the first layer's edge closes from here to f = 1
export const FADE_IN = 0.45;         // s, a better version fades in over the one shown
export const SHARP_MAX_SPEED = 1.4;  // no sharp downloads start above this speed
export const MAX_SHARP_DOWNLOADS = 3;
export const LINE_PX = 40;           // deltaMode 1 (lines) -> px
export const MAX_PIXELS = 9.5e6;     // canvas pixel budget

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Index on the ring, always 0 … n-1. */
export function wrapIndex(i, n = N) {
  return ((i % n) + n) % n;
}

/** Signed shortest step from k to i around the ring, in (-n/2, n/2]. */
export function ringDelta(i, k, n = N) {
  let d = wrapIndex(i - k, n);
  if (d > n / 2) d -= n;
  return d;
}

/** T = k + f, k integer, 0 <= f < 1. */
export function splitT(T) {
  const k = Math.floor(T);
  let f = T - k;
  if (f >= 1) f = 0; // guards float noise
  return { k, f };
}

/** Size of layer j (0 = picture k, 1 = k+1, 2 = k+2) relative to the cover size max(w, h). */
export function layerScale(f, j) {
  return Math.pow(2, f - j);
}

/** Soft edge width (fraction of side) of layer j. Layer 1's edge closes to nothing as f goes 0.72 -> 1. */
export function edgeWidth(j, f) {
  if (j <= 0) return 0;
  if (j === 1) return EDGE * (1 - smoothstep(CLOSE_FROM, 1, f));
  return EDGE;
}

/* ---------- input ---------- */
export function normalizeWheel(deltaY, deltaMode, pageHeight) {
  if (deltaMode === 1) return deltaY * LINE_PX;
  if (deltaMode === 2) return deltaY * pageHeight;
  return deltaY;
}
export const wheelPush = (px) => clamp(px, -WHEEL_CLAMP, WHEEL_CLAMP) * WHEEL_GAIN;
/** dy > 0 means dragged upward by dy px (dives in). */
export const dragPush = (dyUp) => dyUp * DRAG_GAIN;

/* ---------- speed physics ---------- */
export const initialMotion = () => ({ v: DRIFT, dir: 1 });

export function push(state, amount) {
  return {
    v: clamp(state.v + amount, -MAX_SPEED, MAX_SPEED),
    dir: amount > 0 ? 1 : amount < 0 ? -1 : state.dir,
  };
}

export function driftTarget(state, opts = {}) {
  if (opts.reduced || opts.paused) return 0;
  return (state.dir < 0 ? -1 : 1) * DRIFT;
}

/** Ease the speed exponentially toward the drift (which keeps the last push's direction). */
export function stepMotion(state, dt, opts = {}) {
  const target = driftTarget(state, opts);
  const d = state.dir < 0 ? -1 : 1;
  const faster = target === 0 ? true : (state.v - target) * d > 0;
  const rate = faster ? EASE_FAST : EASE_SLOW;
  const v = target + (state.v - target) * Math.exp(-rate * Math.max(0, dt));
  return { v: clamp(v, -MAX_SPEED, MAX_SPEED), dir: state.dir };
}

/* ---------- what is on screen ---------- */
/** 0-based index of the picture filling most of the screen: the one nearest in zoom. From f = 0.5 on,
    picture k+1 is drawn at least 1/sqrt(2) of the cover size and takes over. Viewport independent, so the
    copy and the Next card change at the same moment on every screen. */
export function focusIndex(T) {
  return wrapIndex(Math.round(T));
}

/** The picture the dive reaches next (first card). */
export const nextIndex = (T) => wrapIndex(focusIndex(T) + 1);

/** Chapter of a 0-based picture index; chapters use 1-based from/to. */
export function chapterIndex(i, chapters) {
  const n = wrapIndex(i) + 1;
  const c = chapters.findIndex((ch) => n >= ch.from && n <= ch.to);
  return c < 0 ? 0 : c;
}

/** Height above sea level at T, easing smoothly between picture k and k+1. */
export function heightAt(T, heights) {
  const { k, f } = splitT(T);
  const n = heights.length;
  const a = heights[wrapIndex(k, n)], b = heights[wrapIndex(k + 1, n)];
  return a + (b - a) * smoothstep(0, 1, f);
}

/* ---------- rendering budget ---------- */
export function capDpr(dpr, cssW, cssH, maxPixels = MAX_PIXELS) {
  let d = Math.min(dpr || 1, 2);
  while (d > 0.25 && cssW * d * cssH * d > maxPixels) d -= 0.25;
  return d;
}

export function sharpSize(canvasDeviceW, isPhone) {
  if (canvasDeviceW > 1100 && !isPhone) return 4096;
  if (canvasDeviceW > 560) return 2048;
  return 1024;
}

/** Mip level for a texture of texSize px drawn sidePx device px wide (bias -0.5). */
export function lodFor(texSize, sidePx) {
  return Math.max(0, Math.log2(texSize / Math.max(1, sidePx)) - 0.5);
}

/** Firming strength for a picture drawn larger than its file: 0 at 0.7 screen px per texel, max 1.4. */
export function sharpenStrength(pxPerTexel) {
  return clamp((pxPerTexel - 0.7) * 1.4, 0, 1.4);
}

export const fadeAlpha = (age) => clamp(age / FADE_IN, 0, 1);

/** Rows uploaded per frame: 128 for 4096, 256 for 2048, two strips per frame on 60 Hz. */
export function stripRows(size, frameMs) {
  const base = size >= 4096 ? 128 : size >= 2048 ? 256 : 0;
  if (!base) return size;
  return frameMs > 12 ? base * 2 : base;
}

/* ---------- which versions to keep ---------- */
/** 1024 px versions: nine ahead and five behind in the direction of travel, nearest first. */
export function wanted1024(k, dir) {
  const d = dir < 0 ? -1 : 1;
  const offs = [0];
  for (let i = 1; i <= 9; i++) { offs.push(i); if (i <= 5) offs.push(-i); }
  return offs.map((o) => wrapIndex(k + o * d));
}
export const keep1024 = (i, k) => Math.abs(ringDelta(i, k)) <= 13;

/** Sharp versions: the picture on screen, the next three in the direction of travel and one behind. */
export function wantedSharp(k, dir) {
  const d = dir < 0 ? -1 : 1;
  return [0, 1, 2, 3, -1].map((o) => wrapIndex(k + o * d));
}
export const keepSharp = (i, k, size) => Math.abs(ringDelta(i, k)) <= (size === 2048 ? 6 : 3);
/** A sharp download more than four pictures behind is let go. */
export const abortSharp = (i, k, dir) => ringDelta(i, k) * (dir < 0 ? -1 : 1) < -4;
export const mayStartSharp = (v) => Math.abs(v) <= SHARP_MAX_SPEED;
