/* Unit tests for assets/js/dive-math.js (pure functions, no browser).
   Run on its own:  node tests/dive-math.test.mjs     (run.cjs also runs it first)
   Every number comes from docs/HERO-SPEC.md. */
import assert from 'node:assert/strict';
import * as M from '../assets/js/dive-math.js';
import { PICTURES, CHAPTERS } from '../assets/js/dive-data.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}
const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ` expected ${b}, got ${a}`);

console.log('\nDive math (Node unit tests)');

test('constants match the spec', () => {
  assert.equal(M.N, 33);
  assert.equal(PICTURES.length, 33);
  assert.equal(M.START_T, 4.1);
  assert.equal(M.DRIFT, 0.085);
  assert.equal(M.MAX_SPEED, 3.2);
  assert.equal(M.EDGE, 0.03);
});

test('wrapIndex wraps around the ring of 33 both ways', () => {
  assert.equal(M.wrapIndex(0), 0);
  assert.equal(M.wrapIndex(32), 32);
  assert.equal(M.wrapIndex(33), 0);
  assert.equal(M.wrapIndex(34), 1);
  assert.equal(M.wrapIndex(-1), 32);
  assert.equal(M.wrapIndex(-34), 32);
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

test('wheel delta normalisation: px kept, lines x40, pages x page height', () => {
  assert.equal(M.normalizeWheel(100, 0, 900), 100);
  assert.equal(M.normalizeWheel(3, 1, 900), 120);
  assert.equal(M.normalizeWheel(-1, 2, 900), -900);
});

test('wheelPush: clamp(deltaY, -240, 240) x 0.0022 pictures/s', () => {
  near(M.wheelPush(100), 0.22);
  near(M.wheelPush(1000), 240 * 0.0022);
  near(M.wheelPush(-1000), -240 * 0.0022);
  assert.equal(M.dragPush(10), 0.08); // 10 px upward
  near(M.dragPush(-10), -0.08);
  assert.equal(M.KEY_PUSH, 0.9);
  assert.equal(M.CARD_PUSH, 1.5);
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
  assert.equal(M.focusIndex(32.95), 0, 'wraps');
  assert.equal(M.nextIndex(32.95), 1);
  assert.equal(M.focusIndex(-0.9), 32);
  assert.equal(M.focusIndex(-0.01), 0);
});

test('chapterIndex maps 0-based pictures to the 1-based chapter ranges', () => {
  assert.equal(M.chapterIndex(0, CHAPTERS), 0);
  assert.equal(M.chapterIndex(4, CHAPTERS), 0);
  assert.equal(M.chapterIndex(16, CHAPTERS), 0);  // picture #17
  assert.equal(M.chapterIndex(17, CHAPTERS), 1);  // picture #18
  assert.equal(M.chapterIndex(20, CHAPTERS), 1);  // #21 The Villa
  assert.equal(M.chapterIndex(21, CHAPTERS), 2);
  assert.equal(M.chapterIndex(27, CHAPTERS), 2);
  assert.equal(M.chapterIndex(28, CHAPTERS), 3);
  assert.equal(M.chapterIndex(32, CHAPTERS), 3);
  assert.equal(CHAPTERS[M.chapterIndex(4, CHAPTERS)].label, '01 · The City');
});

test('heightAt eases smoothly between two pictures', () => {
  const h = PICTURES.map((p) => p.height);
  assert.equal(M.heightAt(4, h), 234);
  assert.equal(M.heightAt(3, h), 150);
  near(M.heightAt(3.5, h), 192);
  assert.ok(M.heightAt(3.1, h) < 150 + 0.1 * 84, 'eases in (smoothstep)');
  near(M.heightAt(32.5, h), 3, 1e-9, 'wraps to picture 0');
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
  assert.equal(M.ringDelta(0, 32), 1);
  assert.equal(M.ringDelta(32, 0), -1);
  assert.equal(M.ringDelta(20, 4), 16);
  assert.equal(M.ringDelta(21, 4), -16);
});

test('wanted1024: nine ahead and five behind in the direction of travel, nearest first', () => {
  const a = M.wanted1024(4, 1);
  assert.equal(a.length, 15);
  assert.equal(a[0], 4);
  assert.deepEqual(new Set(a), new Set([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => M.wrapIndex(i))));
  for (let i = 1; i < a.length; i++) assert.ok(Math.abs(M.ringDelta(a[i], 4)) >= Math.abs(M.ringDelta(a[i - 1], 4)));
  const b = M.wanted1024(0, -1);
  assert.ok(b.includes(24) && b.includes(5) && !b.includes(6) && !b.includes(23));
  assert.ok(M.keep1024(17, 4) && !M.keep1024(18, 4) && M.keep1024(24, 4) && !M.keep1024(23, 4));
});

test('wantedSharp: on screen, next three in direction of travel, one behind; release & abort rules', () => {
  assert.deepEqual(M.wantedSharp(4, 1), [4, 5, 6, 7, 3]);
  assert.deepEqual(M.wantedSharp(0, -1), [0, 32, 31, 30, 1]);
  assert.ok(M.keepSharp(7, 4, 4096) && !M.keepSharp(8, 4, 4096));
  assert.ok(M.keepSharp(10, 4, 2048) && !M.keepSharp(11, 4, 2048));
  assert.ok(M.keepSharp(1, 4, 4096) && !M.keepSharp(0, 4, 4096));
  assert.ok(!M.abortSharp(0, 4, 1), '4 behind is kept');
  assert.ok(M.abortSharp(32, 4, 1), '5 behind is let go');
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

console.log(`\n${passed} passed, ${failed} failed (dive-math)\n`);
if (failed) process.exitCode = 1;
