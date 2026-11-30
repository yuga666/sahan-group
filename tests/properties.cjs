/* Properties page: AVORA Residences — 3D walk-through, layouts, location, enquiry, portfolio. */
'use strict';
const assert = require('assert/strict');

/* Photos in the 3D walk-through, in order (assets/img/avora-brochure/<name>.webp, -800 for small screens). */
const WALK = ['tower-day', 'living-lounge', 'living-dining', 'rooftop-pool', 'sky-gym', 'garden-walk',
  'bedroom-suite', 'dressing', 'night-aerial', 'skyline-panorama'];
/* Exact floor areas from docs/AVORA-FACTS.md. */
const LAYOUTS = {
  '2 bedroom': [['Unit A', '753.2'], ['Unit D', '780.1']],
  '3 bedroom': [['Unit B', '1,530.0'], ['Unit C', '1,100.0']],
  '4 bedroom': [['Unit F', '2,152.0'], ['Unit E', '1,883.3']]
};
const NEARBY = {
  Healthcare: [['General Hospital', '2.5 km'], ['Nawaloka Hospital', '2.5 km'], ['Sethma Hospital', '2.5 km']],
  Shopping: [['Spar', '800 m'], ['Cargills', '950 m'], ['Cargills Yakkala', '1.5 km'], ['Keells Miriswatta', '1.5 km'],
    ['Keells Yakkala', '2.5 km'], ['Cargills Square', '2.5 km'], ['Keells Gampaha', '3.5 km']],
  Education: [['Sussex', '350 m'], ['Bandaranayake College', '1.9 km'], ['Holy Cross College', '2.2 km'], ['Royal Institute', '2.2 km'],
    ['Wycherley International School', '2.5 km'], ['Lyceum International School', '4.4 km']]
};
const norm = (s) => s.replace(/\s+/g, ' ').trim();
/* AVORA's own address (brochure), not the group head office. */
const AVORA_MAP = 'https://www.google.com/maps/search/?api=1&query=136%2F4%20Gampaha%20Road%2C%20Miriswatta%2C%20Sri%20Lanka';
/* Statements that are not in docs/AVORA-FACTS.md and must not reappear. */
const INVENTED = [/first residence/i, /parking below/i, /small community/i, /from the piles up/i, /fitness space with a view/i,
  /short drive away/i, /Floors above/i, /Private apartments/i, /slender/i, /timber, stone and glass/i, /Sahan Homes/,
  /Open, bright rooms that flow together/i, /Rooms made for rest/i, /Fine finishes, from flooring to fittings/i];

module.exports = async function ({ BASE, read, test, newPage }) {
  const URL_ = BASE + 'properties.html';
  const load = (page, hash = '') => page.goto(URL_ + hash, { waitUntil: 'load' });
  /* translateZ of the walk's world container, read from its computed matrix3d. */
  const worldZ = (page) => page.$eval('.walk__world', (w) => {
    const t = getComputedStyle(w).transform;
    if (t === 'none') return 0;
    const m = t.match(/matrix3d\(([^)]+)\)/);
    return m ? parseFloat(m[1].split(',')[14]) : 0;
  });
  const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  async function scrollWalk(page, f) {
    await page.evaluate((f) => {
      const s = document.querySelector('.walk');
      const top = s.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + (s.offsetHeight - innerHeight) * f, behavior: 'instant' });
    }, f);
    await settle(page);
    await page.waitForTimeout(80);
    await settle(page);
  }

  console.log('\nProperties: AVORA Residences');

  await test('AVORA hero: title, tagline, key facts, CTAs; every section is on the page', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    const hero = page.locator('main > section.avora-hero#avora');
    // the AVORA logo itself (from the brochure, unaltered) is the title
    const logo = hero.locator('h1 img.avora-hero__logo');
    assert.equal(await logo.getAttribute('alt'), 'AVORA Residences');
    assert.match(await logo.getAttribute('src'), /\/assets\/img\/avora\/avora-logo-light\.svg$/);
    assert.ok(await logo.evaluate((i) => i.complete && i.naturalWidth > 0), 'logo loads');
    // rooftop and house photos run as a timed slideshow, rooftop terrace first
    const srcs = await hero.locator('[data-slides] .slides__img').evaluateAll((l) => l.map((i) => i.getAttribute('src')));
    assert.ok(srcs.length >= 5, srcs.length + ' hero photos');
    assert.match(srcs[0], /rooftop-terrace/);
    assert.equal(await hero.locator('.slides__dot').count(), srcs.length);
    assert.match(norm(await hero.textContent()), /Away from the rush\. Close to what matters\./);
    const chips = await hero.locator('.chips li').evaluateAll((l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    for (const c of ['Gampaha', '10 floors', '24 apartments', '2, 3 & 4 bedrooms', 'From LKR 24M', 'Completion 2029'])
      assert.ok(chips.includes(c), 'chip ' + c + ' in ' + JSON.stringify(chips));
    assert.equal(await hero.locator('a[href="#enquire"]').count(), 1, 'Register interest CTA');
    assert.equal(await hero.locator('a[href="#layouts"]').count(), 1, 'View layouts CTA');
    // "Step inside" closes the page (owner request 1 Dec)
    const ids = await page.$$eval('main > section', (s) => s.map((x) => x.id || '(no id)'));
    assert.equal(ids[ids.length - 1], 'walk', 'walk is last: ' + ids.join(','));
    for (const id of ['layouts', 'location', 'enquire', 'portfolio'])
      assert.equal(await page.locator('main section#' + id).count(), 1, '#' + id);
    const html = read('properties.html');
    assert.ok(html.includes('/assets/css/properties.css?v=20261201'), 'properties.css cache-busted');
    assert.ok(html.includes('/assets/js/avora.js?v=20261201'), 'avora.js cache-busted');
    assert.ok(html.includes('/assets/js/properties.js?v=20261201'), 'properties.js cache-busted');
    await page.close();
  });

  await test('Only the AVORA logo (owner request 1 Dec) and the Sahan Group logo appear on the Properties page', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    await page.locator('[data-portfolio] .pcard').first().waitFor();
    const bad = await page.$$eval('img, source', (els) => els.map((e) => e.currentSrc || e.src || e.srcset).filter((s) => /logos\/|mark-(dark|light)/i.test(s)));
    assert.deepEqual(bad, []);
    assert.equal(await page.locator('img[src*="avora-logo"]').count(), 1, 'AVORA logo once, in the hero');
    for (const f of ['properties.html', 'assets/css/properties.css', 'assets/js/avora.js'])
      assert.ok(!/logos\/|(?<!(group|avora)-)logo-(dark|light)|logo-stacked|mark-(dark|light)/.test(read(f)), f + ' references a logo');
    await page.close();
  });

  await test('Copy states only facts from AVORA-FACTS.md; fact labels are literal; enquiry address matches the map', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    await page.locator('[data-portfolio] .pcard').first().waitFor();
    const text = norm(await page.textContent('main'));
    for (const re of INVENTED) assert.ok(!re.test(text), 'invented claim on the page: ' + re);
    assert.deepEqual(await page.$$eval('.fact__label', (l) => l.map((x) => x.textContent.trim())), ['Floors', 'Apartments', 'Starting price', 'Completion']);
    assert.match(text, /secure parking/i);
    assert.match(norm(await page.textContent('#enquire address')), /136\/4, Gampaha Road, Miriswatta/);
    assert.equal(await page.locator('#enquire a[href="' + AVORA_MAP + '"]').count(), 1, 'address links to its map');
    const json = JSON.parse(read('data/properties.json')).properties.find((p) => p.id === 'avora-residences');
    assert.equal(json.type, 'Residential development · Sahan Group');
    for (const re of INVENTED) assert.ok(!re.test(JSON.stringify(json)), 'invented claim in properties.json: ' + re);
    await page.close();
  });

  await test('walkState maths: z rises monotonically, opacity and fog stay in [0,1], index stays in 1..n', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    const r = await page.evaluate(async () => {
      const { walkState } = await import('/assets/js/avora.js?v=20261201');
      const out = { mono: true, range: true, index: true, ends: [] };
      for (const [n, gap, focus] of [[10, 1100, 520], [2, 760, 180], [5, 900, 0]]) {
        let last = -Infinity;
        for (let i = 0; i <= 200; i++) {
          const s = walkState(i / 200, n, gap, focus);
          if (s.z < last - 1e-9) out.mono = false;
          last = s.z;
          if (![...s.opacity, ...s.fog].every((v) => v >= 0 && v <= 1)) out.range = false;
          if (s.index < 1 || s.index > n) out.index = false;
        }
        out.ends.push([walkState(0, n, gap, focus).z, walkState(1, n, gap, focus).z, (n - 1) * gap - focus, -focus]);
        const a = walkState(-1, n, gap, focus), b = walkState(2, n, gap, focus);
        if (a.z !== -focus || b.z !== (n - 1) * gap - focus) out.ends.push('clamp failed');
      }
      return out;
    });
    assert.ok(r.mono, 'z must never go back'); assert.ok(r.range, 'opacity/fog out of range'); assert.ok(r.index, 'index out of range');
    for (const e of r.ends) { assert.ok(Array.isArray(e), String(e)); assert.ok(Math.abs(e[0] - e[3]) < 1e-6 && Math.abs(e[1] - e[2]) < 1e-6, String(e)); }
    await page.close();
  });

  console.log('\n3D walk-through');

  await test('Walk renders every chosen photo with -800 srcset and a brochure caption', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    const items = await page.$$eval('.walk__item', (fs) => fs.map((f) => ({
      src: f.querySelector('img').getAttribute('src'), srcset: f.querySelector('img').getAttribute('srcset') || '',
      sizes: f.querySelector('img').getAttribute('sizes') || '', alt: f.querySelector('img').alt, cap: f.querySelector('figcaption').textContent.trim()
    })));
    assert.equal(items.length, WALK.length);
    items.forEach((it, i) => {
      assert.ok(it.src.endsWith('avora-brochure/' + WALK[i] + '.webp'), it.src);
      assert.ok(it.srcset.includes(WALK[i] + '-800.webp 800w'), 'srcset ' + it.srcset);
      assert.ok(it.sizes, 'sizes');
      assert.ok(it.alt.length > 8, 'alt');
      assert.ok(it.cap.length > 4, 'caption');
    });
    const caps = items.map((i) => i.cap).join(' ');
    for (const h of ['Designed to Feel Different.', 'Above the Everyday.', 'Space for Your Own Rhythm.']) assert.ok(caps.includes(h), h);
    await page.close();
  });

  await test('Scrolling flies the camera forward: world translateZ rises, photos fade in from fog, progress moves', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    await page.waitForSelector('.walk.is-3d');
    await scrollWalk(page, 0);
    const z0 = await worldZ(page);
    const op0 = await page.$$eval('.walk__item', (fs) => fs.map((f) => +getComputedStyle(f).opacity));
    assert.ok(op0[0] > 0.9, 'first photo visible at the start, got ' + op0[0]);
    assert.ok(op0[op0.length - 1] < 0.05, 'last photo hidden in fog at the start, got ' + op0[op0.length - 1]);
    await scrollWalk(page, 0.5);
    const z1 = await worldZ(page);
    assert.ok(z1 > z0 + 500, `translateZ should rise: ${z0} -> ${z1}`);
    const op1 = await page.$$eval('.walk__item', (fs) => fs.map((f) => +getComputedStyle(f).opacity));
    assert.ok(op1[0] < 0.05, 'first photo has passed the camera, got ' + op1[0]);
    assert.ok(op1.some((o) => o > 0.9), 'a middle photo is in view');
    const p1 = await page.$eval('.walk__progress', (p) => +p.getAttribute('data-progress'));
    assert.ok(p1 > 0.4 && p1 < 0.6, 'progress ' + p1);
    await scrollWalk(page, 1);
    const z2 = await worldZ(page);
    assert.ok(z2 > z1, `translateZ keeps rising: ${z1} -> ${z2}`);
    const opEnd = await page.$$eval('.walk__item', (fs) => fs.map((f) => +getComputedStyle(f).opacity));
    assert.ok(opEnd[opEnd.length - 1] > 0.9, 'last photo in view at the end');
    assert.match(await page.$eval('.walk__count', (c) => c.textContent), /10\s*\/\s*10/);
    assert.ok(await page.$eval('.walk__world', (w) => getComputedStyle(w).willChange.includes('transform')), 'will-change: transform');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Reduced motion: no 3D transform, every photo visible in a stacked gallery; counters show final values', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    await page.waitForTimeout(200);
    assert.equal(await page.$eval('.walk', (s) => s.classList.contains('is-3d')), false);
    assert.equal(await page.$eval('.walk__world', (w) => getComputedStyle(w).transform), 'none');
    const st = await page.$$eval('.walk__item', (fs) => fs.map((f) => {
      const r = f.getBoundingClientRect(); const cs = getComputedStyle(f);
      return { o: cs.opacity, v: cs.visibility, t: cs.transform, w: r.width, h: r.height };
    }));
    assert.equal(st.length, WALK.length);
    for (const s of st) { assert.equal(s.o, '1'); assert.equal(s.v, 'visible'); assert.equal(s.t, 'none'); assert.ok(s.w > 200 && s.h > 100, JSON.stringify(s)); }
    const counts = await page.$$eval('[data-count]', (c) => c.map((x) => [x.textContent.trim(), x.dataset.count]));
    assert.ok(counts.length >= 2, 'uses counters');
    for (const [t, v] of counts) assert.equal(t, v);
    await page.close();
  });

  await test('Counters count up to their final values when scrolled into view', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    const before = await page.$$eval('[data-count]', (c) => c.map((x) => x.textContent.trim()));
    assert.ok(before.includes('2029'), 'the year is never counted (would read like another date): ' + before);
    await page.locator('[data-count]').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-count]')].every((c) => c.textContent.trim() === c.dataset.count), null, { timeout: 5000 });
    await page.close();
  });

  for (const w of [360, 390]) {
    await test(`At ${w}px (touch) the walk works and nothing scrolls sideways`, async () => {
      const page = await newPage({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true });
      await load(page);
      await page.waitForSelector('.walk.is-3d');
      await scrollWalk(page, 0);
      await page.waitForFunction(() => [...document.querySelectorAll('.walk__item img')].filter((i) => i.currentSrc).length >= 5);
      const srcs = await page.$$eval('.walk__item img', (is) => is.map((i) => i.currentSrc));
      assert.ok(srcs.filter((s) => /-800\.webp/.test(s)).length >= 5, 'small screens use the -800 photos: ' + srcs.join(' '));
      for (const f of [0, 0.3, 0.7, 1]) {
        await scrollWalk(page, f);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 0, `overflow ${over}px at walk ${f}`);
      }
      assert.ok(await worldZ(page) > 1000, 'touch scroll moves the camera');
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await settle(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, 'overflow at the bottom ' + over);
      await page.close();
    });
  }

  console.log('\nLayouts, plans, location');

  await test('Layout tabs switch by click and arrow keys and show the exact floor areas', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#layouts');
    const tabs = page.locator('#layouts [role="tablist"] [role="tab"]');
    assert.deepEqual((await tabs.allTextContents()).map(norm), ['2 bedroom', '3 bedroom', '4 bedroom']);
    const visible = () => page.$$eval('#layouts [role="tabpanel"]:not([hidden]) .unit', (us) => us.map((u) => [u.querySelector('.unit__name').textContent.trim(), u.dataset.area]));
    const uniq = (a) => a.filter((x, i) => a.findIndex((y) => y[0] === x[0]) === i);
    const selected = () => page.$eval('#layouts [role="tab"][aria-selected="true"]', (t) => t.textContent.trim());
    assert.equal(await selected(), '2 bedroom');
    assert.deepEqual(uniq(await visible()), LAYOUTS['2 bedroom']);
    assert.equal(await page.locator('#layouts [role="tabpanel"]:visible').count(), 1);
    await tabs.nth(1).click();
    assert.equal(await selected(), '3 bedroom');
    assert.deepEqual(uniq(await visible()), LAYOUTS['3 bedroom']);
    await page.keyboard.press('ArrowRight');
    assert.equal(await selected(), '4 bedroom');
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), '4 bedroom');
    assert.deepEqual(uniq(await visible()), LAYOUTS['4 bedroom']);
    await page.keyboard.press('ArrowRight');
    assert.equal(await selected(), '2 bedroom', 'wraps around');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await selected(), '4 bedroom');
    await page.keyboard.press('Home');
    assert.equal(await selected(), '2 bedroom');
    const tabAttrs = await tabs.evaluateAll((ts) => ts.map((t) => [t.getAttribute('tabindex'), !!document.getElementById(t.getAttribute('aria-controls'))]));
    assert.deepEqual(tabAttrs, [['0', true], ['-1', true], ['-1', true]]);
    assert.match(norm(await page.textContent('#layouts')), /Layout is for visual representation only/);
    // every unit lists floors and its area in sq.ft
    const units = await page.$$eval('#layouts .unit', (us) => us.map((u) => u.textContent.replace(/\s+/g, ' ')));
    for (const u of units) { assert.match(u, /Floor/); assert.match(u, /sq\.?\s?ft/i); }
    await page.close();
  });

  await test('A floor plan opens large in a dialog; Escape closes it and focus returns', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#layouts');
    const btn = page.locator('#layouts [role="tabpanel"]:not([hidden]) .unit__plan').first();
    await btn.click();
    const dlg = page.locator('dialog.plan-dialog');
    await page.waitForFunction(() => document.querySelector('dialog.plan-dialog').open);
    assert.match(await dlg.locator('img').getAttribute('src'), /avora-brochure\/plan-unit-a\.webp$/);
    assert.match(norm(await dlg.textContent()), /Unit A/);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.plan-dialog').open);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('unit__plan')), true, 'focus back on the plan button');
    await page.close();
  });

  await test('Location lists nearby places by group with distances and links to Google Maps (no embed)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#location');
    const groups = await page.$$eval('#location .nearby__group', (gs) => gs.map((g) => ({
      title: g.querySelector('h3').textContent.trim(),
      items: [...g.querySelectorAll('li')].map((li) => [li.querySelector('.nearby__name').textContent.trim(), li.querySelector('.nearby__dist').textContent.trim()])
    })));
    assert.deepEqual(groups.map((g) => g.title), Object.keys(NEARBY));
    for (const g of groups) assert.deepEqual(g.items, NEARBY[g.title], g.title);
    assert.match(norm(await page.textContent('#location')), /Connected to Growth/);
    assert.match(norm(await page.textContent('#location')), /from 350 m to 4\.4 km/);
    assert.equal(await page.locator('a[href*="maps.app.goo.gl/sbn6VAPjmVdvaw788"]').count(), 1, 'the HQ map link appears only in the footer');
    const map = page.locator('#location a[href="' + AVORA_MAP + '"]');
    assert.equal(await map.count(), 1);
    assert.equal(await map.getAttribute('target'), '_blank');
    assert.equal(await map.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(await page.locator('iframe').count(), 0);
    await page.close();
  });

  await test('No specification section (owner request 1 Dec)', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    assert.equal(await page.locator('#specification, .spec').count(), 0);
    const t = norm(await page.textContent('main'));
    for (const s of ['Plaster', 'RCC pile foundation', 'Kevilton', 'Alumex', 'quartz top', 'waterproofing']) assert.ok(!t.includes(s), s + ' still shown');
    assert.equal(await page.locator('a[href="#specification"]').count(), 0);
    await page.close();
  });

  console.log('\nEnquire');

  await test('Contact links are exact: two phones, email, website', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#enquire');
    const tel = await page.$$eval('#enquire a[href^="tel:"]', (as) => as.map((a) => [a.getAttribute('href'), a.textContent.replace(/\s+/g, ' ').trim()]));
    assert.deepEqual(tel.map((t) => t[0]), ['tel:+94777323607', 'tel:+94761323607']);
    assert.ok(tel[0][1].includes('077 732 3607') && tel[1][1].includes('076 132 3607'), JSON.stringify(tel));
    assert.equal(await page.locator('#enquire a[href="mailto:avoraresidence@gmail.com"]').count(), 1);
    const web = page.locator('#enquire a[href="https://www.avoraresidence.lk"]');
    assert.equal(await web.count(), 1);
    assert.match(await web.textContent(), /www\.avoraresidence\.lk/);
    assert.equal(await web.getAttribute('target'), '_blank');
    assert.equal(await web.getAttribute('rel'), 'noopener noreferrer');
    await page.close();
  });

  await test('Enquiry form validates accessibly and composes a mailto with the encoded fields', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#enquire');
    // Catch the mail link instead of letting the browser try to open a mail app.
    await page.evaluate(() => {
      window.__mailto = [];
      addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a && a.closest('form')) { e.preventDefault(); window.__mailto.push(a.href); } }, true);
    });
    const form = page.locator('#enquire form');
    await form.locator('button[type="submit"]').click();
    assert.equal(await page.evaluate(() => document.activeElement.name), 'name', 'focus moves to the first problem');
    for (const f of ['name', 'phone']) {
      const inp = form.locator(`[name="${f}"]`);
      assert.equal(await inp.getAttribute('aria-invalid'), 'true', f);
      const id = (await inp.getAttribute('aria-describedby')).split(/\s+/).find((x) => /error/.test(x));
      assert.ok(norm(await page.locator('#' + id).textContent()).length > 3, f + ' error text');
    }
    assert.deepEqual(await page.evaluate(() => window.__mailto), []);
    await form.locator('[name="name"]').fill('Nimal & Co <test>');
    await form.locator('[name="phone"]').fill('077 123 4567');
    await form.locator('[name="email"]').fill('not-an-email');
    await form.locator('button[type="submit"]').click();
    assert.equal(await form.locator('[name="email"]').getAttribute('aria-invalid'), 'true');
    assert.equal(await form.locator('[name="name"]').getAttribute('aria-invalid'), 'false');
    assert.deepEqual(await page.evaluate(() => window.__mailto), []);
    await form.locator('[name="email"]').fill('nimal@example.com');
    await form.locator('[name="unit"]').selectOption({ label: '3 bedroom' });
    await form.locator('[name="message"]').fill('Is the rooftop pool open to all residents?');
    await form.locator('button[type="submit"]').click();
    await page.waitForFunction(() => window.__mailto.length === 1);
    const href = await page.evaluate(() => window.__mailto[0]);
    assert.ok(href.startsWith('mailto:avoraresidence@gmail.com?subject='), href);
    const q = new URLSearchParams(href.split('?')[1].replace(/\+/g, '%2B'));
    assert.equal(q.get('subject'), 'AVORA enquiry – Nimal & Co <test>');
    const body = q.get('body');
    for (const s of ['Nimal & Co <test>', '077 123 4567', 'nimal@example.com', '3 bedroom', 'Is the rooftop pool open to all residents?']) assert.ok(body.includes(s), s + ' in ' + body);
    assert.ok(href.includes(encodeURIComponent('Nimal & Co <test>')), 'name is percent-encoded');
    assert.ok(!/[ <>]/.test(href), 'no raw spaces or brackets in the href');
    await page.close();
  });

  console.log('\nPortfolio (data/properties.json)');

  await test('Portfolio renders AVORA from data/properties.json; its link lands on the AVORA hero', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page, '#portfolio');
    const card = page.locator('[data-portfolio] .pcard[data-property="avora-residences"]');
    await card.waitFor();
    assert.equal(await page.locator('[data-portfolio] .pcard').count(), 1);
    assert.equal(norm(await card.locator('.pcard__name').textContent()), 'AVORA Residences');
    const href = await card.locator('a.pcard__cta').getAttribute('href');
    assert.equal(href, '#avora');
    assert.equal(await page.locator(href).count(), 1);
    const img = card.locator('img');
    await img.evaluate((i) => i.complete && i.naturalWidth ? 0 : new Promise((r) => { i.onload = r; i.onerror = r; }));
    assert.ok(await img.evaluate((i) => i.naturalWidth) > 0, 'card image loads');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('New published properties appear in order; hidden ones do not; text is never parsed as HTML', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    const real = JSON.parse(read('data/properties.json'));
    const fake = { properties: [
      real.properties[0],
      { id: 'next', published: true, name: 'Next <img src=x onerror="window.__xss=1">', image: 'assets/img/avora-brochure/tower-day-800.webp', imageAlt: 'x', status: ['New'], price: '30M', priceLabel: 'From LKR', link: 'javascript:alert(1)', specs: {} },
      { id: 'draft', published: false, name: 'Draft project', image: 'assets/img/avora-brochure/tower-day-800.webp', imageAlt: 'x', status: [], specs: {} },
      { id: 'evil-img', published: true, name: 'Bad image', image: 'https://evil.example/x.png', imageAlt: 'x', status: [], specs: {} }
    ] };
    await page.route('**/data/properties.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(fake) }));
    await load(page);
    await page.locator('.pcard').nth(2).waitFor();
    assert.deepEqual(await page.$$eval('.pcard', (c) => c.map((x) => x.dataset.property)), ['avora-residences', 'next', 'evil-img']);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.equal(await page.locator('[data-property="next"] .pcard__name').textContent(), 'Next <img src=x onerror="window.__xss=1">');
    assert.equal(await page.locator('[data-property="next"] a').count(), 0, 'javascript: link must be dropped');
    assert.equal(await page.locator('[data-property="evil-img"] img').count(), 0, 'off-site image must be dropped');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('If the data file fails to load, the static AVORA link stays and a note explains', async () => {
    const page = await newPage();
    await page.route('**/data/properties.json', (r) => r.fulfill({ status: 500, body: '' }));
    await load(page);
    await page.waitForSelector('[data-portfolio].is-ready');
    assert.equal(await page.locator('[data-portfolio] a[href="#avora"]').count(), 1);
    assert.equal(await page.locator('[data-portfolio] .portfolio__error').count(), 1);
    await page.close();
  });

  await test('Whole page scrolls top to bottom (desktop and phone) with zero console errors / CSP violations', async () => {
    for (const opts of [{ viewport: { width: 1440, height: 900 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
      const page = await newPage(opts);
      await load(page);
      const h = await page.evaluate(() => document.body.scrollHeight);
      for (let y = 0; y < h; y += 700) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await page.waitForTimeout(30); }
      await page.waitForTimeout(300);
      assert.deepEqual(page.errors, [], opts.viewport.width + 'px');
      await page.close();
    }
  });
};
