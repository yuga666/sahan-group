/* Public site: shared shell, Home sections, data-driven verticals, contacts, security headers, motion. */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const PAGES = ['index.html', 'engineering.html', 'careers.html', '404.html'];
/* Kept on disk but hidden from visitors (owner request 14 Dec 2026): no link, no sitemap entry, noindex. */
const HIDDEN = 'properties.html';

/* Exact values from docs/REBUILD-PLAN.md "Global constraints". */
const TEL = {
  sahan: ['tel:+94772399049', 'tel:+94332233004'],
  kaze: ['tel:+94768186454', 'tel:+94332222221'],
  shared: ['tel:+94761323607']
};
const SOCIAL = {
  pureSpring: ['https://www.instagram.com/purespring.water?psln=ZDl1MTcxa3lwZXU4', 'https://www.facebook.com/share/19qhDEyM5W/'],
  kaze: ['https://www.instagram.com/kaze.sl?psln=MTl5bmgwOGE3NzlqZw==', 'https://www.facebook.com/share/1LkSvFtDPR/'],
  sahanHomes: ['https://www.instagram.com/sahan.homes?cplk=bjN1aGZ1dXdobHJj', 'https://www.facebook.com/share/19hLQZNgRC/'],
  group: ['https://www.instagram.com/sahangroup.sl?vrfl=MW1sZXRuZm11ODR5cg==']
};
const ALL_TELS = [...TEL.sahan, ...TEL.kaze, ...TEL.shared];
const ALL_SOCIALS = [...SOCIAL.pureSpring, ...SOCIAL.kaze, ...SOCIAL.sahanHomes, ...SOCIAL.group];
const VERTICALS = [
  { id: 'sahan-engineering', name: 'Sahan Engineering & Construction', tels: TEL.sahan, socials: SOCIAL.sahanHomes },
  { id: 'kaze', name: 'Kaze Restaurant & Pub', tels: TEL.kaze, socials: SOCIAL.kaze },
  { id: 'pure-spring', name: 'Pure Spring', tels: TEL.shared, socials: SOCIAL.pureSpring },
  { id: 'invest-lanka', name: 'Invest Lanka', tels: TEL.shared, socials: [] },
  { id: 'cassandra', name: 'Cassandra', tels: TEL.shared, socials: [] }
];
const NAV = [['Home', '/'], ['About us', '/#about'], ['Verticals', '/#verticals'], ['Engineering', '/engineering.html'],
  ['Careers', '/careers.html'], ['Contact us', '/#contact']];

function htmlFiles(root, dir = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(\.|node_modules|tests|preview|_brand|docs)/.test(e.name)) out.push(...htmlFiles(root, rel)); }
    else if (e.name.endsWith('.html')) out.push(rel);
  }
  return out;
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();

module.exports = async function ({ ROOT, BASE, CSP, read, exists, test, newPage }) {
  let data = { verticals: [] };
  try { data = JSON.parse(read('data/verticals.json')); } catch (e) { /* the data test reports it */ }

  async function load(page, url) {
    await page.goto(BASE + url, { waitUntil: 'load' });
  }
  async function verticalsReady(page) {
    await page.locator('#verticals [data-vertical]').first().waitFor();
  }

  console.log('\nShell: nav, wordmark, logos');

  await test('Every page has the same nav: Home (About us, Verticals), Engineering, Careers, Contact us; Sahan Group logo links to /', async () => {
    for (const p of [...PAGES, HIDDEN]) {
      const page = await newPage({ viewport: { width: 1440, height: 900 } });
      await load(page, p);
      const links = await page.$$eval('header nav[aria-label="Primary"] a:not(.wordmark)', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
      assert.deepEqual(links, NAV, p + ' nav');
      const home = page.locator('header nav[aria-label="Primary"] li:has(> a[href="/"])');
      assert.deepEqual(await home.locator('ul a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['/#about', '/#verticals'], p + ' Home submenu');
      const wm = page.locator('header nav a.wordmark');
      assert.equal(await wm.getAttribute('href'), '/', p + ' wordmark href');
      assert.equal(await wm.locator('img[src="/assets/img/brand/sahan-group-logo-light.webp"][alt="Sahan Group"]').count(), 1, p + ' header shows the Sahan Group logo');
      const fl = page.locator('footer a.wordmark img[src="/assets/img/brand/sahan-group-logo-light.webp"][alt="Sahan Group"]');
      assert.equal(await fl.count(), 1, p + ' footer shows the Sahan Group logo');
      const bh = await wm.locator('img').boundingBox();
      assert.ok(bh.height >= 36 && bh.height <= 56, p + ' header logo height ' + bh.height);
      await page.close();
    }
  });

  await test('aria-current="page" marks the active tab', async () => {
    for (const [p, label] of [['index.html', 'Home'], ['engineering.html', 'Engineering'], ['careers.html', 'Careers']]) {
      const page = await newPage();
      await load(page, p);
      const cur = await page.$$eval('header nav[aria-label="Primary"] [aria-current="page"]', (as) => as.map((a) => a.textContent.trim()));
      assert.deepEqual(cur, [label], p);
      await page.close();
    }
  });

  await test('Properties page is kept but hidden: no link to it anywhere, not in the sitemap, noindex', async () => {
    assert.ok(exists(HIDDEN), 'properties.html is kept on disk');
    for (const f of htmlFiles(ROOT).filter((f) => f !== HIDDEN && !f.startsWith('admin'))) {
      assert.ok(!/href="\/?properties\.html/.test(read(f)), f + ' links to the Properties page');
    }
    assert.ok(!/properties\.html/.test(read('data/verticals.json')), 'verticals.json links to the Properties page');
    assert.ok(!/properties\.html/.test(read('sitemap.xml')), 'sitemap lists the Properties page');
    assert.match(read(HIDDEN), /<meta name="robots" content="noindex, nofollow">/);
  });

  await test('AVORA is not mentioned on any visible page or in the verticals data', async () => {
    for (const f of [...PAGES, 'careers-thanks.html', 'data/verticals.json']) assert.ok(!/AVORA/i.test(read(f)), f + ' mentions AVORA');
  });

  await test('Accent colour is the Sahan logo gold (Golden Oak #C6B08A); the old orange is gone', async () => {
    const css = ['assets/css/site.css', 'assets/css/dive.css', 'assets/css/careers.css', 'assets/css/engineering.css', 'admin/admin.css'].map(read).join('\n');
    assert.ok(!/#f0a04b|240,\s*160,\s*75|#a8531a|#8f4514/i.test(css), 'old orange still in CSS');
    for (const p of PAGES) {
      const page = await newPage();
      await load(page, p);
      const sun = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sun').trim().toLowerCase());
      assert.equal(sun, '#c6b08a', p + ' --sun');
      await page.close();
    }
  });

  await test('Every page uses only Helvetica (text) and Optima (headings), self hosted stand ins included (owner request 28 Dec)', async () => {
    const all = [...PAGES, HIDDEN, 'careers-thanks.html', '404.html', 'admin/index.html'];
    const css = ['site', 'dive', 'careers', 'engineering', 'properties'].map((f) => read(`assets/css/${f}.css`)).join('\n') + read('admin/admin.css') + all.map(read).join('\n');
    assert.ok(!/Poppins|Roboto Slab|roboto-slab|--font-slab/i.test(css), 'an old font is still named');
    for (const p of all) {
      const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      await load(page, p);
      const r = await page.evaluate(async () => {
        await document.fonts.ready;
        const first = (e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '').trim();
        const fams = new Set([...document.body.querySelectorAll('*')].filter((e) => e.checkVisibility() && !e.closest('svg')).map(first));
        const h = document.querySelector('.display, .eng-display');
        const faces = await Promise.all(['400 16px Heros', '700 16px Heros', '400 16px Marcellus'].map((f) => document.fonts.load(f)));
        return { faces: faces.map((l) => l.length && l[0].status), fams: [...fams].sort(), heading: h && first(h), body: first(document.body) };
      });
      assert.deepEqual(r.faces, ['loaded', 'loaded', 'loaded'], p + ' stand in fonts load');
      assert.equal(r.body, 'Helvetica Neue', p); if (r.heading) assert.equal(r.heading, 'Optima', p);
      assert.deepEqual(r.fams.filter((f) => f && !['Helvetica Neue', 'Optima'].includes(f)), [], p);
      await page.close();
    }
  });

  await test('Written copy has no dashes: no em/en dashes and no hyphenated words (owner request 14 Dec)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const bad = [];
    for (const p of PAGES.concat('careers-thanks.html')) {
      await page.goto(BASE + p, { waitUntil: 'load' });
      const texts = await page.evaluate(() => {
        const out = [document.title];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { const n = w.currentNode; if (!n.parentElement.closest('script,style')) out.push(n.textContent); }
        document.querySelectorAll('[alt],[aria-label],meta[name="description"],meta[property^="og:"]').forEach((e) => out.push(e.getAttribute('alt') || e.getAttribute('aria-label') || e.getAttribute('content') || ''));
        return out;
      });
      for (const t of texts) {
        if (/^https?:/.test(t)) continue;
        const m = t.replace(/\bC-\d+\b/g, '').match(/[\u2013\u2014]|[A-Za-z]-[A-Za-z]/);
        if (m) bad.push(p + ': ' + t.trim().slice(0, 80));
      }
    }
    const v = JSON.parse(read('data/verticals.json'));
    const walk = (o, k) => { if (typeof o === 'string') { if (!['id', 'src', 'href', 'tel', 'logo'].includes(k) && !/^(https?:|assets)/.test(o) && /[\u2013\u2014]|[A-Za-z]-[A-Za-z]/.test(o)) bad.push('verticals.json: ' + o.slice(0, 80)); }
      else if (Array.isArray(o)) o.forEach((x) => walk(x, k)); else if (o && typeof o === 'object') Object.entries(o).forEach(([kk, x]) => walk(x, kk)); };
    walk(v, '');
    assert.deepEqual(bad, []);
    await page.close();
  });

  await test('About slideshow opens on the Kaze photo (owner request 14 Dec)', async () => {
    const html = read('index.html');
    const imgs = [...html.matchAll(/<img class="slides__img[^"]*" src="([^"]+)"/g)].map((m) => m[1]);
    assert.match(imgs[0], /kaze/);
    assert.match(html, /<img class="slides__img is-active" src="[^"]*kaze/);
  });

  await test('Phone: About timeline labels never overlap their text', async () => {
    const page = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await page.goto(BASE + 'index.html', { waitUntil: 'load' });
    const hits = await page.$$eval('.path__step', (steps) => steps.map((s) => {
      const r = document.createRange(); r.selectNodeContents(s.querySelector('.path__when')); const a = r.getBoundingClientRect(); // the text itself, not its box
      return [...s.querySelectorAll('p:not(.path__when)')].some((p) => { const b = p.getBoundingClientRect();
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }) ? s.querySelector('.path__when').textContent : null;
    }).filter(Boolean));
    assert.deepEqual(hits, []);
    await page.close();
  });

  await test('Footer has no Instagram link (owner request 14 Dec)', async () => {
    for (const p of PAGES.concat('careers-thanks.html')) {
      const t = read(p); const f = t.slice(t.indexOf('<footer'));
      assert.ok(!/footer__social|instagram\.com/.test(f), p + ' footer still has a social link');
    }
  });

  await test('Height ruler shows only the line and the white ball, no metre labels', async () => {
    const html = read('index.html');
    assert.ok(!/dive__ruler-mark/.test(html), 'metre labels');
    assert.match(html, /dive__ruler-dot/);
  });

  await test('Careers header sits seamlessly over its hero, like Home and Engineering', async () => {
    for (const p of ['careers.html', 'careers-thanks.html', '404.html']) {
      const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      await page.goto(BASE + p, { waitUntil: 'load' });
      await page.waitForTimeout(200);
      const h = await page.$eval('.site-header', (e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderBottomColor]; });
      assert.deepEqual(h, ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'], p);
      await page.close();
    }
  });

  await test('Careers: full top menu over the film, and no "Three simple steps" section (owner request 15 Dec)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(BASE + 'careers.html', { waitUntil: 'load' });
    const links = await page.$$eval('.site-header .nav__list > .nav__item > a', (as) => as.filter((a) => a.getBoundingClientRect().width > 0).map((a) => a.textContent.trim()));
    assert.deepEqual(links, ['Home', 'Engineering', 'Careers', 'Contact us']);
    assert.equal(await page.locator('.steps, #steps-title').count(), 0);
    assert.ok(!/simple/i.test(await page.textContent('main')));
    await page.close();
  });

  await test('Careers hero is the owner\'s silent film, served from the site', async () => {
    const html = read('careers.html');
    const v = html.match(/<video class="page-intro__video"[^>]*>[\s\S]*?<\/video>/);
    assert.ok(v, 'video element');
    assert.match(v[0], /\smuted[\s>]/);
    assert.match(v[0], /src="\/assets\/video\/careers-hero\.mp4"/);
    assert.match(v[0], /poster="\/assets\/img\/careers-hero-poster\.webp"/);
    assert.ok(exists('assets/img/careers-hero-poster.webp'));
    const mp4 = fs.readFileSync(path.join(ROOT, 'assets/video/careers-hero.mp4'));
    assert.ok(mp4.includes('avc1'), 'has video track');
    assert.ok(!mp4.includes('mp4a') && !mp4.includes('soun'), 'no audio track');
    assert.ok(mp4.length < 3 * 1024 * 1024, 'under 3 MB');
  });

  await test('Sahan Constructions card uses the owner\'s new site team photo', async () => {
    const v = JSON.parse(read('data/verticals.json')).verticals.find((x) => x.id === 'sahan-engineering');
    assert.equal(v.image, 'assets/img/eng-site-team.webp');
    assert.ok(exists(v.image));
  });

  await test('Our verticals: every company card is the same size (owner request 14 Dec)', async () => {
    for (const w of [1440, 1000]) {
      const page = await newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
      await page.goto(BASE + 'index.html', { waitUntil: 'load' });
      await page.locator('#verticals .vcard').first().waitFor();
      const sizes = await page.$$eval('#verticals .vcard', (cs) => cs.map((c) => Math.round(c.getBoundingClientRect().width)));
      assert.ok(sizes.every((x) => Math.abs(x - sizes[0]) <= 1), w + 'px widths ' + sizes);
      await page.close();
    }
  });

  await test('Every vertical card photo zooms on hover, Kaze included', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE + 'index.html', { waitUntil: 'load' });
    const card = page.locator('#verticals [data-vertical="kaze"]');
    await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(1300);
    await card.hover(); await page.waitForTimeout(1100);
    assert.ok(parseFloat(await card.locator('.vcard__photo').evaluate((p) => getComputedStyle(p).scale)) >= 1.08);
    await page.close();
  });

  await test('Footer carries a quiet "Built by BRICKS" credit on every page', async () => {
    for (const p of PAGES.concat('careers-thanks.html')) {
      const t = read(p);
      assert.match(t.slice(t.indexOf('<footer')), /<p class="footer__credit">Built by BRICKS<\/p>/, p);
    }
  });

  await test('Home has no founder quote block and no founder text', async () => {
    const html = read('index.html');
    assert.ok(!/founder/i.test(html), 'index.html mentions a founder');
    assert.ok(!/Godegama/i.test(html), 'index.html names the founder');
    assert.ok(!/class="quote|<blockquote/.test(html), 'index.html has a quote block');
  });

  await test('Logo images appear only inside #verticals — never in header, footer or anywhere else', async () => {
    for (const p of PAGES) {
      const page = await newPage({ viewport: { width: 1440, height: 900 } });
      await load(page, p);
      if (p === 'index.html') await verticalsReady(page);
      const stray = await page.evaluate(() => {
        const bad = [];
        const isLogo = (u) => /assets\/img\/logos\//.test(u || '');
        for (const el of document.querySelectorAll('*')) {
          const bg = getComputedStyle(el).backgroundImage + getComputedStyle(el, '::before').backgroundImage + getComputedStyle(el, '::after').backgroundImage;
          const src = el.tagName === 'IMG' ? el.currentSrc || el.src : el.tagName === 'SOURCE' ? el.srcset : el.tagName === 'LINK' ? el.href : '';
          if ((isLogo(src) || isLogo(bg)) && !el.closest('#verticals')) bad.push(el.outerHTML.slice(0, 120));
        }
        return bad;
      });
      assert.deepEqual(stray, [], p);
      for (const sel of ['header', 'footer']) {
        const n = await page.locator(sel + ' img').evaluateAll((is) => is.filter((i) => /logos\//.test(i.src)).length);
        assert.equal(n, 0, p + ' ' + sel);
      }
      await page.close();
    }
    for (const f of htmlFiles(ROOT)) {
      if (f.startsWith('admin')) continue;
      const t = read(f).replace(/<section[^>]*id="verticals"[\s\S]*?<\/section>/, '');
      assert.ok(!/assets\/img\/logos\//.test(t), f + ' references a logo outside #verticals');
    }
    assert.ok(!/logos\//.test(read('assets/css/site.css')), 'site.css must not use logo images');
  });

  console.log('\nVerticals (data-driven)');

  await test('data/verticals.json lists the companies in order with exact contacts and socials', async () => {
    assert.ok(exists('data/verticals.json'), 'data/verticals.json is missing');
    assert.deepEqual(data.verticals.map((v) => v.id), VERTICALS.map((v) => v.id));
    for (const [i, v] of data.verticals.entries()) {
      const want = VERTICALS[i];
      assert.equal(v.name, want.name);
      assert.deepEqual(v.phones.map((p) => 'tel:' + p.tel), want.tels, v.id + ' phones');
      assert.deepEqual(v.socials.map((s) => s.url), want.socials, v.id + ' socials');
      for (const k of ['image', 'logo']) assert.ok(exists(v[k]), v.id + ': missing file ' + v[k]);
      assert.match(v.logo, /^assets\/img\/logos\//);
    }
    assert.ok(!/five sectors/i.test(JSON.stringify(data)), 'never say "five sectors"');
  });

  await test('Home renders every vertical in order, each with one logo inside its card', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    await verticalsReady(page);
    const cards = page.locator('#verticals [data-vertical]');
    assert.deepEqual(await cards.evaluateAll((cs) => cs.map((c) => c.dataset.vertical)), VERTICALS.map((v) => v.id));
    assert.deepEqual(await page.locator('#verticals [data-vertical] .vcard__name').allTextContents(), VERTICALS.map((v) => v.name));
    for (let i = 0; i < VERTICALS.length; i++) {
      const logos = cards.nth(i).locator('img[src*="assets/img/logos/"]');
      assert.equal(await logos.count(), 1, VERTICALS[i].id + ' logo count');
      assert.ok((await logos.getAttribute('alt')).length > 0, 'logo alt');
    }
    // the hero intro is the owner's own line (1 Dec); everywhere else the group is not capped at five
    const rest = await page.evaluate(() => [...document.querySelectorAll('body > :not(main), main > :not(.dive)')].map((e) => e.textContent).join(' '));
    assert.ok(!/five sectors/i.test(rest), 'never say "five sectors" outside the hero intro');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Adding an entry to the JSON adds a card; text is never parsed as HTML', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    const extra = { ...data.verticals[2], id: 'new-co', name: 'New Co <img src=x onerror="window.__xss=1">',
      tagline: '<b>bold</b>', image: 'javascript:alert(1)', socials: [{ network: 'Instagram', url: 'javascript:alert(1)' }],
      phones: [{ display: '<i>x</i>', tel: '+94761323607' }, { display: 'bad', tel: '"><script>' }] };
    await page.route('**/data/verticals.json', (r) => r.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ ...data, verticals: [...data.verticals, extra] }) }));
    await load(page, 'index.html');
    await page.locator('#verticals [data-vertical="new-co"]').waitFor();
    assert.equal(await page.locator('#verticals [data-vertical]').count(), VERTICALS.length + 1);
    const card = page.locator('[data-vertical="new-co"]');
    assert.equal(await card.locator('.vcard__name').textContent(), extra.name);
    assert.equal(await card.locator('b').count(), 0);
    await card.locator('.vcard__open').click();
    const dlg = page.locator('#verticals dialog.vdialog');
    await dlg.waitFor();
    assert.equal(await dlg.locator('a[href^="javascript:"]').count(), 0, 'javascript: link must be dropped');
    assert.deepEqual(await dlg.locator('a[href^="tel:"]').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['tel:+94761323607']);
    assert.equal(await dlg.locator('img[src^="javascript"]').count(), 0);
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Each vertical opens an accessible dialog with image, logo, text, its phone numbers and socials', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    await verticalsReady(page);
    for (const v of VERTICALS) {
      const btn = page.locator(`[data-vertical="${v.id}"] .vcard__open`);
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      const dlg = page.locator('#verticals dialog.vdialog[open]');
      await dlg.waitFor();
      assert.equal(await dlg.locator('.vdialog__name').textContent(), v.name);
      assert.ok(await dlg.getAttribute('aria-labelledby'), 'dialog is labelled');
      assert.equal(await dlg.locator('img[src*="assets/img/logos/"]').count(), 1, v.id + ' dialog logo');
      assert.ok(await dlg.locator('img:not([src*="logos/"])').count() >= 1, v.id + ' dialog photo');
      assert.deepEqual(await dlg.locator('a[href^="tel:"]').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), v.tels, v.id + ' tels');
      const socials = await dlg.locator('a[target="_blank"]').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.rel]));
      assert.deepEqual(socials.map((s) => s[0]), v.socials, v.id + ' socials');
      for (const [, rel] of socials) assert.ok(/noopener/.test(rel) && /noreferrer/.test(rel), 'rel');
      assert.ok(norm(await dlg.textContent()).length > 200, v.id + ' has a description');
      if (v.id === 'pure-spring' || v.id === 'invest-lanka' || v.id === 'cassandra') assert.match(await dlg.textContent(), /\+94 76 132 3607/);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog.vdialog[open]'));
      assert.equal(await page.evaluate(() => document.activeElement.closest('[data-vertical]') && document.activeElement.closest('[data-vertical]').dataset.vertical), v.id, 'focus returns to the card');
    }
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  console.log('\nContact');

  await test('#contact lists every phone (tel:), social, email, address and map link; external links are safe', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    const c = page.locator('#contact');
    const tels = await c.locator('a[href^="tel:"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const t of ALL_TELS) assert.ok(tels.includes(t), 'missing ' + t);
    for (const t of tels) assert.ok(ALL_TELS.includes(t), 'unexpected ' + t);
    const hrefs = await c.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const s of ALL_SOCIALS) assert.ok(hrefs.includes(s), 'missing social ' + s);
    assert.ok(hrefs.some((h) => h.startsWith('mailto:info@sahangroup.lk')), 'info email');
    assert.ok(hrefs.some((h) => h.startsWith('mailto:careers@sahangroup.lk')), 'careers email');
    assert.ok(hrefs.includes('https://maps.app.goo.gl/sbn6VAPjmVdvaw788'), 'map link');
    assert.match(norm(await c.textContent()), /136\/4 Minuwangoda Road, Miriswatta, Gampaha/);
    for (const label of ['+94 77 239 9049', '+94 33 223 3004', '+94 76 818 6454', '(033) 222 2221', '+94 76 132 3607'])
      assert.ok((await c.textContent()).includes(label), 'shows ' + label);
    await page.close();
  });

  await test('Every external link on every page opens in a new tab with rel="noopener noreferrer"', async () => {
    for (const p of PAGES) {
      const page = await newPage();
      await load(page, p);
      if (p === 'index.html') await verticalsReady(page);
      const ext = await page.$$eval('a[href^="http"]', (as) => as.map((a) => [a.getAttribute('href'), a.target, a.rel]));
      for (const [h, t, r] of ext) {
        assert.equal(t, '_blank', p + ' ' + h);
        assert.ok(/\bnoopener\b/.test(r) && /\bnoreferrer\b/.test(r), p + ' ' + h + ' rel=' + r);
      }
      await page.close();
    }
  });

  console.log('\nOld pages, headers, security');

  await test('about.html and verticals.html are gone and 301 to their Home sections', async () => {
    assert.ok(!exists('about.html') && !exists('verticals.html'));
    const toml = read('netlify.toml');
    for (const from of ['/about.html', '/about', '/verticals.html', '/verticals']) {
      const to = from.startsWith('/about') ? '/#about' : '/#verticals';
      const re = new RegExp('\\[\\[redirects\\]\\]\\s*from = "' + from.replace('.', '\\.') + '"\\s*to = "' + to + '"\\s*status = 301');
      assert.match(toml, re, 'redirect ' + from);
    }
    for (const f of htmlFiles(ROOT)) assert.ok(!/(about|verticals)\.html/.test(read(f)), f + ' still links to a removed page');
  });

  await test('Every local src/href/url() in HTML, CSS and admin resolves to a file on disk', async () => {
    const files = [...htmlFiles(ROOT), 'admin/admin.css', ...fs.readdirSync(path.join(ROOT, 'assets/css')).map((f) => 'assets/css/' + f)];
    const missing = [];
    for (const f of files) {
      const src = read(f);
      const refs = f.endsWith('.css')
        ? [...src.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1])
        : [...src.matchAll(/\b(?:src|href|poster)="([^"]+)"/g)].map((m) => m[1]);
      for (const raw of refs) {
        if (/^(https?:|mailto:|tel:|data:|#|javascript:)/.test(raw)) continue;
        const clean = raw.split('#')[0].split('?')[0];
        if (!clean) continue;
        const abs = clean.startsWith('/') ? path.join(ROOT, clean) : path.join(ROOT, path.dirname(f), clean);
        if (!fs.existsSync(abs)) missing.push(f + ' -> ' + raw);
      }
    }
    assert.deepEqual(missing, []);
  });

  await test('CSP and security headers in netlify.toml', async () => {
    const toml = read('netlify.toml');
    const has = (d) => assert.ok(CSP.split(';').map((s) => s.trim()).includes(d), 'CSP lacks ' + d);
    has("script-src 'self'");
    has("img-src 'self' data: https://images.higgs.ai");
    has("media-src 'self'"); assert.ok(!/media-src[^;]*https:/.test(CSP), 'no outside film host'); // both hero films are served from the site
    has("connect-src 'self' https://api.github.com https://images.higgs.ai");
    has("form-action 'self' mailto:");
    has("frame-src 'none'");
    has("worker-src 'none'");
    has("frame-ancestors 'none'");
    has("object-src 'none'");
    assert.ok(!/sha256-/.test(CSP), 'no script hashes');
    assert.match(toml, /Cross-Origin-Opener-Policy = "same-origin"/);
    assert.match(toml, /X-Permitted-Cross-Domain-Policies = "none"/);
    assert.match(toml, /Strict-Transport-Security = "max-age=63072000; includeSubDomains"/);
    assert.match(toml, /Permissions-Policy = "camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\), usb=\(\), browsing-topics=\(\)"/);
  });

  await test('No inline <script> blocks or on* attributes in any HTML file', async () => {
    for (const f of htmlFiles(ROOT)) {
      const t = read(f);
      for (const m of t.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        assert.match(m[1], /\bsrc=/, f + ': inline <script>');
        assert.equal(m[2].trim(), '', f + ': script with body');
      }
      assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(t), f + ': inline event handler');
    }
  });

  await test('CSS and JS links are cache-busted with ?v=20261228; old styles.css / main.js are not used by the site', async () => {
    for (const p of PAGES) {
      const t = read(p);
      for (const m of t.matchAll(/(?:href|src)="([^"]+\.(?:css|js)[^"]*)"/g)) assert.match(m[1], /\?v=20261228$/, p + ' ' + m[1]);
      assert.ok(!/styles\.css|main\.js/.test(t), p + ' still uses old assets');
    }
    assert.ok(!exists('assets/js/main.js'), 'main.js deleted');
  });

  await test('All pages load with zero console errors / CSP violations', async () => {
    for (const p of [...PAGES, 'does-not-exist']) {
      const page = await newPage({ viewport: { width: 1440, height: 900 } });
      await load(page, p);
      if (p === 'index.html') { await verticalsReady(page); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(300); }
      // the missing page itself answers 404 (as Netlify does); nothing else may fail
      const errs = p === 'does-not-exist' ? page.errors.filter((e) => !/status of 404/.test(e) || page.errors.indexOf(e) !== 0) : page.errors;
      assert.deepEqual(errs, [], p);
      await page.close();
    }
  });

  console.log('\nPhone layout + motion');

  for (const w of [360, 390]) {
    await test(`At ${w}px nothing on Home scrolls sideways`, async () => {
      const page = await newPage({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true });
      await load(page, 'index.html');
      await verticalsReady(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, 'horizontal overflow ' + over + 'px');
      await page.close();
    });
  }

  await test('Phone menu button opens a sheet with every link; Escape closes it; focus is managed', async () => {
    const page = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await load(page, 'index.html');
    assert.equal(await page.locator('header nav[aria-label="Primary"] a:not(.wordmark)').first().isVisible(), false, 'desktop links hidden on phone');
    const btn = page.locator('header .menu-toggle');
    assert.ok(await btn.isVisible());
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    const box = await btn.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, '44px tap target');
    await btn.click();
    const sheet = page.locator('#' + (await btn.getAttribute('aria-controls')));
    await page.waitForFunction((id) => { const s = document.getElementById(id); return s.open || !s.hidden; }, await btn.getAttribute('aria-controls'));
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    const links = await sheet.locator('a').evaluateAll((as) => as.filter((a) => a.offsetParent).map((a) => [a.textContent.trim(), a.getAttribute('href')]));
    for (const l of NAV) assert.ok(links.some((x) => x[0] === l[0] && x[1] === l[1]), 'sheet lacks ' + l);
    assert.ok(await page.evaluate((id) => document.getElementById(id).contains(document.activeElement), await btn.getAttribute('aria-controls')), 'focus moves into the sheet');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('menu-toggle'));
    assert.equal(await sheet.isVisible(), false);
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    // a link in the sheet closes it and navigates
    await btn.click();
    await sheet.locator('a[href="/#contact"]').click();
    await page.waitForFunction(() => location.hash === '#contact');
    assert.equal(await sheet.isVisible(), false);
    await page.close();
  });

  await test('Header turns solid after the hero', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    assert.equal(await page.locator('header.site-header').evaluate((h) => h.classList.contains('is-solid')), false);
    await page.evaluate(() => document.getElementById('about').scrollIntoView());
    await page.waitForFunction(() => document.querySelector('header.site-header').classList.contains('is-solid'));
    await page.close();
  });

  await test('Reveals animate in on scroll, and are visible at once with reduced motion', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    const hidden = await page.$$eval('#contact .reveal', (els) => els.filter((e) => getComputedStyle(e).opacity === '0').length);
    assert.ok(hidden > 0, 'off-screen reveals start hidden');
    await page.evaluate(() => document.getElementById('contact').scrollIntoView());
    await page.waitForFunction(() => [...document.querySelectorAll('#contact .reveal')].some((e) => e.classList.contains('is-in')));
    await page.close();

    const rm = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(rm, 'index.html');
    await verticalsReady(rm);
    const states = await rm.$$eval('.reveal', (els) => els.map((e) => [getComputedStyle(e).opacity, getComputedStyle(e).transform]));
    assert.ok(states.length > 5, 'page uses reveals');
    for (const [o, t] of states) { assert.equal(o, '1'); assert.equal(t, 'none'); }
    await rm.close();
  });

  console.log('\nHero: endless zoom dive');

  /* Indexing: 0-based PICTURES[k] is drawn at T = k + f; T = 4.1 opens on PICTURES[4] = spec #5 "The Crown". */
  const { PICTURES, pictureUrl } = await import(require('url').pathToFileURL(path.join(ROOT, 'assets/js/dive-data.js')).href);
  const diveT = (page) => page.$eval('.dive', (d) => parseFloat(d.dataset.t));
  async function diveReady(page) {
    await page.waitForFunction(() => document.querySelector('.dive').dataset.state === 'ready', null, { timeout: 15000 });
  }
  /* Reads one pixel of a real screenshot (the WebGL canvas included). */
  async function pixel(page, x, y) {
    const shot = (await page.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString('base64');
    return page.evaluate(async (src) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode();
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, shot);
  }

  await test('Hero is section.dive#top, 420vh tall with a sticky 100vh pin; sections follow in order', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    const dive = page.locator('section.dive#top[aria-label="Sahan Group"]');
    assert.equal(await dive.count(), 1);
    assert.match(norm(await dive.textContent()), /Sahan Group 25 years of proven trust\./);
    assert.deepEqual(await page.$$eval('main > section[id]', (s) => s.map((x) => x.id)), ['top', 'about', 'verticals', 'contact']);
    const m = await page.evaluate(() => {
      const d = document.querySelector('.dive'), pin = d.querySelector('.dive__pin');
      return { h: d.getBoundingClientRect().height, pinH: pin.getBoundingClientRect().height, pos: getComputedStyle(pin).position, top: getComputedStyle(pin).top };
    });
    assert.ok(Math.abs(m.h - 3780) < 2, 'dive height ' + m.h);
    assert.ok(Math.abs(m.pinH - 900) < 2, 'pin height ' + m.pinH);
    assert.equal(m.pos, 'sticky'); assert.equal(m.top, '0px');
    await page.close();
  });

  await test('About photos run as a timed slideshow with progress bars, dots and a pause button', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    const s = page.locator('#about [data-slides]');
    assert.equal(await s.count(), 1);
    const n = await s.locator('.slides__img').count();
    assert.ok(n >= 3, n + ' photos');
    assert.equal(await s.locator('.slides__img.is-active').count(), 1);
    assert.equal(await s.locator('.slides__dot').count(), n, 'one progress bar per photo');
    for (const alt of await s.locator('.slides__img').evaluateAll((l) => l.map((i) => i.alt))) assert.ok(alt.length > 10, 'alt ' + alt);
    const active = () => s.evaluate((r) => [...r.querySelectorAll('.slides__img')].findIndex((i) => i.classList.contains('is-active')));
    assert.equal(await active(), 0);
    // the timer bar finishing moves on to the next photo
    await s.evaluate((r) => r.querySelector('.slides__dot[aria-current="true"] .slides__fill').dispatchEvent(new Event('animationend', { bubbles: true })));
    assert.equal(await active(), 1);
    await s.locator('.slides__dot').nth(2).click();
    assert.equal(await active(), 2);
    assert.equal(await s.locator('.slides__dot').nth(2).getAttribute('aria-current'), 'true');
    const pause = s.locator('.slides__pause');
    assert.equal(await pause.getAttribute('aria-pressed'), 'false');
    await pause.click();
    assert.equal(await pause.getAttribute('aria-pressed'), 'true');
    assert.equal(await s.getAttribute('data-paused'), 'true');
    assert.equal(await s.locator('.slides__dot[aria-current="true"] .slides__fill').evaluate((f) => getComputedStyle(f).animationPlayState), 'paused');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('About sits on a dark band with a white heading (owner request 30 Nov)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page, 'index.html');
    const [color, bg] = await page.$eval('#about-title', (h) => [getComputedStyle(h).color, getComputedStyle(h.closest('#about')).backgroundColor]);
    assert.equal(color, 'rgb(255, 255, 255)');
    const [r, g, b] = bg.match(/\d+/g).map(Number);
    assert.ok(r + g + b < 150, 'About background is dark, got ' + bg);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Dive: WebGL 2 canvas draws the pictures, loader goes, opening copy is right and there are no cards', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    assert.ok(await page.locator('.dive__loader').isVisible(), 'loader shows while the 512 px pictures arrive');
    await diveReady(page);
    // read T first: the dive drifts on while the checks below run, so a slow machine would overshoot
    const t = await diveT(page);
    assert.ok(t >= 4.1 && t < 4.6, 'opens at T = 4.1, got ' + t);
    assert.ok(await page.$eval('.dive__canvas', (c) => c.getContext('webgl2') instanceof WebGL2RenderingContext), 'webgl2');
    await page.waitForFunction(() => { const l = document.querySelector('.dive__loader'); return !l || getComputedStyle(l).visibility === 'hidden' || l.hidden; }, null, { timeout: 3000 });
    // fixed Sahan intro (owner request 1 Dec): no changing chapter headline
    assert.deepEqual(await page.$$eval('.dive__meta span', (s) => s.map((x) => x.textContent.trim())), ['Est. 2001 · Gampaha']);
    assert.equal(norm(await page.textContent('h1.dive__headline')), 'Sahan Group 25 years of proven trust.');
    // "Sahan Group" is highlighted at the same size as the rest of the headline (owner request 1 Dec)
    const hl = await page.$eval('h1.dive__headline', (h) => { const b = h.querySelector('.dive__brand'), cs = getComputedStyle(b);
      return { same: cs.fontSize === getComputedStyle(h).fontSize, color: cs.color, rest: getComputedStyle(h).color, text: b.textContent.trim() }; });
    assert.equal(hl.text, 'Sahan Group'); assert.ok(hl.same, 'same size'); assert.notEqual(hl.color, hl.rest, 'highlighted');
    // shown in full caps (owner request 1 Dec); the text stays mixed case so screen readers say it as words
    assert.equal(await page.$eval('.dive__brand', (b) => getComputedStyle(b).textTransform), 'uppercase');
    assert.deepEqual(await page.$$eval('.dive__sectors li', (l) => l.map((x) => x.textContent.trim())), ['Real estate', 'Hospitality', 'F&B', 'Financial services', 'Logistics']);
    assert.equal(norm(await page.textContent('.dive__lede')), 'Five sectors, one group. A quarter century of delivery behind every one.');
    assert.equal(await page.locator('.dive__label').count(), 0, 'no chapter label');
    assert.equal(await page.locator('.dive__card, .dive__cards').count(), 0, 'no white cards over the hero (owner request 30 Nov)');
    assert.match(norm(await page.textContent('.dive__hint')), /^scroll now ?see who we are$/i);
    assert.ok(await page.locator('.dive__ruler').isVisible(), 'ruler on desktop');
    // the canvas really draws a picture (not the #0d1420 loading background)
    const [r, g, b] = await pixel(page, 720, 450);
    assert.ok(Math.abs(r - 13) + Math.abs(g - 20) + Math.abs(b - 32) > 30, 'centre pixel is still the night background: ' + [r, g, b]);
    // drifts inward on its own
    await page.waitForTimeout(1200);
    assert.ok((await diveT(page)) > t, 'drifts inward');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Header over the hero: white Helvetica 13px/500 links; normal header on the hidden Properties page', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    const st = await page.$eval('.site-header .nav__list > .nav__item > a[href="/careers.html"]', (a) => { const c = getComputedStyle(a); return [c.fontSize, c.fontWeight, c.color]; });
    assert.deepEqual(st, ['13px', '500', 'rgb(255, 255, 255)']);
    assert.equal(await page.$eval('.site-header', (h) => getComputedStyle(h).paddingTop), '30px');
    await page.close();
    const other = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(other, 'properties.html');
    assert.notEqual(await other.$eval('.site-header .nav__list > .nav__item > a[href="/careers.html"]', (a) => getComputedStyle(a).fontSize), '13px');
    await other.close();
  });

  await test('Wheel dives in (T rises) and the page still scrolls on to #about', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    await diveReady(page);
    const t0 = await diveT(page);
    await page.mouse.move(720, 450);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(40); }
    await page.waitForTimeout(1500);
    const t1 = await diveT(page);
    assert.ok(t1 - t0 > 0.6, `T ${t0} -> ${t1}`);
    assert.ok(await page.evaluate(() => scrollY) > 0, 'page scrolled too (wheel is never cancelled)');
    assert.equal(await page.$eval('.dive__hint', (h) => getComputedStyle(h).opacity), '1', 'scroll cue stays while there is more of the loop to see');
    for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(30); }
    await page.waitForFunction(() => document.getElementById('about').getBoundingClientRect().top < 120, null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelector('.dive').dataset.running === '0', null, { timeout: 5000 });
    // back up: rendering resumes
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForFunction(() => document.querySelector('.dive').dataset.running === '1', null, { timeout: 5000 });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Reduced motion: no drift; Space pauses and resumes the drift', async () => {
    const rm = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(rm, 'index.html');
    await diveReady(rm);
    const a = await diveT(rm); await rm.waitForTimeout(1100); const b = await diveT(rm);
    assert.equal(a, b, 'reduced motion: T must not drift');
    assert.deepEqual(rm.errors, []);
    await rm.close();

    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    await diveReady(page);
    await page.keyboard.press('Space');
    await page.waitForTimeout(2600);
    const p0 = await diveT(page); await page.waitForTimeout(1000); const p1 = await diveT(page);
    assert.ok(Math.abs(p1 - p0) < 0.01, `paused, yet T moved ${p0} -> ${p1}`);
    assert.equal(await page.evaluate(() => scrollY), 0, 'Space does not scroll the page while it pauses the dive');
    await page.keyboard.press('Space');
    await page.waitForTimeout(1500);
    assert.ok((await diveT(page)) > p1 + 0.03, 'Space resumes the drift');
    // PageDown scrolls the page, and the scroll alone moves the dive (no second push from the key)
    const k0 = await diveT(page);
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(1500);
    const moved = (await diveT(page)) - k0, expected = (await page.evaluate(() => scrollY)) * 14.1 / 2880;
    assert.ok(expected > 1 && Math.abs(moved - expected) < 0.6, `PageDown moved ${moved}, the scroll is worth ${expected}`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  /* The cue is on screen and does not touch any of the intro copy. */
  async function cueClear(page) {
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dive__hint')).opacity === '1', null, { timeout: 5000 });
    const m = await page.evaluate(() => {
      const c = document.querySelector('.dive__hint').getBoundingClientRect();
      const hit = [...document.querySelectorAll('.dive__story > *')].filter((e) => {
        const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect();
        return b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top;
      }).map((e) => e.className);
      return { hit, inside: c.width > 0 && c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight };
    });
    assert.deepEqual(m, { hit: [], inside: true });
  }

  await test('At 1200 and 1440 wide the scroll cue is clear of the intro', async () => {
    for (const width of [1200, 1440]) {
      const page = await newPage({ viewport: { width, height: 800 } });
      await load(page, 'index.html');
      await diveReady(page);
      await cueClear(page);
      await page.close();
    }
  });

  for (const [name, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    await test(`Scrolling the hero reaches Kaze, then Pure Spring, before About covers it (${name})`, async () => {
      const page = await newPage(opts);
      await load(page, 'index.html');
      await diveReady(page);
      const seen = new Set();
      const runway = await page.evaluate(() => document.querySelector('.dive').offsetHeight - innerHeight);
      for (let i = 1; i <= 24; i++) {
        await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), (runway * i) / 24);
        await page.waitForTimeout(350);
        seen.add(Math.round(await diveT(page)) % PICTURES.length);
      }
      assert.ok(seen.has(17), 'Kaze seen, got ' + [...seen]); assert.ok(seen.has(18), 'Pure Spring seen, got ' + [...seen]);
      assert.equal(await page.evaluate(() => document.getElementById('about').getBoundingClientRect().top >= innerHeight - 40), true, 'hero still on screen');
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.dive__hint')).opacity === '0', null, { timeout: 3000 });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.dive__hint')).opacity === '1', null, { timeout: 3000 });
      assert.deepEqual(page.errors, []);
      await page.close();
    });
  }

  await test('Scrolling while the pictures load still counts once the dive starts', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    let release; const gate = new Promise((r) => { release = r; });
    await page.route('https://images.higgs.ai/**', async (r) => { await gate; await r.fallback(); });
    await load(page, 'index.html');
    await page.evaluate(() => window.scrollTo({ top: 2880, behavior: 'instant' }));
    await page.waitForTimeout(200);
    release();
    await diveReady(page);
    await page.waitForFunction(() => parseFloat(document.querySelector('.dive').dataset.t) >= 18, null, { timeout: 4000 });
    await page.close();
  });

  await test('Pictures that never answer: the still keeps the short runway after 30 s', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await page.clock.install();
    await page.route('https://images.higgs.ai/**', () => {});
    await load(page, 'index.html');
    await page.clock.runFor(31000);
    assert.equal(await page.evaluate(() => document.querySelector('.dive').offsetHeight / innerHeight), 2.2);
    await page.close();
  });

  await test('At 1024x768 the scroll cue shows, clear of the intro', async () => {
    const page = await newPage({ viewport: { width: 1024, height: 768 } });
    await load(page, 'index.html');
    await diveReady(page);
    await cueClear(page);
    await page.close();
  });

  await test('At 390px the ruler is hidden, the scroll cue shows, wordmark centred', async () => {
    const page = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await load(page, 'index.html');
    await diveReady(page);
    assert.equal(await page.locator('.dive__ruler').isVisible(), false);
    await cueClear(page);
    const wm = await page.locator('.site-header .nav > .wordmark').boundingBox();
    assert.ok(Math.abs(wm.x + wm.width / 2 - 195) < 2, 'wordmark centred');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 0, 'no sideways scroll');
    // the canvas is capped at DPR 2
    assert.equal(await page.$eval('.dive__canvas', (c) => c.width), 780);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Hero intro stays put while diving past picture #18 (no chapter swap)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, 'index.html');
    await diveReady(page);
    while ((await diveT(page)) < 18) {
      await page.evaluate(() => window.scrollBy({ top: 240, behavior: 'instant' }));
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1200);
    assert.equal(norm(await page.textContent('h1.dive__headline')), 'Sahan Group 25 years of proven trust.');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('A few pictures failing: the dive still runs (missing ones drawn from the picture before)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, failImages: [6, 20] });
    await load(page, 'index.html');
    await diveReady(page);
    const [r, g, b] = await pixel(page, 720, 450);
    assert.ok(Math.abs(r - 13) + Math.abs(g - 20) + Math.abs(b - 32) > 30, 'centre is drawn: ' + [r, g, b]);
    await page.close();
  });

  await test('Pictures failing: static fallback and the loader is gone within 6 s', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, failImages: true });
    const t0 = Date.now();
    await load(page, 'index.html');
    await page.waitForFunction(() => document.querySelector('.dive').dataset.state === 'fallback', null, { timeout: 6000 });
    await page.waitForFunction(() => { const l = document.querySelector('.dive__loader'); return getComputedStyle(l).visibility === 'hidden'; }, null, { timeout: 6000 });
    assert.ok(Date.now() - t0 < 6500, 'loader gone after ' + (Date.now() - t0) + ' ms');
    assert.ok(await page.locator('.dive__fallback').isVisible());
    assert.equal(await page.evaluate(() => document.querySelector('.dive').offsetHeight / innerHeight), 2.2, 'a still picture keeps the short runway');
    assert.equal(norm(await page.textContent('.dive__headline')), 'Sahan Group 25 years of proven trust.');
    const real = page.errors.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
    assert.deepEqual(real, []);
    await page.close();
  });
};
