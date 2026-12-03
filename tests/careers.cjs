/* Careers: CV portal (Netlify Forms with file upload) and the thank-you page. */
'use strict';
const assert = require('assert/strict');

const MAILTO = 'mailto:careers@sahangroup.lk?subject=CV%20for%20Sahan%20Group';

module.exports = async function ({ BASE, read, test, newPage }) {
  const URL_ = BASE + 'careers.html';
  const pdf = (name = 'my-cv.pdf', size = 2048) => ({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(size, 'a') });
  async function fill(page, extra = true) {
    await page.fill('#cv-name', 'Nimal Perera');
    await page.fill('#cv-email', 'nimal@example.com');
    await page.fill('#cv-phone', '0771234567');
    await page.selectOption('#cv-area', 'Pure Spring');
    await page.fill('#cv-message', 'Happy to help.');
    if (extra) await page.check('#cv-consent');
  }

  console.log('\nCareers: CV portal');

  await test('form carries the Netlify attributes, hidden form-name and an accessible honeypot', async () => {
    const page = await newPage();
    await page.goto(URL_);
    const f = page.locator('form[name="careers"]');
    assert.equal(await f.count(), 1);
    assert.equal(await f.getAttribute('method'), 'POST');
    assert.equal(await f.getAttribute('action'), '/careers-thanks.html');
    assert.equal(await f.getAttribute('enctype'), 'multipart/form-data');
    assert.equal(await f.getAttribute('data-netlify'), 'true');
    assert.equal(await f.getAttribute('netlify-honeypot'), 'bot-field');
    assert.equal(await f.locator('input[type=hidden][name=form-name]').getAttribute('value'), 'careers');
    const bot = f.locator('[name=bot-field]');
    assert.equal(await bot.count(), 1);
    assert.equal(await bot.evaluate((e) => e.closest('[hidden], [aria-hidden=true]') !== null), true, 'honeypot hidden from AT');
    assert.equal(await bot.evaluate((e) => e.tabIndex), -1);
    assert.equal(await bot.isVisible(), false);
    assert.equal(await f.locator('[type=submit]').count(), 1);
    await page.close();
  });

  await test('required fields and the CV input accept list', async () => {
    const page = await newPage();
    await page.goto(URL_);
    for (const id of ['cv-name', 'cv-email', 'cv-phone', 'cv-file', 'cv-consent'])
      assert.equal(await page.locator('#' + id).evaluate((e) => e.required), true, id + ' required');
    assert.equal(await page.locator('#cv-file').getAttribute('type'), 'file');
    assert.equal(await page.locator('#cv-file').getAttribute('accept'), '.pdf,.doc,.docx');
    assert.equal(await page.locator('#cv-file').getAttribute('name'), 'cv');
    const opts = await page.locator('#cv-area option').allTextContents();
    for (const o of ['Construction & Homes', 'Kaze Restaurant & Pub', 'Pure Spring', 'Invest Lanka', 'Cassandra', 'Head office', 'Any'])
      assert.ok(opts.includes(o), o + ' in ' + JSON.stringify(opts));
    assert.match((await page.locator('label[for=cv-consent]').textContent()).replace(/\s+/g, ' '), /I agree Sahan Group may keep my CV to contact me about roles/);
    await page.close();
  });

  for (const [label, file, msg] of [
    ['a 9 MB file', pdf('big.pdf', 9 * 1024 * 1024), /8 MB/],
    ['an .exe', { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }, /PDF|Word/]]) {
    await test('choosing ' + label + ' shows an error and blocks submit', async () => {
      const page = await newPage();
      let posted = 0;
      await page.route('**/careers-thanks.html', (r) => { if (r.request().method() === 'POST') posted++; return r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }); });
      await page.goto(URL_);
      await fill(page);
      await page.setInputFiles('#cv-file', file);
      const err = page.locator('#cv-file-error');
      assert.match(await err.textContent(), msg);
      assert.equal(await page.locator('#cv-file').getAttribute('aria-invalid'), 'true');
      await page.click('form[name=careers] [type=submit]');
      await page.waitForTimeout(300);
      assert.equal(posted, 0, 'must not POST');
      assert.ok(page.url().endsWith('careers.html'));
      // a good file clears it
      await page.setInputFiles('#cv-file', pdf());
      assert.equal((await err.textContent()).trim(), '');
      await page.close();
    });
  }

  await test('empty submit is blocked with inline errors, nothing posted', async () => {
    const page = await newPage();
    let posted = 0;
    await page.route('**/careers-thanks.html', (r) => { if (r.request().method() === 'POST') posted++; return r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }); });
    await page.goto(URL_);
    await page.click('form[name=careers] [type=submit]');
    await page.waitForTimeout(200);
    assert.equal(posted, 0);
    assert.match(await page.locator('#cv-name-error').textContent(), /name/i);
    assert.match(await page.locator('#cv-file-error').textContent(), /CV/i);
    await page.close();
  });

  await test('privacy notice sits under the consent box, is linked to it, and the thanks page does not mark Careers current', async () => {
    const page = await newPage();
    await page.goto(URL_);
    const note = page.locator('.cvform__privacy');
    assert.match(await note.textContent(), /12 months/);
    assert.match(await note.textContent(), /careers@sahangroup\.lk/);
    const id = await note.getAttribute('id');
    assert.ok((await page.getAttribute('#cv-consent', 'aria-describedby')).split(' ').includes(id));
    await page.goto(BASE + 'careers-thanks.html');
    assert.equal(await page.locator('[aria-current]').count(), 0);
    await page.close();
  });

  await test('a valid submit shows a Sending state and disables the button', async () => {
    const page = await newPage();
    await page.route('**/careers-thanks.html', async (r) => { if (r.request().method() === 'POST') await new Promise((x) => setTimeout(x, 4000)); return r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }); });
    await page.goto(URL_);
    await fill(page);
    await page.setInputFiles('#cv-file', pdf());
    const st = await page.evaluate(async () => { document.querySelector('form[name=careers]').requestSubmit(); await new Promise((x) => setTimeout(x, 50)); const b = document.querySelector('form[name=careers] [type=submit]'); return [b.disabled, b.textContent]; });
    assert.equal(st[0], true);
    assert.match(st[1], /Sending/);
    await page.close();
  });

  await test('a valid submission POSTs multipart to /careers-thanks.html with form-name and the file', async () => {
    const page = await newPage();
    let req = null;
    await page.route('**/careers-thanks.html', (r) => {
      if (r.request().method() === 'POST') req = { ct: r.request().headers()['content-type'], body: r.request().postDataBuffer().toString('latin1') };
      return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>thanks</title>' });
    });
    await page.goto(URL_);
    await fill(page);
    await page.setInputFiles('#cv-file', pdf('nimal-cv.pdf'));
    await Promise.all([page.waitForURL('**/careers-thanks.html'), page.click('form[name=careers] [type=submit]')]);
    assert.ok(req, 'POST seen');
    assert.match(req.ct, /^multipart\/form-data/);
    assert.match(req.body, /name="form-name"\r\n\r\ncareers/);
    assert.match(req.body, /name="cv"; filename="nimal-cv\.pdf"/);
    assert.match(req.body, /name="email"\r\n\r\nnimal@example\.com/);
    assert.match(req.body, /name="area"\r\n\r\nPure Spring/);
    await page.close();
  });

  await test('drop zone is a real keyboard-reachable file input and shows the chosen file', async () => {
    const page = await newPage();
    await page.goto(URL_);
    assert.equal(await page.locator('.dropzone input[type=file]').count(), 1);
    await page.setInputFiles('#cv-file', pdf('shown.pdf'));
    assert.match(await page.locator('.dropzone__name').textContent(), /shown\.pdf/);
    await page.focus('#cv-file');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'cv-file');
    const outline = await page.$eval('.dropzone', (z) => getComputedStyle(z).outlineStyle + '|' + getComputedStyle(z).boxShadow);
    assert.ok(outline !== 'none|none', 'focus ring on zone: ' + outline);
    await page.close();
  });

  await test('mailto fallback is exact; no logo images; page content sane', async () => {
    const page = await newPage();
    await page.goto(URL_);
    const links = await page.locator('main a[href^="mailto:"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    assert.ok(links.includes(MAILTO), JSON.stringify(links));
    assert.match(await page.locator('main').textContent(), /Prefer email\?\s*Send your CV to\s*careers@sahangroup\.lk/);
    assert.equal(await page.locator('img[src*="/logos/"]').count(), 0);
    assert.equal(await page.locator('main a[href="/#verticals"]').count() >= 1, true);
    assert.equal(await page.locator('main h1').count(), 1);
    assert.equal(await page.locator('[aria-current=page]').first().textContent().then((t) => t.trim()), 'Careers');
    assert.doesNotMatch(await page.locator('main').textContent(), /five sectors/i);
    await page.close();
  });

  for (const w of [360, 1440]) {
    await test('no console/CSP errors and no horizontal scroll at ' + w + 'px', async () => {
      const page = await newPage({ viewport: { width: w, height: 800 } });
      await page.goto(URL_, { waitUntil: 'load' });
      await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-in')));
      await page.setInputFiles('#cv-file', pdf());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + await page.evaluate(() => document.documentElement.scrollWidth));
      assert.deepEqual(page.errors, []);
      await page.close();
    });
  }

  await test('thanks page renders, is noindex, links home', async () => {
    const page = await newPage();
    await page.goto(BASE + 'careers-thanks.html');
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
    assert.equal(await page.locator('main h1').count(), 1);
    assert.match(await page.locator('main h1').textContent(), /thank/i);
    assert.ok(await page.locator('main a[href="/"]').count() >= 1);
    assert.equal(await page.locator('img[src*="/logos/"]').count(), 0);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  await test('static: cache-bust and CSP form-action stay intact', async () => {
    assert.match(read('careers.html'), /careers\.css\?v=20261202/);
    assert.match(read('careers.html'), /careers\.js\?v=20261202/);
    assert.match(read('netlify.toml'), /form-action 'self' mailto:/);
  });
};
