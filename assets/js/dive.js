/* ==========================================================================
   Sahan Group — Home hero: the endless zoom dive (docs/HERO-SPEC.md §2–§6)
   DOM, WebGL 2 and picture loading. The maths lives in dive-math.js (unit tested in Node).

   Indexing: PICTURES is 0-based; T = k + f draws PICTURES[k] full screen (enlarged 2^f), PICTURES[k+1] over its
   middle at half that size and PICTURES[k+2] at a quarter. T opens at 4.1 = PICTURES[4], spec picture #5
   "The Crown"; the spec's 1-based chapter ranges are mapped in dive-math.chapterIndex.

   Read-only test hook: the section carries data-state (loading | ready | fallback), data-t (T, a few times a
   second) and data-running (1 while the render loop runs). Nothing on window.
   ========================================================================== */
import { PICTURES, CHAPTERS, pictureUrl } from './dive-data.js?v=20261130';
import * as M from './dive-math.js?v=20261130';
import { VERT, FRAG } from './dive-shader.js?v=20261130';


function init(root) {
  const $ = (s) => root.querySelector(s);
  const canvas = $('.dive__canvas');
  const ui = {
    label: $('.dive__label'), labelText: $('.dive__label-text'), lines: [...root.querySelectorAll('.dive__line')],
    next: $('.dive__card--next'), thumb: $('.dive__next-thumb'), nextTitle: $('.dive__next-title'), nextLine: $('.dive__next-line'),
    heightNum: $('.dive__height-num'), ruler: $('.dive__ruler'), dot: $('.dive__ruler-dot'),
    loader: $('.dive__loader'), fill: $('.dive__loader-fill'), fallbackImg: $('.dive__fallback-img'),
  };
  const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedMQ.matches;
  reducedMQ.addEventListener('change', (e) => { reduced = e.matches; });
  const isPhone = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

  /* ---------- state ---------- */
  let T = M.START_T;
  let motion = reduced ? { v: 0, dir: 1 } : M.initialMotion();
  let paused = false;
  let inView = true;
  let live = false;            // all 512 px pictures are on the GPU: the dive runs
  let failed = false;          // pictures failed for good: static fallback stays
  let raf = 0, last = 0, lastT = 0, lastSched = 0;
  let deltas = [], uploadedLastFrame = false; // refresh estimate (median of recent frames, upload frames left out)
  const setState = (s) => { if (root.dataset.state !== s) root.dataset.state = s; };

  /* ---------- UI: chapter, next card, height ---------- */
  let shownChapter = 0, wantChapter = 0, chapterBusy = false;
  let shownNext = -1, nextTimer = 0;
  let hShown = PICTURES[4].height, hText = '';
  let rulerH = 0, lastDot = '';
  const heights = PICTURES.map((p) => p.height);
  const SLIDE = { duration: 800, easing: 'cubic-bezier(.77,0,.18,1)', fill: 'both' };

  function setChapterText(c) {
    ui.labelText.textContent = CHAPTERS[c].label;
    ui.lines.forEach((l, i) => { l.textContent = CHAPTERS[c].lines[i] || ''; });
    shownChapter = c;
  }
  function runChapter() {
    if (chapterBusy || wantChapter === shownChapter) return;
    const c = wantChapter;
    if (reduced || typeof Element.prototype.animate !== 'function') { setChapterText(c); return; }
    chapterBusy = true;
    const cancel = (el) => el.getAnimations().forEach((a) => a.cancel());
    ui.lines.forEach((l, i) => { cancel(l); l.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-110%)' }], { ...SLIDE, delay: i * 60 }); });
    cancel(ui.label);
    ui.label.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'both' });
    setTimeout(() => {
      setChapterText(c);
      ui.lines.forEach((l, i) => { cancel(l); l.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { ...SLIDE, delay: i * 60 }); });
      cancel(ui.label);
      ui.label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 150, easing: 'ease', fill: 'both' });
      setTimeout(() => { chapterBusy = false; runChapter(); }, 880);
    }, 820);
  }
  function showNext(i, quick) {
    shownNext = i;
    const p = PICTURES[i];
    const apply = () => {
      ui.thumb.src = pictureUrl(p.file, 512);
      ui.nextTitle.textContent = p.title;
      ui.nextLine.textContent = p.line;
      ui.next.setAttribute('aria-label', `Next: ${p.title}, ${p.line}. Dive on`);
      ui.next.classList.remove('is-swapping');
    };
    clearTimeout(nextTimer);
    if (quick || reduced) { apply(); return; }
    ui.next.classList.add('is-swapping');
    nextTimer = setTimeout(apply, 180);
  }
  function measure() { rulerH = ui.ruler.clientHeight; }

  function updateUI(dt, now) {
    const focus = M.focusIndex(T);
    const c = M.chapterIndex(focus, CHAPTERS);
    if (c !== wantChapter) { wantChapter = c; runChapter(); }
    const n = M.wrapIndex(focus + 1);
    if (n !== shownNext) showNext(n, false);
    const target = M.heightAt(T, heights);
    hShown += (target - hShown) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - hShown) < 0.01) hShown = target;
    const txt = String(Math.round(hShown));
    if (txt !== hText) { hText = txt; ui.heightNum.textContent = txt; }
    const dotY = rulerH ? (-M.clamp(hShown / 240, 0, 1) * (rulerH - 1)).toFixed(1) : '';
    if (dotY !== lastDot) { lastDot = dotY; ui.dot.style.transform = `translate3d(0, ${dotY}px, 0)`; }
    if (now - lastT > 250) { lastT = now; root.dataset.t = T.toFixed(3); }
  }

  /* ---------- WebGL ---------- */
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  } catch (e) { gl = null; }
  const prog = gl && buildProgram(gl);
  const U = {};
  let blank = null, readFb = null, drawFb = null;
  if (prog) {
    gl.useProgram(prog);
    for (const n of ['uA0', 'uB0', 'uA1', 'uB1', 'uA2', 'uB2', 'uSize0', 'uSize1', 'uSize2', 'uMix', 'uZoom', 'uWater0', 'uWater1', 'uWater2',
      'uRes', 'uCover', 'uF', 'uEdge1', 'uTime', 'uWaterOn']) U[n] = gl.getUniformLocation(prog, n);
    ['uA0', 'uB0', 'uA1', 'uB1', 'uA2', 'uB2'].forEach((n, i) => gl.uniform1i(U[n], i));
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([13, 20, 32, 255]));
    readFb = gl.createFramebuffer(); drawFb = gl.createFramebuffer();
    // Deliberately simple: a lost context ends the dive for this visit and leaves the static still
    // (webglcontextrestored is not handled; it would need every texture rebuilt).
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); live = false; giveUpForGood(); });
  }

  /* ---------- canvas size: DPR capped at 2, lowered in quarter steps under 9.5 MP ---------- */
  let cssW = 0, cssH = 0, dpr = 1, sharp = 2048;
  function resize() {
    cssW = canvas.clientWidth || innerWidth; cssH = canvas.clientHeight || innerHeight;
    dpr = M.capDpr(window.devicePixelRatio || 1, cssW, cssH);
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    sharp = M.sharpSize(w, isPhone);
    if (!live && sharp === 4096) poolTarget = M.POOL_4096; // pool is made while the loader is up
    measure();
  }
  let poolTarget = 0;
  resize();
  // Browser zoom or a move to another screen changes the DPR without resizing the canvas box.
  const watchDpr = () => {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', () => { resize(); watchDpr(); }, { once: true });
  };
  watchDpr();
  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); kick(); }).observe(canvas);
  else window.addEventListener('resize', () => { resize(); kick(); });

  /* ---------- textures ---------- */
  // pics[i].tiers: ready versions, best first after sorting; each { tex, w, h, levels, readyAt, size }
  const pics = PICTURES.map(() => ({ tiers: [], loading1024: false, sharpJob: null, failed1024: 0 }));
  const pool4096 = [];
  const smallQ = [], largeQ = [];

  const levelsFor = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1;
  function newTexture(w, h) {
    const tex = gl.createTexture();
    const levels = levelsFor(w, h);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, w, h, levels };
  }
  function freeTexture(t) {
    // 4096 textures are handed on to the next picture (the pool holds at most five, about 90 MB each)
    if (t.w === 4096 && t.h === 4096 && pool4096.length < M.POOL_4096) pool4096.push({ tex: t.tex, w: t.w, h: t.h, levels: t.levels });
    else gl.deleteTexture(t.tex);
  }
  function addTier(i, t, size) {
    t.size = size; t.readyAt = performance.now();
    const tiers = pics[i].tiers;
    const old = tiers.findIndex((x) => x.size === size);
    if (old >= 0) freeTexture(tiers.splice(old, 1)[0]);
    tiers.push(t);
    tiers.sort((a, b) => b.size - a.size);
  }
  function dropTier(i, size) {
    const tiers = pics[i].tiers;
    const at = tiers.findIndex((x) => x.size === size);
    if (at >= 0) freeTexture(tiers.splice(at, 1)[0]);
  }

  /* 512 / 1024 (and anything below 2048): one upload, mipmaps at once. */
  function uploadSmall(job) {
    const { bmp } = job;
    const t = newTexture(bmp.width, bmp.height);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, bmp.width, bmp.height, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    bmp.close && bmp.close();
    addTier(job.i, t, job.size);
    job.done && job.done();
  }
  /* 2048 / 4096: a strip of rows per frame, then the half-size level in four bands, then the rest in one frame. */
  function stepLarge(job) {
    const { bmp } = job;
    if (job.cancelled) { if (job.t) freeTexture(job.t); bmp.close && bmp.close(); return true; }
    if (!job.t) {
      const w = bmp.width, h = bmp.height;
      const pooled = w === 4096 && h === 4096 ? pool4096.pop() : null;
      job.t = pooled || newTexture(w, h);
      job.row = 0; job.band = 0;
      gl.bindTexture(gl.TEXTURE_2D, job.t.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
      if (!pooled) return false; // allocation alone is this frame's work
    }
    const t = job.t;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (job.row < t.h) {
      const rows = Math.min(M.stripRows(Math.max(t.w, t.h), M.refreshMs(deltas)), t.h - job.row);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, job.row);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, job.row, t.w, rows, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      job.row += rows;
      if (job.row >= t.h) bmp.close && bmp.close();
      return false;
    }
    if (job.band < 4) {
      const w1 = Math.max(1, t.w >> 1), h1 = Math.max(1, t.h >> 1);
      const s0 = Math.floor((job.band * t.h) / 4), s1 = Math.floor(((job.band + 1) * t.h) / 4);
      const d0 = Math.floor((job.band * h1) / 4), d1 = Math.floor(((job.band + 1) * h1) / 4);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, readFb);
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawFb);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 1);
      gl.blitFramebuffer(0, s0, t.w, s1, 0, d0, w1, d1, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      job.band++;
      return false;
    }
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, t.levels - 1);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    addTier(job.i, t, job.size); // shown only once complete
    job.done && job.done();
    return true;
  }
  function enqueue(job) {
    if (job.bmp.width >= 2048 || job.bmp.height >= 2048) largeQ.push(job); else smallQ.push(job);
    kick();
  }
  /** One frame's share of GPU uploads. Returns true when it did any work. */
  function pump() {
    let worked = false;
    let n = live ? 1 : 4;
    while (n-- > 0 && smallQ.length) { uploadSmall(smallQ.shift()); worked = true; }
    if (largeQ.length) { worked = true; if (stepLarge(largeQ[0])) largeQ.shift(); }
    if (!live && pool4096.length < poolTarget && !largeQ.length) {
      pool4096.push(newTexture(4096, 4096)); // created while the loader is up, handed on from picture to picture
      worked = true;
    }
    return worked;
  }
  /** Close every decoded picture still waiting for upload (the dive has given up). */
  function drainQueues() {
    for (const job of [...smallQ, ...largeQ]) { job.cancelled = true; if (job.bmp && job.bmp.close) job.bmp.close(); }
    smallQ.length = 0; largeQ.length = 0;
  }

  /* ---------- downloads ---------- */
  async function fetchBitmap(url, signal) {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    return createImageBitmap(blob, { premultiplyAlpha: 'none' });
  }

  let got512 = 0, ready512 = 0, lost512 = 0;
  const missing = new Set();
  function progress() {
    const p = got512 / PICTURES.length;
    ui.fill.style.setProperty('--p', p.toFixed(3));
    ui.loader.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  }
  function load512() {
    const order = PICTURES.map((_, i) => i).sort((a, b) => Math.abs(M.ringDelta(a, 4)) - Math.abs(M.ringDelta(b, 4)));
    for (const i of order) {
      const url = pictureUrl(PICTURES[i].file, 512);
      const attempt = (n) => fetchBitmap(url).then((bmp) => {
        if (failed) { bmp.close && bmp.close(); return; }
        got512++; progress();
        enqueue({ i, size: 512, bmp, done: () => { ready512++; settle(); } });
      }, () => {
        if (failed) return;
        if (n < M.RETRY_DELAYS.length) { setTimeout(() => attempt(n + 1), M.RETRY_DELAYS[n]); return; }
        lost512++; missing.add(i); settle(); // drawn from the picture before it (see bindLayer)
      });
      attempt(0);
    }
  }

  function settle() {
    const o = M.loaderOutcome(ready512, lost512);
    if (o === 'ready') goLive();
    else if (o === 'fallback') giveUpForGood();
  }

  function start1024(i) {
    const p = pics[i];
    p.loading1024 = true;
    fetchBitmap(pictureUrl(PICTURES[i].file, 1024)).then((bmp) => {
      if (!M.keep1024(i, M.wrapIndex(Math.floor(T)))) { bmp.close && bmp.close(); p.loading1024 = false; return; }
      enqueue({ i, size: 1024, bmp, done: () => { p.loading1024 = false; } });
    }, () => { p.loading1024 = false; p.failed1024++; });
  }
  let sharpInFlight = 0;
  function startSharp(i, size) {
    const p = pics[i];
    const ctrl = new AbortController();
    const job = { i, size, ctrl, bmp: null, cancelled: false, downloading: true };
    p.sharpJob = job; sharpInFlight++;
    fetchBitmap(pictureUrl(PICTURES[i].file, size), ctrl.signal).then((bmp) => {
      job.downloading = false; sharpInFlight--;
      if (job.cancelled) { bmp.close && bmp.close(); return; }
      job.bmp = bmp;
      job.done = () => { if (p.sharpJob === job) p.sharpJob = null; };
      enqueue(job);
    }, () => {
      if (job.downloading) { job.downloading = false; sharpInFlight--; }
      if (p.sharpJob === job) p.sharpJob = null;
      if (!job.cancelled) p.sharpFailed = (p.sharpFailed || 0) + 1;
    });
  }
  function cancelSharp(i) {
    const job = pics[i].sharpJob;
    if (!job) return;
    job.cancelled = true;
    pics[i].sharpJob = null;
    if (job.downloading) job.ctrl.abort();
    // a job at the head of the large queue frees itself on its next step
    const at = largeQ.indexOf(job);
    if (at > 0) { largeQ.splice(at, 1); if (job.t) freeTexture(job.t); job.bmp && job.bmp.close && job.bmp.close(); }
    const sq = smallQ.indexOf(job);
    if (sq >= 0) { smallQ.splice(sq, 1); job.bmp && job.bmp.close && job.bmp.close(); }
  }

  /* Which better versions to fetch, keep or let go (a few times a second); the plan is dive-math.planLoads.
     k = floor(T): the sets around it also cover picture k+1, which fills the screen once f > 0.5. */
  function schedule() {
    const plan = M.planLoads({
      k: M.wrapIndex(Math.floor(T)), dir: motion.dir, v: motion.v, sharp, sharpInFlight,
      pics: pics.map((p) => ({ sizes: p.tiers.map((t) => t.size), loading1024: p.loading1024, failed1024: p.failed1024,
        sharpJob: p.sharpJob && { size: p.sharpJob.size, downloading: p.sharpJob.downloading }, sharpFailed: p.sharpFailed || 0 })),
    });
    for (const [i, size] of plan.drop) dropTier(i, size);
    for (const i of plan.cancel) cancelSharp(i);
    if (plan.start1024 !== null && !missing.has(plan.start1024)) start1024(plan.start1024);
    for (const [i, size] of plan.startSharp) if (!missing.has(i)) startSharp(i, size);
  }

  /* ---------- drawing ---------- */
  const SIZES = [new Float32Array(4), new Float32Array(4), new Float32Array(4)];
  const MIX = new Float32Array(3), ZOOM = new Float32Array(3);
  const hasPic = (i) => pics[i].tiers.length > 0;
  function bindLayer(j, want, now) {
    // a picture that never arrived is drawn from the middle of the nearest earlier one, which holds it
    const anc = M.ancestorFor(want, hasPic);
    const i = anc ? anc.index : want;
    ZOOM[j] = anc ? Math.pow(0.5, anc.steps) : 1;
    const tiers = pics[i].tiers;
    let A = tiers[0], B = tiers[0], m = 0;
    if (A) {
      const a = M.fadeAlpha((now - A.readyAt) / 1000);
      if (a < 1 && tiers[1]) { A = tiers[1]; m = a; } else { m = 0; }
    }
    gl.activeTexture(gl.TEXTURE0 + 2 * j);
    gl.bindTexture(gl.TEXTURE_2D, A ? A.tex : blank);
    gl.activeTexture(gl.TEXTURE0 + 2 * j + 1);
    gl.bindTexture(gl.TEXTURE_2D, B ? B.tex : blank);
    const s = SIZES[j];
    s[0] = A ? A.w : 1; s[1] = A ? A.h : 1; s[2] = B ? B.w : 1; s[3] = B ? B.h : 1;
    MIX[j] = m;
    const w = ZOOM[j] === 1 && PICTURES[i].water;
    if (w) gl.uniform4f(U['uWater' + j], w.top, w.half, w.widen, 1); else gl.uniform4f(U['uWater' + j], 0, 0, 0, 0);
    return m > 0 && m < 1;
  }
  function draw(now) {
    const { k, f } = M.splitT(T);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    let fading = false;
    for (let j = 0; j < 3; j++) fading = bindLayer(j, M.wrapIndex(k + j), now) || fading;
    gl.uniform4fv(U.uSize0, SIZES[0]); gl.uniform4fv(U.uSize1, SIZES[1]); gl.uniform4fv(U.uSize2, SIZES[2]);
    gl.uniform3fv(U.uMix, MIX);
    gl.uniform3fv(U.uZoom, ZOOM);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uCover, Math.max(canvas.width, canvas.height));
    gl.uniform1f(U.uF, f);
    gl.uniform1f(U.uEdge1, M.edgeWidth(1, f));
    gl.uniform1f(U.uTime, (now / 1000) % 1000);
    gl.uniform1f(U.uWaterOn, reduced ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return fading;
  }

  /* ---------- the loop (paused while the hero is off screen) ---------- */
  function frame(now) {
    raf = 0;
    const dtMs = last ? now - last : 16.7;
    if (last) deltas = M.pushFrameDelta(deltas, dtMs, uploadedLastFrame);
    last = now;
    const dt = Math.min(0.25, dtMs / 1000); // a long hitch never jumps the dive
    if (live) {
      motion = M.stepMotion(motion, dt, { reduced, paused });
      T = ((T + motion.v * dt) % M.N + M.N) % M.N;
    }
    uploadedLastFrame = pump();
    if (live && now - lastSched > 120) { lastSched = now; schedule(); }
    if (live) draw(now);
    updateUI(dt, now);
    if (running) raf = requestAnimationFrame(frame);
  }
  let running = false;
  function start() {
    if (running || failed || !prog) return;
    running = true; last = 0; root.dataset.running = '1';
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false; root.dataset.running = '0';
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function kick() { if (inView && !running && !failed && prog) start(); }

  /* ---------- states ---------- */
  function goLive() {
    if (failed) return;
    live = true;
    clearTimeout(giveUp);
    setState('ready');
    kick();
  }
  /** Pictures failed for good (or the GL context was lost): keep the still, stop, free what waits. */
  function giveUpForGood() {
    if (failed) return;
    failed = true;
    clearTimeout(giveUp);
    stop();
    drainQueues();
    goFallback();
  }
  function goFallback() {
    if (root.dataset.state === 'fallback') return;
    setState('fallback');
    const img = ui.fallbackImg;
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    img.src = pictureUrl(PICTURES[4].file, 1024);
    img.hidden = false;
  }
  // The loader never stays more than ~6 s: show the still and keep loading behind it.
  const giveUp = setTimeout(() => { if (!live) goFallback(); }, 5000);

  /* ---------- input: wheel, drag, keys, card ---------- */
  const touched = () => root.classList.add('is-touched');
  const nudge = (amount) => { motion = M.push(motion, amount); };
  window.addEventListener('wheel', (e) => {
    if (!inView || !live) return;
    nudge(M.wheelPush(M.normalizeWheel(e.deltaY, e.deltaMode, innerHeight)));
    touched();
  }, { passive: true }); // never cancelled: the page scrolls on as well
  window.addEventListener('scroll', touched, { passive: true, once: true });

  let dragY = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragY === null) return;
    const dy = dragY - e.clientY; dragY = e.clientY;
    if (live && dy) { nudge(M.dragPush(dy)); touched(); }
  });
  const endDrag = () => { dragY = null; canvas.classList.remove('is-dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  let touchY = null;
  canvas.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (touchY === null) return;
    const y = e.touches[0].clientY, dy = touchY - y; touchY = y;
    if (live && dy) { nudge(M.dragPush(dy)); touched(); }
  }, { passive: true });
  canvas.addEventListener('touchend', () => { touchY = null; }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!inView || !live || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog[open]')) return;
    switch (e.key) {
      case 'ArrowDown': case 'PageDown': nudge(M.KEY_PUSH); touched(); break;
      case 'ArrowUp': case 'PageUp': nudge(-M.KEY_PUSH); touched(); break;
      case ' ': case 'Spacebar':
        if (t && t.closest('button, a[href], summary, [role="button"]')) return;
        e.preventDefault();
        paused = !paused; touched();
        break;
      default:
    }
  });
  ui.next.addEventListener('click', () => { if (live) nudge(M.CARD_PUSH); });

  /* ---------- in view? ---------- */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (inView) kick(); else stop();
    }).observe(root);
  }

  /* ---------- go ---------- */
  showNext(M.nextIndex(T), true);
  updateUI(0, performance.now());
  if (!prog) { failed = true; goFallback(); return; }
  load512();
  start();
}

function buildProgram(gl) {
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('dive shader:', gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('dive program:', gl.getProgramInfoLog(p)); return null; }
  return p;
}

const hero = document.querySelector('.dive');
if (hero) init(hero);
