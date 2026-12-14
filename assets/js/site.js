/* ==========================================================================
   Sahan Group — shared site behaviour (every page)
   Header state, phone menu sheet, scroll reveals and gentle parallax.
   All motion stays off when the visitor prefers reduced motion.
   ========================================================================== */

const motionOK = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- header turns solid once the hero has scrolled away ---------- */
function initHeader() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const hero = document.querySelector('.dive, .eng-hero, .page-intro');
  if (!hero || !('IntersectionObserver' in window)) { header.classList.add('is-solid'); return; }
  const io = new IntersectionObserver(([e]) => header.classList.toggle('is-solid', !e.isIntersecting),
    { rootMargin: `-${header.offsetHeight * 2}px 0px 0px 0px` });
  io.observe(hero);
}

/* ---------- phone menu: a modal <dialog> sheet ---------- */
function initMenu() {
  const btn = document.querySelector('.menu-toggle');
  const sheet = btn && document.getElementById(btn.getAttribute('aria-controls'));
  if (!sheet || typeof sheet.showModal !== 'function') return;
  const close = () => { if (sheet.open) sheet.close(); };

  btn.addEventListener('click', () => {
    sheet.showModal();
    btn.setAttribute('aria-expanded', 'true');
    const first = sheet.querySelector('.sheet__links a');
    if (first) first.focus();
  });
  sheet.addEventListener('close', () => {
    btn.setAttribute('aria-expanded', 'false');
    btn.focus({ preventScroll: true });
  });
  sheet.querySelector('.sheet__close')?.addEventListener('click', close);
  // Tapping a link closes the sheet first, then the browser follows the link as usual.
  sheet.addEventListener('click', (e) => {
    if (e.target.closest('a')) close();
    else if (e.target === sheet) close();
  });
  // If the window grows past the phone layout, never leave a stray sheet open.
  window.matchMedia('(min-width: 760px)').addEventListener('change', (m) => { if (m.matches) close(); });
}

/* ---------- scroll reveals ---------- */
let revealIO = null;
export function observeReveals(root = document) {
  const els = [...root.querySelectorAll('.reveal:not(.is-in)')];
  if (root.classList && root.classList.contains('reveal')) els.push(root);
  // stagger siblings inside [data-stagger] groups
  root.querySelectorAll('[data-stagger]').forEach((group) => {
    [...group.children].forEach((c, i) => c.style.setProperty('--i', String(i % 6)));
  });
  if (!motionOK() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-in')); return; }
  if (!revealIO) {
    revealIO = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); }
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  els.forEach((e) => revealIO.observe(e));
}

/* ---------- parallax on [data-parallax] images (vertical card photos) ---------- */
function initParallax() {
  if (!motionOK()) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    for (const img of document.querySelectorAll('[data-parallax]')) {
      const box = img.parentElement.getBoundingClientRect();
      if (box.bottom < -100 || box.top > vh + 100) continue;
      const progress = (box.top + box.height / 2 - vh / 2) / (vh / 2 + box.height / 2); // -1 … 1
      const range = box.height * 0.08;
      img.style.setProperty('--py', (progress * range).toFixed(1) + 'px');
    }
  };
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  document.addEventListener('sahan:content', request);
  request();
}

/* ---------- timed photo slideshows: [data-slides] (About on Home, AVORA hero) ----------
   Markup: <div data-slides data-interval="6000" aria-label="…"> with <img class="slides__img"> children,
   the first one .is-active. Each photo gets a progress bar (a button: it also jumps to that photo); the bar's
   CSS animation is the timer, so pausing the animation pauses the slideshow. Pauses on hover, keyboard focus,
   a hidden tab, off screen, or the pause button. With reduced motion the photos still change, without zoom. */
function initSlides() {
  for (const root of document.querySelectorAll('[data-slides]')) {
    const imgs = [...root.querySelectorAll('.slides__img')];
    if (imgs.length < 2) continue;
    let i = Math.max(0, imgs.findIndex((x) => x.classList.contains('is-active')));
    const holds = new Set();
    root.style.setProperty('--slide-ms', (Number(root.dataset.interval) || 6000) + 'ms');

    const bar = document.createElement('div');
    bar.className = 'slides__bar';
    const dots = imgs.map((img, k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'slides__dot';
      b.setAttribute('aria-label', `Show photo ${k + 1} of ${imgs.length}`);
      b.innerHTML = '<span class="slides__fill"></span>';
      b.addEventListener('click', () => go(k));
      bar.append(b);
      return b;
    });
    const pause = document.createElement('button');
    pause.type = 'button'; pause.className = 'slides__pause';
    pause.setAttribute('aria-label', 'Pause the photos'); pause.setAttribute('aria-pressed', 'false');
    pause.innerHTML = '<span aria-hidden="true"></span>';
    pause.addEventListener('click', () => {
      const on = !holds.has('button');
      on ? holds.add('button') : holds.delete('button');
      pause.setAttribute('aria-pressed', String(on));
      pause.setAttribute('aria-label', on ? 'Play the photos' : 'Pause the photos');
      sync();
    });
    bar.append(pause);
    root.append(bar);

    function sync() { root.dataset.paused = String(holds.size > 0); }
    function go(k) {
      const n = (k + imgs.length) % imgs.length;
      imgs[i].classList.remove('is-active');
      dots[i].removeAttribute('aria-current');
      i = n;
      const img = imgs[i];
      if (img.loading === 'lazy') img.loading = 'eager';
      img.classList.add('is-active');
      dots[i].setAttribute('aria-current', 'true');
      // restart this bar's timer from empty
      const f = dots[i].firstChild; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = '';
      const next = imgs[(i + 1) % imgs.length];
      if (next.loading === 'lazy') next.loading = 'eager'; // fetch the next photo before it is needed
    }
    bar.addEventListener('animationend', (e) => { if (e.target === dots[i].firstChild) go(i + 1); });

    const hold = (key, on) => { on ? holds.add(key) : holds.delete(key); sync(); };
    root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold('hover', true); });
    root.addEventListener('pointerleave', () => hold('hover', false));
    root.addEventListener('focusin', () => hold('focus', true));
    root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) hold('focus', false); });
    document.addEventListener('visibilitychange', () => hold('hidden', document.hidden));
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => hold('offscreen', !e.isIntersecting)).observe(root);

    dots[i].setAttribute('aria-current', 'true');
    root.classList.add('is-live');
    sync();
  }
}

/* ---------- footer year ---------- */
function initYear() {
  document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = String(new Date().getFullYear()); });
}

initHeader();
initMenu();
observeReveals();
initParallax();
initSlides();
initYear();
