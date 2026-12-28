/* Unit tests for assets/js/dive-math.js (pure functions, no browser).
   Run on its own:  node tests/dive-math.test.mjs     (run.cjs also runs it first)
   Every number comes from docs/HERO-SPEC.md. */
import assert from 'node:assert/strict';
import * as M from '../assets/js/dive-math.js';
import { PICTURES, PROXY, ORIGIN, pictureUrl } from '../assets/js/dive-data.js';
let SH = {};
try { SH = await import('../assets/js/dive-shader.js'); } catch (e) { /* the shader test reports it */ }

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}
const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ` expected ${b}, got ${a}`);

console.log('\nDive math (Node unit tests)');

test('constants match the spec', () => {
  assert.equal(M.N, 24);
  assert.equal(PICTURES.length, 24);
  assert.equal(M.START_T, 4.1);
  assert.equal(M.DRIFT, 0.085);
  assert.equal(M.MAX_SPEED, 3.2);
  assert.equal(M.EDGE, 0.03);
});

test('wrapIndex wraps around the ring of 24 both ways', () => {
  assert.equal(M.wrapIndex(0), 0);
  assert.equal(M.wrapIndex(23), 23);
  assert.equal(M.wrapIndex(24), 0);
  assert.equal(M.wrapIndex(25), 1);
  assert.equal(M.wrapIndex(-1), 23);
  assert.equal(M.wrapIndex(-25), 23);
  assert.equal(M.wrapIndex(5, 4), 1);
});

test('splitT gives integer k and 0 <= f < 1, also for negative T', () => {
  assert.deepEqual(M.splitT(4.25), { k: 4, f: 0.25 });
  assert.deepEqual(M.splitT(0), { k: 0, f: 0 });
  const n = M.splitT(-0.25);
  assert.equal(n.k, -1); near(n.f, 0.75);
  const w = M.splitT(-33.5);
  assert.equal(w.k, -34); near(w.f, 0.5);
});

test('layerScale: picture k at 2^f, k+1 at half that, k+2 at a quarter', () => {
  near(M.layerScale(0, 0), 1);
  near(M.layerScale(0.5, 0), Math.SQRT2);
  near(M.layerScale(0.5, 1), Math.SQRT2 / 2);
  near(M.layerScale(1, 1), 1);
  near(M.layerScale(0.25, 2), Math.pow(2, 0.25) / 4);
});

test('smoothstep', () => {
  near(M.smoothstep(0, 1, -1), 0);
  near(M.smoothstep(0, 1, 2), 1);
  near(M.smoothstep(0, 1, 0.5), 0.5);
  near(M.smoothstep(0.72, 1, 0.86), 0.5);
});

test('edgeWidth: 3% soft edge on layers on top; the first one closes from f 0.72 to 1', () => {
  assert.equal(M.edgeWidth(0, 0.3), 0);
  near(M.edgeWidth(1, 0), 0.03);
  near(M.edgeWidth(1, 0.72), 0.03);
  near(M.edgeWidth(1, 0.86), 0.015);
  near(M.edgeWidth(1, 1), 0);
  near(M.edgeWidth(2, 0.99), 0.03);
  // handover: layer 1 at f -> 1 equals layer 0 at f = 0 (no edge); layer 2 at f -> 1 equals layer 1 at f = 0
  near(M.edgeWidth(1, 1), M.edgeWidth(0, 0));
  near(M.edgeWidth(2, 1), M.edgeWidth(1, 0));
});

test('dragging: 0.008 pictures/s per px, upward dives in', () => {
  assert.equal(M.dragPush(10), 0.08);
  near(M.dragPush(-10), -0.08);
});

test('push clamps speed to +-3.2 and remembers the direction of the last real push', () => {
  let s = M.initialMotion();
  assert.deepEqual(s, { v: 0.085, dir: 1 });
  s = M.push(s, 5);
  assert.equal(s.v, 3.2); assert.equal(s.dir, 1);
  s = M.push(s, -10);
  assert.equal(s.v, -3.2); assert.equal(s.dir, -1);
  s = M.push(s, 0);
  assert.equal(s.dir, -1, 'a zero push does not change direction');
});

test('stepMotion eases toward the drift: rate 1.6/s while faster, 0.8/s while slower', () => {
  let s = M.stepMotion({ v: 2.085, dir: 1 }, 1, {});
  near(s.v, 0.085 + 2 * Math.exp(-1.6), 1e-9, 'faster than drift');
  s = M.stepMotion({ v: -0.915, dir: 1 }, 1, {});
  near(s.v, 0.085 - 1 * Math.exp(-0.8), 1e-9, 'slower than drift (opposite way)');
  s = M.stepMotion({ v: 0, dir: 1 }, 0.5, {});
  near(s.v, 0.085 - 0.085 * Math.exp(-0.4), 1e-9, 'from rest');
  // drift keeps the direction of the last push: backing out keeps drifting out
  s = { v: -2, dir: -1 };
  for (let i = 0; i < 600; i++) s = M.stepMotion(s, 1 / 60, {});
  near(s.v, -0.085, 1e-3);
  // reduced motion / paused: no drift
  s = { v: 1, dir: 1 };
  for (let i = 0; i < 1200; i++) s = M.stepMotion(s, 1 / 60, { reduced: true });
  near(s.v, 0, 1e-4);
  assert.equal(M.stepMotion({ v: 0, dir: 1 }, 1, { paused: true }).v, 0);
  // a huge frame never overshoots
  s = M.stepMotion({ v: 3, dir: 1 }, 100, {});
  near(s.v, 0.085, 1e-9);
});

test('driftTarget', () => {
  assert.equal(M.driftTarget({ dir: 1 }, {}), 0.085);
  assert.equal(M.driftTarget({ dir: -1 }, {}), -0.085);
  assert.equal(M.driftTarget({ dir: 1 }, { reduced: true }), 0);
  assert.equal(M.driftTarget({ dir: 1 }, { paused: true }), 0);
});

test('focusIndex: the picture filling most of the screen = nearest in zoom (round T); next is the one after it', () => {
  // T = 4.1 -> PICTURES[4] (spec #5) "The Crown"; the Next card names PICTURES[5] "Infinity Pool"
  assert.equal(M.focusIndex(4.1), 4);
  assert.equal(PICTURES[M.focusIndex(4.1)].title, 'The Crown');
  assert.equal(PICTURES[M.nextIndex(4.1)].title, 'Infinity Pool');
  assert.equal(M.focusIndex(4.49), 4);
  assert.equal(M.focusIndex(4.5), 5, 'from f = 0.5 picture k+1 is at least 0.71 of the cover size');
  assert.equal(M.focusIndex(23.95), 0, 'wraps');
  assert.equal(M.nextIndex(23.95), 1);
  assert.equal(M.focusIndex(-0.9), 23);
  assert.equal(M.focusIndex(-0.01), 0);
});

test('heightAt eases smoothly between two pictures', () => {
  const h = PICTURES.map((p) => p.height);
  assert.equal(M.heightAt(4, h), 234);
  assert.equal(M.heightAt(3, h), 150);
  near(M.heightAt(3.5, h), 192);
  assert.ok(M.heightAt(3.1, h) < 150 + 0.1 * 84, 'eases in (smoothstep)');
  near(M.heightAt(23.5, h), 3, 1e-9, 'wraps to picture 0');
  near(M.heightAt(-0.5, h), 3);
  near(M.heightAt(4.1, h), 234 - 22 * M.smoothstep(0, 1, 0.1), 1e-9);
});

test('capDpr: max 2, lowered in quarter steps while the canvas exceeds 9.5 MP', () => {
  assert.equal(M.capDpr(1, 1440, 900), 1);
  assert.equal(M.capDpr(3, 390, 844), 2);
  assert.equal(M.capDpr(2, 1920, 1080), 2);    // 8.29 MP
  assert.equal(M.capDpr(2, 2560, 1440), 1.5);  // 14.7 -> 11.3 -> 8.3 MP
  assert.equal(M.capDpr(1.25, 1280, 720), 1.25);
  assert.equal(M.capDpr(2, 5120, 2880), 0.75); // 14.7 MP at 1, 8.3 at .75
  assert.ok(M.capDpr(2, 20000, 20000) >= 0.25);
});

test('sharpSize: 4096 above 1100 device px on a non-phone, 2048 above 560, else 1024', () => {
  assert.equal(M.sharpSize(1440, false), 4096);
  assert.equal(M.sharpSize(1101, false), 4096);
  assert.equal(M.sharpSize(1100, false), 2048);
  assert.equal(M.sharpSize(1170, true), 2048);
  assert.equal(M.sharpSize(561, true), 2048);
  assert.equal(M.sharpSize(560, false), 1024);
});

test('ringDelta is the signed shortest way round the ring', () => {
  assert.equal(M.ringDelta(5, 4), 1);
  assert.equal(M.ringDelta(0, 23), 1);
  assert.equal(M.ringDelta(23, 0), -1);
  assert.equal(M.ringDelta(15, 4), 11);
  assert.equal(M.ringDelta(17, 4), -11);
});

test('wanted1024: nine ahead and five behind in the direction of travel, nearest first', () => {
  const a = M.wanted1024(4, 1);
  assert.equal(a.length, 15);
  assert.equal(a[0], 4);
  assert.deepEqual(new Set(a), new Set([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => M.wrapIndex(i))));
  for (let i = 1; i < a.length; i++) assert.ok(Math.abs(M.ringDelta(a[i], 4)) >= Math.abs(M.ringDelta(a[i - 1], 4)));
  const b = M.wanted1024(0, -1);
  assert.ok(b.includes(15) && b.includes(5) && !b.includes(6) && !b.includes(14));
  assert.ok(PICTURES.every((_, i) => M.keep1024(i, 4)), 'kept up to 13 away: on a ring of 24 that is every picture');
});

test('wantedSharp: on screen, next three in direction of travel, one behind; release & abort rules', () => {
  assert.deepEqual(M.wantedSharp(4, 1), [4, 5, 6, 7, 3]);
  assert.deepEqual(M.wantedSharp(0, -1), [0, 23, 22, 21, 1]);
  assert.ok(M.keepSharp(7, 4, 4096) && !M.keepSharp(8, 4, 4096));
  assert.ok(M.keepSharp(10, 4, 2048) && !M.keepSharp(11, 4, 2048));
  assert.ok(M.keepSharp(1, 4, 4096) && !M.keepSharp(0, 4, 4096));
  assert.ok(!M.abortSharp(0, 4, 1), '4 behind is kept');
  assert.ok(M.abortSharp(23, 4, 1), '5 behind is let go');
  assert.ok(!M.abortSharp(9, 4, 1), 'ahead is never let go');
  assert.ok(M.abortSharp(9, 4, -1), 'behind when backing out');
  assert.ok(M.mayStartSharp(1.4) && M.mayStartSharp(-1.4) && !M.mayStartSharp(1.41) && !M.mayStartSharp(-3));
  assert.equal(M.MAX_SHARP_DOWNLOADS, 3);
});

test('stripRows: 128 rows/frame for 4096, 256 for 2048, two strips per frame on 60 Hz', () => {
  assert.equal(M.stripRows(4096, 1000 / 120), 128);
  assert.equal(M.stripRows(4096, 1000 / 60), 256);
  assert.equal(M.stripRows(2048, 1000 / 120), 256);
  assert.equal(M.stripRows(2048, 1000 / 60), 512);
  assert.equal(M.stripRows(1024, 1000 / 60), 1024, 'small pictures go up at once');
});

test('lodFor: mip level from on-screen size with bias -0.5', () => {
  near(M.lodFor(1024, 1024), 0);
  near(M.lodFor(1024, 256), 1.5);
  near(M.lodFor(512, 2000), 0);
});

test('sharpenStrength: 0 up to 0.7 screen px per texel, rising to a max of 1.4', () => {
  assert.equal(M.sharpenStrength(0.5), 0);
  assert.equal(M.sharpenStrength(0.7), 0);
  assert.ok(M.sharpenStrength(1.2) > 0 && M.sharpenStrength(1.2) < 1.4);
  assert.equal(M.sharpenStrength(4), 1.4);
});

test('fadeAlpha: a better version fades in over 0.45 s', () => {
  assert.equal(M.FADE_IN, 0.45);
  assert.equal(M.fadeAlpha(0), 0);
  near(M.fadeAlpha(0.225), 0.5);
  assert.equal(M.fadeAlpha(1), 1);
});

/* ---------- fix round 1 ---------- */
test('refresh estimate: median of recent frame deltas, ignoring upload frames and hitches; unknown -> one strip', () => {
  assert.equal(M.refreshMs([]), null);
  let d = [];
  for (let i = 0; i < 4; i++) d = M.pushFrameDelta(d, 8.33, false);
  assert.equal(M.refreshMs(d), null, 'too few samples');
  assert.equal(M.stripRows(4096, M.refreshMs(d)), 128, 'unknown refresh: one strip');
  assert.equal(M.stripRows(2048, null), 256);
  // 120 Hz with heavy upload frames mixed in: those are skipped, so it never thinks it is 60 Hz
  for (let i = 0; i < 40; i++) d = M.pushFrameDelta(d, i % 2 ? 8.33 : 19, i % 2 === 0);
  near(M.refreshMs(d), 8.33, 1e-9);
  assert.equal(M.stripRows(4096, M.refreshMs(d)), 128);
  assert.ok(d.length <= M.FRAME_SAMPLES);
  // even unflagged occasional long frames do not move the median
  let e = [];
  for (let i = 0; i < 30; i++) e = M.pushFrameDelta(e, i % 4 === 0 ? 25 : 8.33, false);
  near(M.refreshMs(e), 8.33, 1e-9);
  // 60 Hz -> two strips per frame
  let s = [];
  for (let i = 0; i < 30; i++) s = M.pushFrameDelta(s, 16.7, false);
  assert.equal(M.stripRows(4096, M.refreshMs(s)), 256);
  // tab hitches are ignored
  assert.equal(M.pushFrameDelta([], 500, false).length, 0);
});

test('loader outcome: tolerates up to 3 missing pictures; fallback only if the loader cannot complete', () => {
  assert.equal(M.loaderOutcome(21, 0), 'loading');
  assert.equal(M.loaderOutcome(24, 0), 'ready');
  assert.equal(M.loaderOutcome(22, 2), 'ready');
  assert.equal(M.loaderOutcome(21, 3), 'ready');
  assert.equal(M.loaderOutcome(19, 4), 'fallback', 'more than three lost: give up at once');
  assert.deepEqual(M.RETRY_DELAYS, [500, 1500, 3000]);
  assert.ok(M.RETRY_DELAYS.reduce((a, b) => a + b) < 6000, 'retries finish inside the 6 s loader budget');
});

test('ancestorFor: a missing picture is drawn from the middle of the nearest earlier one', () => {
  const has = (i) => i !== 5 && i !== 6;
  assert.deepEqual(M.ancestorFor(4, has), { index: 4, steps: 0 });
  assert.deepEqual(M.ancestorFor(5, has), { index: 4, steps: 1 });
  assert.deepEqual(M.ancestorFor(6, has), { index: 4, steps: 2 });
  assert.deepEqual(M.ancestorFor(0, (i) => i === 22), { index: 22, steps: 2 }, 'wraps');
  assert.equal(M.ancestorFor(0, () => false), null);
});

test('the villa run and its valley approach are gone; the Kaze lounge and the water factory sit between Primary Suite and The Jetty', () => {
  for (const t of ['The Valley', 'The Hills', 'Hilltop Estate', 'The Villa', 'Front Door', 'Entrance Hall',
    'Courtyard Door', 'The Courtyard', 'The Loggia', 'Garden Salon', 'Garden Doors', 'Terraced Garden'])
    assert.ok(!PICTURES.some((p) => p.title === t), t + ' removed');
  const titles = PICTURES.map((p) => p.title);
  const h = titles.indexOf('Primary Suite');
  assert.deepEqual(titles.slice(h, h + 6), ['Primary Suite', 'The Balcony', 'Kaze', 'Pure Spring', 'Bottling Hall', 'The Jetty']);
  assert.deepEqual(titles.slice(0, 5), ['Open Water', 'The Bay', 'The Waterfront', 'The Tower', 'The Crown'], 'skyscraper frames kept');
  const url = pictureUrl(PICTURES[h + 2].file, 1024);
  assert.ok(url.startsWith(PROXY + encodeURIComponent('https://d2ol7oe51mr4n9.cloudfront.net/')), 'full-URL files go through the image proxy as they are');
  assert.ok(pictureUrl(PICTURES[0].file, 512).startsWith(PROXY + encodeURIComponent(ORIGIN)), 'older files keep their origin');
});

const emptyPics = () => PICTURES.map(() => ({ sizes: [512], loading1024: false, failed1024: 0, sharpJob: null, sharpFailed: 0 }));
test('planLoads: 1024 one at a time, nearest first in the direction of travel', () => {
  const pics = emptyPics();
  let p = M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 1024, pics, sharpInFlight: 0 });
  assert.equal(p.start1024, 4);
  pics[4].sizes.push(1024);
  assert.equal(M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 1024, pics, sharpInFlight: 0 }).start1024, 5);
  pics[5].loading1024 = true;
  assert.equal(M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 1024, pics, sharpInFlight: 0 }).start1024, null, 'one at a time');
  pics[5].loading1024 = false; pics[5].failed1024 = 2;
  assert.equal(M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 1024, pics, sharpInFlight: 0 }).start1024, 3, 'gives up on a twice-failed one');
  // backing out: behind is now ahead
  const q = emptyPics(); q[4].sizes.push(1024);
  assert.equal(M.planLoads({ k: 4, dir: -1, v: -1, sharp: 1024, pics: q, sharpInFlight: 0 }).start1024, 3);
});

test('planLoads: 1024s kept (13 away covers the ring of 24); sharp released beyond 3 (6 for 2048) even when sharp size is now 1024', () => {
  const pics = emptyPics();
  pics[18].sizes.push(1024); pics[17].sizes.push(1024);
  pics[8].sizes.push(4096); pics[7].sizes.push(4096); pics[11].sizes.push(2048); pics[10].sizes.push(2048);
  const p = M.planLoads({ k: 4, dir: 1, v: 0, sharp: 1024, pics, sharpInFlight: 0 });
  assert.deepEqual(p.drop.map(String).sort(), [[8, 4096], [11, 2048]].map(String).sort());
  assert.deepEqual(p.startSharp, [], 'no sharp downloads at sharp size 1024');
});

test('planLoads: sharp set, at most 3 downloads, speed gate, abort > 4 behind', () => {
  const pics = emptyPics();
  let p = M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 4096, pics, sharpInFlight: 0 });
  assert.deepEqual(p.startSharp, [[4, 4096], [5, 4096], [6, 4096]]);
  p = M.planLoads({ k: 4, dir: 1, v: 0.085, sharp: 4096, pics, sharpInFlight: 2 });
  assert.deepEqual(p.startSharp, [[4, 4096]]);
  assert.deepEqual(M.planLoads({ k: 4, dir: 1, v: 1.5, sharp: 4096, pics, sharpInFlight: 0 }).startSharp, [], 'too fast');
  assert.deepEqual(M.planLoads({ k: 4, dir: 1, v: -1.41, sharp: 2048, pics, sharpInFlight: 0 }).startSharp, [], 'too fast backwards');
  // already sharp / in flight / failed twice are skipped
  pics[4].sizes.push(4096); pics[5].sharpJob = { size: 4096, downloading: true }; pics[6].sharpFailed = 2;
  p = M.planLoads({ k: 4, dir: 1, v: 0, sharp: 4096, pics, sharpInFlight: 1 });
  assert.deepEqual(p.startSharp, [[7, 4096], [3, 4096]]);
  // jobs: > 4 behind are aborted, > 3 away released
  const q = emptyPics();
  q[23].sharpJob = { size: 4096, downloading: true }; // 5 behind
  q[8].sharpJob = { size: 4096, downloading: false };  // 4 ahead, beyond keep
  q[9].sharpJob = { size: 2048, downloading: true };   // 5 ahead, kept for 2048
  q[0].sharpJob = { size: 2048, downloading: true };   // 4 behind: kept
  p = M.planLoads({ k: 4, dir: 1, v: 0, sharp: 4096, pics: q, sharpInFlight: 3 });
  assert.deepEqual(p.cancel.sort((a, b) => a - b), [8, 23]);
  assert.equal(p.startSharp.length, 1, 'cancelling a download frees a slot');
});

test('scrolling the runway from the opening picture lands past Kaze, in Pure Spring, at the end', () => {
  const runway = 2880;
  let T = M.START_T, y = 0; const seen = new Set();
  while (y < runway) { const dy = Math.min(120, runway - y); y += dy; T += M.scrollDive(T, dy, y, runway); seen.add(M.focusIndex(T)); }
  near(T, M.SCROLL_END_T);
  assert.ok(seen.has(17), 'Kaze'); assert.ok(seen.has(18), 'Pure Spring');
});

test('scroll steps stay even wherever the drift has taken the loop', () => {
  const runway = 2880, cap = 100 * M.N / runway + 1e-9;
  for (let T = 0; T < M.N; T += 0.25) for (const y of [100, 1500, 2800, 2880]) {
    const step = M.scrollDive(T, 100, y, runway);
    assert.ok(step >= 0 && step <= cap, `T ${T} y ${y} step ${step}`);
  }
});

test('scrolling back to the top always returns to the opening picture', () => {
  const runway = 2880;
  for (const start of [M.SCROLL_END_T, 18.9, 12, 7.3]) {
    let T = start, y = start === 7.3 ? 700 : runway;
    while (y > 0) { const dy = -Math.min(120, y); y += dy; T += M.scrollDive(T, dy, y, runway); }
    near(T, M.START_T);
  }
});

test('the whole runway is handed out in about a second, so quick scrolling still passes Kaze', () => {
  let left = M.SCROLL_END_T - M.START_T, t = 0;
  while (left > 1.2) { left -= M.glideStep(left, 1 / 60); t += 1 / 60; }
  assert.ok(t < 1.3, t + ' s to reach Kaze');
});

test('scrolling back up reverses; scrolling below the runway does nothing', () => {
  assert.ok(M.scrollDive(10, -100, 1000, 2880) < 0);
  assert.equal(M.scrollDive(10, 100, 3500, 2880), 0);
  assert.equal(M.scrollDive(10, -100, 3500, 2880), 0);
  assert.equal(M.scrollDive(10, 100, 100, 0), 0);
});

test('glide hands out the whole scroll step smoothly, never faster than the cap', () => {
  let left = 5, moved = 0;
  for (let i = 0; i < 600; i++) { const g = M.glideStep(left, 1 / 60); assert.ok(Math.abs(g) <= M.GLIDE_MAX / 60 + 1e-9); left -= g; moved += g; }
  near(moved, 5, 0.01);
  assert.ok(M.glideStep(-1, 1 / 60) < 0);
});

test('shader numbers come from dive-math (single source)', () => {
  assert.equal(M.glsl(1), '1.0');
  assert.equal(M.glsl(0.7), '0.7');
  assert.equal(M.glsl(-0.5), '-0.5');
  assert.equal(M.SHARPEN_FROM, 0.7); assert.equal(M.SHARPEN_MAX, 1.4); assert.equal(M.LOD_BIAS, -0.5);
  near(M.lodFor(1024, 256), Math.log2(4) + M.LOD_BIAS);
});

test('fragment shader is built from the dive-math constants', () => {
  const F = SH.FRAG || '';
  assert.ok(F.startsWith('#version 300 es'), 'dive-shader.js exports FRAG');
  const g = M.glsl;
  assert.ok(F.includes(`log2(texPx / side) + (${g(M.LOD_BIAS)})`), 'lod bias');
  assert.ok(F.includes(`(side / texPx - ${g(M.SHARPEN_FROM)}) * ${g(M.SHARPEN_GAIN)}, 0.0, ${g(M.SHARPEN_MAX)}`), 'firming ramp');
  assert.ok(F.includes(`(${g(M.WATER_AMP_PX)} / side)`), 'water amplitude');
  assert.ok(F.includes(`smoothstep(0.0, ${g(M.EDGE)}, inner)`), 'water dies away over the soft edge');
  assert.ok(SH.VERT && SH.VERT.startsWith('#version 300 es'));
});

console.log(`\n${passed} passed, ${failed} failed (dive-math)\n`);
if (failed) process.exitCode = 1;
