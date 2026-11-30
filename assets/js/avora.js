/* ==========================================================================
   AVORA Residences — Properties page behaviour
   3D scroll walk-through, counters, layout tabs, floor-plan dialog and the
   register-interest form (composes an email; nothing is sent to a server).
   Motion is off when the visitor prefers reduced motion: the walk-through
   then stays a plain stacked gallery and counters show their final values.
   ========================================================================== */

const motionOK = () => window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- 3D walk-through ----------
   Photos sit along the Z axis of .walk__world (item i at z = -i * gap, see properties.css).
   Scrolling through the pinned section moves the world towards the camera, so each photo
   grows out of the fog, holds for a moment at the focus plane, then slides past and fades. */
export function walkState(p, n, gap, focus = 0) {
  const t = clamp(p) * (n - 1);
  const k = Math.min(n - 2, Math.floor(t));
  const f = t - k;
  // Slow down near each photo (smoothstep blended with linear so it never stops dead).
  const eased = 0.55 * (f * f * (3 - 2 * f)) + 0.45 * f;
  // Each photo comes to rest `focus` px in front of the camera, then glides past.
  const z = (k + eased) * gap - focus;
  const opacity = [];
  const fog = [];
  for (let i = 0; i < n; i++) {
    const ez = z - i * gap; // 0 = at the focus plane, negative = still ahead in the fog
    const d = ez + focus; // 0 when the photo is at rest
    opacity.push(d < 0 ? clamp((d + 2.2 * gap) / (1.2 * gap)) : clamp(1 - d / (0.5 * gap)));
    fog.push(d < 0 ? 0.82 * clamp(-d / (1.8 * gap)) : 0);
  }
  return { z, opacity, fog, index: Math.min(n, Math.round(t) + 1) };
}

function initWalk() {
  const section = document.querySelector('.walk');
  if (!section || !CSS.supports('transform-style', 'preserve-3d')) return;
  const world = section.querySelector('.walk__world');
  const items = [...section.querySelectorAll('.walk__item')];
  const progress = section.querySelector('.walk__progress');
  const count = section.querySelector('.walk__count');
  const fill = section.querySelector('.walk__fill');
  const intro = section.querySelector('.walk__intro');
  const n = items.length;
  if (!world || n < 2) return;

  let gap = 1100;
  let focus = 500;
  let ticking = false;
  let on = false;
  // Last values written, so a frame only touches what changed.
  let last = { p: -1, index: -1, intro: -1, items: [] };
  const pad = (v) => String(v).padStart(2, '0');

  const measure = () => {
    const cs = getComputedStyle(section);
    gap = parseFloat(cs.getPropertyValue('--gap')) || 1100;
    focus = parseFloat(cs.getPropertyValue('--focus')) || 0;
  };
  const update = () => {
    ticking = false;
    if (!on) return;
    const box = section.getBoundingClientRect();
    const run = Math.max(1, section.offsetHeight - window.innerHeight);
    const p = Math.round(clamp(-box.top / run) * 10000) / 10000;
    if (p === last.p) return;
    last.p = p;
    const s = walkState(p, n, gap, focus);
    world.style.transform = `translate3d(0, 0, ${s.z.toFixed(1)}px)`;
    items.forEach((it, i) => {
      const o = s.opacity[i].toFixed(3);
      const fog = s.fog[i].toFixed(3);
      const prev = last.items[i] || {};
      if (prev.o !== o) {
        it.style.opacity = o;
        it.style.visibility = +o < 0.005 ? 'hidden' : 'visible';
      }
      if (prev.fog !== fog) it.style.setProperty('--fog', fog);
      last.items[i] = { o, fog };
    });
    progress.setAttribute('data-progress', p.toFixed(3));
    if (s.index !== last.index) { count.textContent = `${pad(s.index)} / ${pad(n)}`; last.index = s.index; }
    fill.style.transform = `scaleX(${p.toFixed(4)})`;
    const io = clamp(1 - p * 14).toFixed(3);
    if (intro && io !== last.intro) { intro.style.opacity = io; last.intro = io; }
  };
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  const onResize = () => { measure(); last.p = -1; request(); };

  const enable = () => {
    if (on) return;
    on = true;
    section.classList.add('is-3d');
    last = { p: -1, index: -1, intro: -1, items: [] };
    measure();
    update();
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', onResize);
  };
  const disable = () => {
    if (!on) return;
    on = false;
    window.removeEventListener('scroll', request);
    window.removeEventListener('resize', onResize);
    section.classList.remove('is-3d');
    world.style.transform = '';
    items.forEach((it) => { it.style.opacity = ''; it.style.visibility = ''; it.style.removeProperty('--fog'); });
    if (intro) intro.style.opacity = '';
  };
  // Follow the visitor's motion setting, including changes mid-visit.
  const mq = window.matchMedia('(prefers-reduced-motion: no-preference)');
  mq.addEventListener('change', () => (mq.matches ? enable() : disable()));
  if (mq.matches) enable();
}

/* ---------- counters ---------- */
function initCounters() {
  // Years are shown as they are: counting up to 2029 would flash other dates.
  const els = [...document.querySelectorAll('[data-count]')].filter((el) => parseInt(el.dataset.count, 10) < 1000);
  if (!els.length || !motionOK() || !('IntersectionObserver' in window)) return;
  const run = (el) => {
    const end = parseInt(el.dataset.count, 10);
    const start = 0;
    const t0 = performance.now();
    const dur = 1600;
    const step = (now) => {
      const f = clamp((now - t0) / dur);
      const v = Math.round(start + (end - start) * (1 - Math.pow(1 - f, 3)));
      el.textContent = String(v);
      if (f < 1) requestAnimationFrame(step); else el.textContent = el.dataset.count;
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); run(e.target); }
  }, { threshold: 0.6 });
  els.forEach((el) => {
    el.textContent = '0';
    io.observe(el);
  });
}

/* ---------- layout tabs (WAI-ARIA tabs, automatic activation) ---------- */
function initTabs() {
  for (const root of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
    const select = (i, focus) => {
      tabs.forEach((t, j) => {
        const on = i === j;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (panels[j]) panels[j].hidden = !on;
      });
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i, false));
      t.addEventListener('keydown', (e) => {
        const last = tabs.length - 1;
        const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(to, true);
      });
    });
    root.classList.add('is-tabbed');
    select(Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')), false);
  }
}

/* ---------- floor plan dialog ---------- */
function initPlans() {
  const dialog = document.querySelector('dialog.plan-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const img = dialog.querySelector('img');
  const title = dialog.querySelector('.plan-dialog__title');
  let opener = null;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.unit__plan');
    if (!btn) return;
    const src = btn.dataset.plan || '';
    if (!/^\/assets\/img\/avora-brochure\/plan-unit-[a-z-]+\.webp$/.test(src)) return;
    opener = btn;
    img.src = src;
    img.alt = btn.querySelector('img')?.alt || '';
    title.textContent = btn.dataset.title || 'Floor plan';
    dialog.showModal();
    dialog.querySelector('.plan-dialog__close').focus();
  });
  dialog.querySelector('.plan-dialog__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (opener) opener.focus({ preventScroll: true }); });
}

/* ---------- register-interest form → mailto ---------- */
export function composeMailto(f) {
  const lines = [
    'Name: ' + f.name,
    'Phone: ' + f.phone,
    'Email: ' + (f.email || '—'),
    'Interested in: ' + (f.unit || 'Not sure yet'),
    '',
    'Message:',
    f.message || '—'
  ];
  return 'mailto:avoraresidence@gmail.com?subject=' + encodeURIComponent('AVORA enquiry – ' + f.name) +
    '&body=' + encodeURIComponent(lines.join('\r\n'));
}

function initForm() {
  const form = document.querySelector('form[data-enquiry]');
  if (!form) return;
  const status = form.querySelector('.enquiry__status');
  const fallback = form.querySelector('.enquiry__fallback');
  const link = form.querySelector('.enquiry__mailto');
  const rules = {
    name: (v) => (v.length < 2 ? 'Please tell us your name.' : ''),
    phone: (v) => {
      if (!v) return 'Please add a phone number so we can call you back.';
      const digits = v.replace(/\D/g, '');
      return /^[+\d\s()-]+$/.test(v) && digits.length >= 9 && digits.length <= 15 ? '' : 'Please enter a valid phone number, for example 077 123 4567.';
    },
    email: (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'Please enter a valid email address, like name@example.com.' : '')
  };
  const field = (name) => form.elements.namedItem(name);
  const check = (name) => {
    const input = field(name);
    const msg = rules[name](input.value.trim());
    input.setAttribute('aria-invalid', String(!!msg));
    const err = document.getElementById(input.id + '-error');
    if (err) err.textContent = msg;
    return !msg;
  };
  // Once a field has been flagged, re-check it as the visitor types.
  Object.keys(rules).forEach((name) => field(name).addEventListener('input', () => {
    if (field(name).getAttribute('aria-invalid') === 'true') check(name);
  }));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = Object.keys(rules).filter((name) => !check(name));
    if (bad.length) {
      status.textContent = bad.length === 1 ? 'Please fix 1 field.' : `Please fix ${bad.length} fields.`;
      field(bad[0]).focus();
      return;
    }
    const v = (n) => field(n).value.trim();
    const href = composeMailto({ name: v('name'), phone: v('phone'), email: v('email'), unit: v('unit'), message: v('message') });
    link.href = href;
    fallback.hidden = false;
    status.textContent = 'Opening your email app with your enquiry…';
    link.click();
  });
}

initWalk();
initCounters();
initTabs();
initPlans();
initForm();
