/* ==========================================================================
   Sahan Group — verticals
   Renders data/verticals.json into the #verticals cards and the detail dialog.
   Adding a company = adding an object to the JSON. Everything is built with
   DOM methods and textContent, never innerHTML, and every image path, phone
   number and link is checked before it reaches the page.
   ========================================================================== */
import { observeReveals } from './site.js?v=20261201';

const SVG = 'http://www.w3.org/2000/svg';
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const list = (v) => (Array.isArray(v) ? v : []);

/* Only images on this site, only real phone numbers, only https links. */
const safeImage = (src) => (/^assets\/img\/[\w\-/]+\.(webp|jpe?g|png|avif)$/i.test(str(src)) ? '/' + str(src) : '');
const safeLogo = (src) => (/^assets\/img\/logos\/[\w-]+\.(webp|png|svg)$/i.test(str(src)) ? '/' + str(src) : '');
const safeTel = (tel) => (/^\+?\d{6,15}$/.test(str(tel)) ? str(tel) : '');
const safeHttps = (url) => (/^https:\/\/[^\s"'<>\\]+$/i.test(str(url)) ? str(url) : '');
const safeHref = (href) => (/^\/[\w\-/.#]*$/.test(str(href)) && !str(href).startsWith('//') ? str(href) : '');
const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(str(c)) ? str(c) : '#ffffff');

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null && text !== '') n.textContent = String(text);
  return n;
}

function icon(id) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ico' + (id === 'i-facebook' ? ' ico--fill' : ''));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', '#' + id);
  svg.appendChild(use);
  return svg;
}

function img(src, alt, cls, lazy = true) {
  const i = el('img', cls);
  i.src = src;
  i.alt = str(alt);
  i.decoding = 'async';
  if (lazy) i.loading = 'lazy';
  return i;
}

function logoTile(v, cls) {
  const src = safeLogo(v.logo);
  if (!src) return null;
  const tile = el('div', cls);
  tile.style.setProperty('--logo-bg', safeColor(v.logoBg));
  tile.appendChild(img(src, str(v.logoAlt) || str(v.name) + ' logo', '', false));
  return tile;
}

export function phoneLinks(phones) {
  const ul = el('ul', 'phones');
  for (const p of list(phones)) {
    const tel = safeTel(p && p.tel);
    if (!tel) continue;
    const a = el('a', 'phone');
    a.href = 'tel:' + tel;
    const ic = el('span', 'phone__icon');
    ic.appendChild(icon('i-phone'));
    const txt = el('span', '', str(p.display) || tel);
    if (str(p.label)) txt.prepend(el('small', '', p.label));
    a.append(ic, txt);
    const li = el('li');
    li.appendChild(a);
    ul.appendChild(li);
  }
  return ul;
}

export function socialLinks(socials, owner) {
  const wrap = el('div', 'socials');
  for (const s of list(socials)) {
    const url = safeHttps(s && s.url);
    if (!url) continue;
    const network = /facebook/i.test(str(s.network)) ? 'Facebook' : /instagram/i.test(str(s.network)) ? 'Instagram' : str(s.network) || 'Link';
    const a = el('a', 'social');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', owner + ' on ' + network + ' (opens in a new tab)');
    a.appendChild(icon(network === 'Facebook' ? 'i-facebook' : 'i-instagram'));
    a.appendChild(el('span', '', network));
    wrap.appendChild(a);
  }
  return wrap;
}

/* ---------- cards ---------- */
function card(v, index, open) {
  const li = el('li', 'vcard reveal');
  li.dataset.vertical = str(v.id) || 'vertical-' + index;
  li.style.setProperty('--i', String(index % 3));

  const media = el('div', 'vcard__media');
  const photo = safeImage(v.image);
  if (photo) {
    const p = img(photo, v.imageAlt, 'vcard__photo');
    p.dataset.parallax = '';
    const pos = str(v.imagePosition);
    if (/^\d{1,3}% \d{1,3}%$/.test(pos)) p.style.objectPosition = pos;
    media.appendChild(p);
  }
  li.appendChild(media);
  const logo = logoTile(v, 'vcard__logo');
  if (logo) li.appendChild(logo);

  const body = el('div', 'vcard__body');
  body.appendChild(el('p', 'vcard__sector', v.sector));
  body.appendChild(el('h3', 'vcard__name', v.name));
  if (str(v.also)) body.appendChild(el('p', 'vcard__also', v.also));
  if (str(v.tagline)) body.appendChild(el('p', 'vcard__line', v.tagline));
  const btn = el('button', 'vcard__open');
  btn.type = 'button';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.appendChild(el('span', '', 'Explore'));
  btn.appendChild(el('span', 'sr-only', ' ' + str(v.name)));
  btn.appendChild(icon('i-arrow'));
  btn.addEventListener('click', () => open(v, btn));
  body.appendChild(btn);
  li.appendChild(body);
  return li;
}

/* ---------- detail dialog ---------- */
function fillDialog(dialog, v) {
  const box = dialog.querySelector('[data-vdialog-body]');
  box.replaceChildren();

  const hero = el('div', 'vdialog__hero');
  const photo = safeImage(v.image);
  if (photo) hero.appendChild(img(photo, v.imageAlt, '', false));
  const logo = logoTile(v, 'vdialog__logo');
  if (logo) hero.appendChild(logo);
  box.appendChild(hero);

  const content = el('div', 'vdialog__content');
  const main = el('div', 'vdialog__main');
  main.appendChild(el('p', 'vdialog__sector', v.sector));
  const h = el('h2', 'vdialog__name', v.name);
  h.id = 'vdialog-title';
  main.appendChild(h);
  if (str(v.also)) main.appendChild(el('p', 'vdialog__also', v.also));
  const desc = el('div', 'vdialog__desc');
  for (const para of list(v.description)) if (str(para)) desc.appendChild(el('p', '', para));
  main.appendChild(desc);
  const gallery = list(v.gallery).map((g) => [safeImage(g && g.src), g && g.alt, g && g.fit === 'whole']).filter((g) => g[0]);
  if (gallery.length) {
    const gal = el('div', 'vdialog__gallery');
    for (const [src, alt, whole] of gallery) gal.appendChild(img(src, alt, whole ? 'is-whole' : ''));
    main.appendChild(gal);
  }
  content.appendChild(main);

  const side = el('div', 'vdialog__side');
  const offers = list(v.offers).filter((o) => str(o));
  if (offers.length) {
    const panel = el('div', 'vdialog__panel');
    panel.appendChild(el('h3', '', 'What we do'));
    const ul = el('ul', 'vdialog__offers');
    for (const o of offers) ul.appendChild(el('li', '', o));
    panel.appendChild(ul);
    if (str(v.note)) panel.appendChild(el('p', 'vdialog__note', v.note));
    side.appendChild(panel);
  }
  const contact = el('div', 'vdialog__panel');
  contact.appendChild(el('h3', '', 'Get in touch'));
  contact.appendChild(phoneLinks(v.phones));
  const socials = socialLinks(v.socials, str(v.name));
  if (socials.childElementCount) contact.appendChild(socials);
  const href = safeHref(v.link && v.link.href);
  if (href) {
    const a = el('a', 'btn vdialog__link', str(v.link.label) || 'Find out more');
    a.href = href;
    a.appendChild(icon('i-arrow'));
    contact.appendChild(a);
  }
  side.appendChild(contact);
  content.appendChild(side);
  box.appendChild(content);
  dialog.querySelector('.vdialog__scroll').scrollTop = 0;
}

function initDialog(dialog) {
  let opener = null;
  dialog.querySelector('.vdialog__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  return (v, btn) => {
    opener = btn;
    fillDialog(dialog, v);
    dialog.showModal();
    dialog.querySelector('.vdialog__close').focus();
  };
}

async function init() {
  const root = document.querySelector('[data-verticals]');
  const dialog = document.querySelector('#verticals dialog.vdialog');
  if (!root || !dialog) return;
  const status = document.querySelector('[data-verticals-status]');
  const open = initDialog(dialog);
  try {
    const res = await fetch('/data/verticals.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const items = list(data && data.verticals).filter((v) => v && str(v.name));
    root.replaceChildren(...items.map((v, i) => card(v, i, open)));
    if (status) status.hidden = true;
    observeReveals(root);
    document.dispatchEvent(new Event('sahan:content'));
  } catch (e) {
    if (status) status.hidden = false;
  }
}

init();
