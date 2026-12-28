/* Sahan Engineering page (owner brief, 14 Dec 2026): ten sections, facts from the 2025 company profile
   (docs/ENGINEERING-FACTS.md), real projects kept apart from design concepts. */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const SECTIONS = [
  ['top', /^Engineering possibility\. Building tomorrow\.$/i],
  ['intro', /^More than construction\. A vision for what['’]s possible\.$/i],
  ['pillars', /^Our three business pillars$/i],
  ['build', /^What we build$/i],
  ['why', /^Why Sahan$/i],
  ['process', /^Our process$/i],
  ['projects', /^Featured projects$/i],
  ['develop', /^Have land\? Let['’]s explore what it could become\.$/i],
  ['insights', /^Insights$/i],
  ['start', /^Let['’]s build something that matters\.$/i]
];
const PILLARS = ['Engineering', 'Construction', 'Development'];
const BUILD = ['Residential Construction', 'Commercial Construction', 'Industrial Construction', 'Steel Building Solutions'];
const STEPS = ['Understanding requirements', 'Planning and project development', 'Engineering and coordination',
  'Construction and execution', 'Project completion and handover'];
const GROUPS = [['completed', 'Completed projects'], ['ongoing', 'Ongoing projects'], ['concepts', 'Proposed developments and design concepts']];
const INSIGHTS = ['Construction guides', 'Engineering articles', 'Property development', 'Industry insights', 'Learning centre'];

module.exports = async function ({ ROOT, BASE, read, exists, test, newPage }) {
  const load = (page) => page.goto(BASE + 'engineering.html', { waitUntil: 'load' });
  console.log('\nSahan Engineering page');

  await test('engineering.html has the ten brief sections in order, each with its headline', async () => {
    assert.ok(exists('engineering.html'));
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    const got = await page.$$eval('main > section', (ss) => ss.map((s) => [s.id, (s.querySelector('h1, h2') || {}).textContent || '']));
    assert.equal(got.length, SECTIONS.length, 'section count ' + JSON.stringify(got.map((g) => g[0])));
    SECTIONS.forEach(([id, re], i) => {
      assert.equal(got[i][0], id, 'section ' + (i + 1) + ' id');
      assert.match(norm(got[i][1]), re, id + ' headline');
    });
    assert.equal(await page.locator('h1').count(), 1, 'one h1');
    assert.match(await page.title(), /Sahan Engineering/);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('Hero: muted looping background video with a poster, company name, logo and the two CTAs', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 } });
    await load(page);
    const v = page.locator('#top video.eng-hero__video');
    assert.equal(await v.count(), 1);
    const a = await v.evaluate((el) => ({ muted: el.muted, loop: el.loop, inline: el.playsInline, poster: el.getAttribute('poster'), src: el.querySelector('source') && el.querySelector('source').getAttribute('src'), aria: el.getAttribute('aria-hidden') }));
    assert.ok(a.muted && a.loop && a.inline, 'muted, loop, playsinline');
    assert.ok(a.poster, 'poster image');
    // the owner's new film (28 Dec), served from the site, silent
    assert.equal(a.src, '/assets/video/engineering-hero.mp4');
    assert.equal(a.poster, '/assets/img/engineering-hero-poster.webp');
    const mp4 = fs.readFileSync(path.join(ROOT, 'assets/video/engineering-hero.mp4'));
    assert.ok(mp4.includes('avc1') && !mp4.includes('mp4a'), 'video track, no audio');
    assert.equal(a.aria, 'true', 'decorative video hidden from screen readers');
    assert.match(norm(await page.locator('#top').textContent()), /Sahan Engineering & Construction/);
    assert.equal(await page.locator('#top img[src="/assets/img/brand/sahan-group-logo-light.webp"]').count(), 1, 'Sahan Group logo in the hero');
    assert.match(norm(await page.locator('#top .eng-hero__lede').textContent()), /engineering expertise, construction capabilities and property development solutions/i);
    const ctas = await page.$$eval('#top .eng-hero__actions a', (as) => as.map((x) => [x.textContent.trim(), x.getAttribute('href')]));
    assert.deepEqual(ctas, [['Explore Our Capabilities', '#pillars'], ['Start Your Project', '#start']]);
    await page.close();
  });

  await test('Hero fits one screen: logo, heading, text and both buttons all show without scrolling (owner request 28 Dec)', async () => {
    for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 650], [1280, 600], [1024, 768], [768, 1024], [390, 844], [390, 664], [360, 640], [844, 390]]) {
      const page = await newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      await load(page);
      await page.evaluate(() => document.fonts.ready);
      const m = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const lefts = [...document.querySelectorAll('.eng-hero__inner > *')].map((e) => Math.round(e.getBoundingClientRect().left));
        return { hero: Math.round(r('.eng-hero').height), top: r('.eng-hero__brand').top, bottom: r('.eng-hero__actions').bottom, header: r('.site-header .nav .wordmark img').bottom,
          lefts: new Set(lefts).size, menu: innerWidth > 760 ? Math.round(r('.site-header .nav__item > a').left) - lefts[0] : 0, over: document.documentElement.scrollWidth - innerWidth };
      });
      const at = width + 'x' + height + ' ' + JSON.stringify(m);
      assert.equal(m.hero, height, at); assert.ok(m.top >= m.header, 'clear of the header logo ' + at); assert.ok(m.bottom <= height - 12, 'buttons on screen ' + at);
      assert.equal(m.lefts, 1, 'one left edge ' + at); assert.ok(Math.abs(m.menu) <= 1, 'lines up with the menu ' + at); assert.ok(m.over <= 0, at);
      await page.close();
    }
  });

  await test('Header sits seamlessly over the hero like Home: transparent, white 13px links; solid after scrolling', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    await page.waitForTimeout(200);
    const h = await page.$eval('.site-header', (e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderBottomColor, c.paddingTop]; });
    assert.deepEqual(h, ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', '30px']);
    assert.equal(await page.$eval('.site-header .nav__list > .nav__item > a[href="/careers.html"]', (a) => getComputedStyle(a).fontSize), '13px');
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.waitForFunction(() => document.querySelector('.site-header').classList.contains('is-solid'));
    await page.close();
  });

  await test('No AI disclaimer sentence on the page (owner request 14 Dec)', async () => {
    assert.ok(!/AI visualisations?\. Project photos/i.test(read('engineering.html')));
    assert.equal((await (async () => { const p = await newPage(); await load(p); const n = await p.locator('.eng-hero__note').count(); await p.close(); return n; })()), 0);
  });

  await test('Sahan Homes uses the new Sahan Constructions logo', async () => {
    const v = JSON.parse(read('data/verticals.json')).verticals.find((x) => x.id === 'sahan-engineering');
    assert.equal(v.logo, 'assets/img/logos/sahan-constructions.webp');
    assert.ok(exists(v.logo));
    assert.match(v.logoAlt, /Sahan Constructions/);
  });

  await test('Reduced motion: the hero video does not autoplay', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#top video').evaluate((v) => v.paused && !v.autoplay), true);
    await page.close();
  });

  await test('Intro links to About Sahan; three pillar cards with image, text and a link each', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    assert.equal(await page.locator('#intro a[href="/#about"]').count(), 1, 'About Sahan link');
    const cards = page.locator('#pillars .pillar');
    assert.deepEqual(await cards.locator('h3').evaluateAll((h) => h.map((x) => x.textContent.trim())), PILLARS);
    for (let i = 0; i < 3; i++) {
      const c = cards.nth(i);
      assert.equal(await c.locator('img').count(), 1, PILLARS[i] + ' image');
      assert.ok((await c.locator('img').getAttribute('alt')).length > 10, PILLARS[i] + ' alt');
      assert.ok(norm(await c.locator('p').first().textContent()).length > 20, PILLARS[i] + ' text');
      assert.match(await c.locator('a').getAttribute('href'), /^#[a-z-]+$/, PILLARS[i] + ' link');
    }
    await page.close();
  });

  await test('What we build: four categories, each with image, description, Learn more and Discuss your project', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    const cats = page.locator('#build .build-cat');
    assert.deepEqual(await cats.locator('h3').evaluateAll((h) => h.map((x) => x.textContent.trim())), BUILD);
    for (let i = 0; i < 4; i++) {
      const c = cats.nth(i);
      assert.equal(await c.locator('img').count(), 1);
      assert.ok(norm(await c.locator('p').first().textContent()).length > 30);
      const links = await c.locator('a').evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
      assert.equal(links[0][0], 'Learn More');
      assert.match(links[0][1], /^#projects/);
      assert.equal(links[1][0], 'Discuss Your Project');
      assert.match(links[1][1], /^mailto:info@sahangroup\.lk\?subject=/);
      assert.ok(decodeURIComponent(links[1][1]).includes(BUILD[i]), 'subject names the category');
    }
    await page.close();
  });

  await test('Why Sahan: documented grading (CIDA/ICTAD C-4, Building), 20+ years and the five highlights', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    const t = norm(await page.locator('#why').textContent());
    assert.match(t, /20\+/);
    assert.match(t, /C-4/);
    assert.ok(!/\bC3\b|C-3/.test(t), 'C3 is not the documented grade');
    assert.equal(await page.locator('#why .why-point').count(), 5);
    assert.ok(await page.locator('#why .why-stat').count() >= 3, 'large-type statistics');
    await page.close();
  });

  await test('Our process: five numbered steps in order', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    assert.deepEqual(await page.$$eval('#process ol > li h3', (h) => h.map((x) => x.textContent.trim())), STEPS);
    await page.close();
  });

  await test('Projects: completed, ongoing and concepts kept apart; every card has name, location, type, scope, image and description', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    for (const [key, title] of GROUPS) {
      const g = page.locator(`#projects [data-group="${key}"]`);
      assert.equal(await g.count(), 1, key);
      assert.equal(norm(await g.locator('h3').first().textContent()), title);
      const cards = g.locator('.project');
      const n = await cards.count();
      assert.ok(n >= (key === 'completed' ? 6 : 1), key + ' has ' + n);
      for (let i = 0; i < n; i++) {
        const c = cards.nth(i);
        for (const f of ['name', 'location', 'type', 'scope', 'desc']) assert.ok(norm(await c.locator('.project__' + f).textContent()).length > 2, key + ' #' + i + ' ' + f);
        assert.ok(await c.locator('img').count() >= 1, key + ' #' + i + ' image');
        const badge = norm(await c.locator('.project__status').textContent());
        assert.equal(badge, { completed: 'Completed', ongoing: 'Ongoing', concepts: 'Design concept' }[key], key + ' badge');
      }
    }
    await page.close();
  });

  await test('Property development: headline, five offers and the partnerships CTA', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    assert.equal(await page.locator('#develop li').count(), 5);
    const cta = page.locator('#develop a.btn');
    assert.equal(norm(await cta.textContent()), 'Explore Development Partnerships');
    assert.match(await cta.getAttribute('href'), /^mailto:info@sahangroup\.lk\?subject=/);
    await page.close();
  });

  await test('Insights: five topic cards', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    assert.deepEqual(await page.$$eval('#insights .insight h3', (h) => h.map((x) => x.textContent.trim())), INSIGHTS);
    await page.close();
  });

  await test('Final CTA: Start a Project, phones, email and address', async () => {
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await load(page);
    assert.equal(norm(await page.locator('#start a.btn--sun').first().textContent()), 'Start a Project');
    for (const h of ['tel:+94772399049', 'tel:+94332233004', 'mailto:info@sahangroup.lk']) assert.ok(await page.locator(`#start a[href^="${h}"]`).count() >= 1, h);
    assert.match(norm(await page.locator('#start address').textContent()), /Gampaha/);
    await page.close();
  });

  await test('The Sahan Engineering card on Home links to the Engineering page', async () => {
    const v = JSON.parse(read('data/verticals.json')).verticals.find((x) => x.id === 'sahan-engineering');
    assert.deepEqual(v.link, { href: '/engineering.html', label: 'Explore Sahan Engineering' });
    const page = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(BASE + 'index.html', { waitUntil: 'load' });
    const btn = page.locator('#verticals [data-vertical="sahan-engineering"] .vcard__open');
    await btn.waitFor();
    await btn.click();
    const link = page.locator('#verticals dialog.vdialog[open] a.vdialog__link');
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), '/engineering.html');
    assert.equal(norm(await link.textContent()), 'Explore Sahan Engineering');
    await page.close();
  });

  for (const w of [360, 390]) {
    await test(`At ${w}px the Engineering page does not scroll sideways`, async () => {
      const page = await newPage({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true });
      await load(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, 'horizontal overflow ' + over + 'px');
      await page.close();
    });
  }
};
