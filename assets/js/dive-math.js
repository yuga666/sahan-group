/* Pure maths for the endless zoom dive (docs/HERO-SPEC.md §2–§5). No DOM, no WebGL: unit tested in Node
   (tests/dive-math.test.mjs).

   Indexing: pictures are 0-based in code (PICTURES[0] … PICTURES[22]); the spec's table and chapter ranges count
   from 1. Position T = k + f puts 0-based picture k on screen, so the opening T = 4.1 shows PICTURES[4] = spec
   picture #5 "The Crown", and the Next card shows PICTURES[5] "Infinity Pool". */

export const N = 23;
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
export const LOD_BIAS = -0.5;        // mip level bias
export const SHARPEN_FROM = 0.7;     // firming starts when one texel covers 0.7 screen px …
export const SHARPEN_GAIN = 1.4;     // … rises by 1.4 per extra px per texel (our choice; spec fixes start + max)
export const SHARPEN_MAX = 1.4;      // … up to this strength
export const WATER_AMP_PX = 0.6;     // water displacement, screen px (a fraction of a pixel)
export const FRAME_SAMPLES = 32;     // frame deltas kept for the refresh estimate
export const MAX_MISSING = 3;        // 512 px pictures that may fail before the static fallback stays
export const RETRY_DELAYS = [500, 1500, 3000]; // ms before each retry of a 512 px picture
export const POOL_4096 = 5;          // 4096 textures created while the loader is up (and kept at most)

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

/* ---------- the cut (one picture that does not hold the next; the Kaze film covers it) ---------- */
export const CUT_LEAD = 1.25;        // the film starts this far (in pictures) before the cut picture …
export const FILM_FADE_IN = 0.6;     // s, the film fades in over the dive, which holds still
export const FILM_HOLD = 4.2;        // s on screen in full before it fades out again …
export const FILM_MIN = 1.2;         // … or after this, as soon as someone scrolls hard
export const FILM_SKIP_SPEED = 1.6;  // pictures/s that count as scrolling hard
export const FILM_FADE_OUT = 0.9;    // s

/** T window the dive must never rest in: from CUT_LEAD before the cut picture c to c + 1 (the next one full
    screen). Inside it the mismatched next picture shows in c's middle (or c's in its parent's). null: no cut. */
export function cutWindow(cutIndex) {
  if (cutIndex == null || cutIndex < 0) return null;
  return { before: cutIndex - CUT_LEAD, after: cutIndex + 1 };
}

/** Did a frame's step from prevT to nextT run into the cut? 'fwd' going in from before, 'back' from after. */
export function cutCrossing(prevT, nextT, win) {
  if (!win) return null;
  if (nextT > prevT && prevT < win.before && nextT >= win.before && win.before - prevT < 1) return 'fwd';
  if (nextT < prevT && prevT > win.after && nextT <= win.after && prevT - win.after < 1) return 'back';
  return null;
}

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
  return Math.max(0, Math.log2(texSize / Math.max(1, sidePx)) + LOD_BIAS);
}

/** Firming strength for a picture drawn larger than its file: 0 at 0.7 screen px per texel, max 1.4. */
export function sharpenStrength(pxPerTexel) {
  return clamp((pxPerTexel - SHARPEN_FROM) * SHARPEN_GAIN, 0, SHARPEN_MAX);
}

/** A number as a GLSL float literal, so the shader is built from these constants. */
export function glsl(x) {
  const s = String(x);
  return /[.eE]/.test(s) ? s : s + '.0';
}

export const fadeAlpha = (age) => clamp(age / FADE_IN, 0, 1);

/* ---------- refresh interval: median of recent frame deltas ---------- */
/** Adds a frame delta to the rolling window. Frames right after an upload (skip) and hitches are left out,
    so upload work can never make a 120 Hz screen look like 60 Hz. */
export function pushFrameDelta(list, ms, skip) {
  if (skip || !(ms > 0) || ms > 100) return list;
  const out = list.length >= FRAME_SAMPLES ? list.slice(1) : list.slice();
  out.push(ms);
  return out;
}
/** Median frame interval in ms, or null while there are too few samples. */
export function refreshMs(list) {
  if (!list || list.length < 6) return null;
  const s = list.slice().sort((a, b) => a - b);
  return s[s.length >> 1];
}

/** Rows uploaded per frame: 128 for 4096, 256 for 2048, two strips per frame on 60 Hz.
    refresh = null (not known yet) uploads one strip. */
export function stripRows(size, refresh) {
  const base = size >= 4096 ? 128 : size >= 2048 ? 256 : 0;
  if (!base) return size;
  return refresh != null && refresh > 12 ? base * 2 : base;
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

/* ---------- loading outcome and missing pictures ---------- */
/** loaded / failed counts of the 512 px pictures -> loader state. */
export function loaderOutcome(loaded, failed, n = N, maxMissing = MAX_MISSING) {
  if (failed > maxMissing) return 'fallback';
  if (loaded + failed < n) return 'loading';
  return 'ready';
}
/** Picture i if it is there, else the nearest earlier picture (whose middle holds i at 1/2^steps). */
export function ancestorFor(i, has, maxSteps = 3) {
  for (let a = 0; a <= maxSteps; a++) {
    const j = wrapIndex(i - a);
    if (has(j)) return { index: j, steps: a };
  }
  return null;
}

/* ---------- the loading plan (what to fetch, keep and let go) ---------- */
/**
 * pics[i] = { sizes: ready texture sizes, loading1024, failed1024, sharpJob: null | { size, downloading }, sharpFailed }
 * Returns { drop: [[i, size]], cancel: [i], start1024: i | null, startSharp: [[i, size]] }.
 */
export function planLoads({ k, dir, v, sharp, pics, sharpInFlight }) {
  const drop = [], cancel = [], startSharp = [];
  for (let i = 0; i < pics.length; i++) {
    const p = pics[i];
    for (const size of p.sizes) {
      if (size === 1024 && !keep1024(i, k)) drop.push([i, size]);
      else if (size >= 2048 && !keepSharp(i, k, size)) drop.push([i, size]);
    }
    const job = p.sharpJob;
    if (job && (abortSharp(i, k, dir) || !keepSharp(i, k, job.size))) cancel.push(i);
  }
  let start1024 = null;
  if (!pics.some((p) => p.loading1024)) {
    const i = wanted1024(k, dir).find((j) => !pics[j].loading1024 && pics[j].failed1024 < 2 && !pics[j].sizes.some((s) => s >= 1024));
    if (i !== undefined) start1024 = i;
  }
  if (sharp > 1024 && mayStartSharp(v)) {
    let inFlight = sharpInFlight - cancel.filter((i) => pics[i].sharpJob.downloading).length;
    for (const i of wantedSharp(k, dir)) {
      if (inFlight >= MAX_SHARP_DOWNLOADS) break;
      const p = pics[i];
      if ((p.sharpJob && !cancel.includes(i)) || p.sizes.some((s) => s >= sharp) || p.sharpFailed >= 2) continue;
      startSharp.push([i, sharp]);
      inFlight++;
    }
  }
  return { drop, cancel, start1024, startSharp };
}
