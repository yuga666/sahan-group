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
  const hero = document.querySelector('.dive');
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

/* ---------- footer year ---------- */
function initYear() {
  document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = String(new Date().getFullYear()); });
}

initHeader();
initMenu();
observeReveals();
initParallax();
initYear();
