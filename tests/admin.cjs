/* Admin (/admin/) and the properties data it edits. The GitHub API is mocked. */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

module.exports = async function ({ ROOT, BASE, read, test, watchErrors, newPage }) {
  const browser = { newPage };
  /* Fake GitHub: serves repo files from disk at any ref, records writes. */
  async function mockGitHub(page) {
    const calls = [];
    const authErrors = [];
    await page.route('https://api.github.com/**', async (r) => {
      const req = r.request();
      const cors = { 'access-control-allow-origin': '*' };
      const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
      // A CORS preflight carries no Authorization header, so answer it before checking auth.
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH' } });
      if (req.headers()['authorization'] !== 'Bearer test-token') { authErrors.push(req.url()); return json({ message: 'Bad credentials' }, 401); }
      const u = new URL(req.url()).pathname.replace('/repos/yuga666/sahan-group', '');
      if (req.method() === 'GET' && u.startsWith('/contents/')) {
        const p = decodeURIComponent(u.slice('/contents/'.length));
        return json({ sha: 'sha-' + p, content: Buffer.from(read(p)).toString('base64') });
      }
      if (req.method() === 'GET' && u.startsWith('/git/ref/heads/')) return json({ object: { sha: 'head-1' } });
      if (req.method() === 'GET' && u === '/git/commits/head-1') return json({ sha: 'head-1', tree: { sha: 'tree-1' } });
      const body = req.postData() ? JSON.parse(req.postData()) : null;
      calls.push({ method: req.method(), path: u, body });
      if (u === '/git/blobs') return json({ sha: 'blob-' + calls.length });
      if (u === '/git/trees') return json({ sha: 'tree-2' });
      if (u === '/git/commits') return json({ sha: 'commit-2', html_url: 'https://github.com/x/y/commit/2' });
      if (u.startsWith('/git/refs/heads/')) return json({ object: { sha: 'commit-2' } });
      return json({ message: 'unexpected ' + u }, 500);
    });
    return { calls, authErrors };
  }

  /* Files written by the single commit, as { path: text }. */
  function committedFiles(calls) {
    const tree = calls.find((c) => c.path === '/git/trees').body.tree;
    const blobs = calls.filter((c) => c.path === '/git/blobs');
    const out = {};
    for (const t of tree) {
      const i = calls.findIndex((c) => c.path === '/git/blobs' && 'blob-' + (calls.indexOf(c) + 1) === t.sha);
      const b = calls[i].body;
      out[t.path] = b.encoding === 'utf-8' ? b.content : Buffer.from(b.content, 'base64');
    }
    return out;
  }

  async function signIn(page, BASE, query = '') {
    await page.goto(BASE + 'admin/' + query);
    await page.fill('#a-token', 'test-token');
    await page.click('[data-signin] button[type=submit]');
    await page.locator('.admin__row').first().waitFor();
  }

  const data = JSON.parse(read('data/properties.json'));
  const avora = data.properties.find((p) => p.id === 'avora-residences');

  console.log('\nProperties data');

  await test('data/properties.json is valid and every entry has the required fields', async () => {
    assert.ok(Array.isArray(data.properties) && data.properties.length >= 1);
    const ids = new Set();
    for (const p of data.properties) {
      for (const k of ['id', 'name', 'image', 'imageAlt']) assert.ok(typeof p[k] === 'string' && p[k].trim(), `${p.id || '?'}: missing ${k}`);
      assert.ok(!ids.has(p.id), 'duplicate id ' + p.id); ids.add(p.id);
      assert.ok(Array.isArray(p.status), p.id + ': status must be a list');
      assert.ok(p.status.length <= 3, p.id + ': at most 3 status tags');
      assert.ok(fs.existsSync(path.join(ROOT, p.image)), p.id + ': image file not found: ' + p.image);
    }
  });

  console.log('\nAdmin (/admin/) with a mocked GitHub API');

  await test('Admin signs in, adds a property with a photo, and publishes one commit with the new list', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errs = watchErrors(page);
    const { calls, authErrors } = await mockGitHub(page);
    await page.goto(BASE + 'admin/');
    await page.fill('#a-token', 'test-token');
    await page.click('[data-signin] button[type=submit]');
    await page.locator('.admin__row[data-row="avora-residences"]').waitFor();

    await page.click('[data-add]');
    await page.fill('#f-name', 'Test Heights');
    await page.fill('#f-location', 'Yakkala');
    await page.fill('#f-status', 'Newly launched, On going project');
    await page.fill('#f-bedrooms', '2 & 3 bedroom apartments');
    await page.fill('#f-price', '30M');
    await page.fill('#f-link', '#register');
    await page.setInputFiles('#f-image', path.join(ROOT, 'assets/img/avora-brochure/tower-day-800.webp'));
    await page.waitForFunction(() => document.querySelector('[data-preview] img') && document.querySelector('[data-preview] img').src.startsWith('data:'));
    assert.equal(await page.locator('[data-preview] .pcard__name').textContent(), 'Test Heights');
    await page.click('[data-form] button[type=submit]');
    await page.locator('.admin__row[data-row="test-heights"]').waitFor();

    await page.click('[data-publish]');
    await page.waitForFunction(() => /Published/.test(document.querySelector('[data-status]').textContent));
    assert.deepEqual(authErrors, []);
    const commits = calls.filter((c) => c.path === '/git/commits');
    assert.equal(commits.length, 1, 'photo + data must go out as ONE commit');
    assert.deepEqual(commits[0].body.parents, ['head-1']);
    const ref = calls.find((c) => c.path === '/git/refs/heads/main');
    assert.equal(ref.body.force, false, 'must never force-push');
    const tree = calls.find((c) => c.path === '/git/trees').body;
    assert.equal(tree.base_tree, 'tree-1');
    const paths = tree.tree.map((t) => t.path).sort();
    assert.equal(paths.length, 2);
    assert.equal(paths[0], 'assets/img/properties/' + paths[0].split('/').pop());
    assert.match(paths[0], /^assets\/img\/properties\/test-heights-\d+\.webp$/);
    assert.equal(paths[1], 'data/properties.json');
    const dataBlob = calls.find((c) => c.path === '/git/blobs' && c.body.encoding === 'utf-8');
    const saved = JSON.parse(dataBlob.body.content);
    assert.deepEqual(saved.properties.map((p) => p.id), ['avora-residences', 'test-heights']);
    assert.deepEqual(saved.properties[0], avora, 'AVORA entry must be unchanged');
    const t = saved.properties[1];
    assert.equal(t.image, paths[0]);
    assert.deepEqual(t.status, ['Newly launched', 'On going project']);
    assert.equal(t.specs.bedrooms, '2 & 3 bedroom apartments');
    assert.equal(t.published, true);
    assert.ok(await page.locator('[data-publish]').isDisabled(), 'Publish must be disabled after a successful publish');
    assert.deepEqual(errs, [], 'console errors / CSP violations');
    await page.close();
  });

  await test('Site settings: changing email, phone and Instagram rewrites every page in one commit', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errs = watchErrors(page);
    const { calls, authErrors } = await mockGitHub(page);
    await signIn(page, BASE);
    await page.click('[data-tab="settings"]');
    assert.equal(await page.inputValue('#s-email'), 'info@sahangroup.lk');
    await page.fill('#s-email', 'hello@sahangroup.lk');
    await page.fill('#s-phone', '077 111 2222');
    await page.fill('#s-ig', 'https://www.instagram.com/sahangroup');
    await page.click('[data-settings] button[type=submit]');
    await page.waitForFunction(() => /Published/.test(document.querySelector('[data-status]').textContent));
    assert.deepEqual(authErrors, []);
    assert.equal(calls.filter((c) => c.path === '/git/commits').length, 1);
    const files = committedFiles(calls);
    for (const pg of require('fs').readdirSync(require('path').resolve(__dirname, '..')).filter((f) => f.endsWith('.html'))) {
      const t = files[pg];
      assert.ok(t, pg + ' should be rewritten');
      assert.ok(!t.includes('info@sahangroup.lk'), pg + ' still has the old email');
      assert.ok(!t.includes('tel:+94772399049') && !t.includes('+94 77 239 9049'), pg + ' still has the old phone');
    }
    assert.ok(files['index.html'].includes('href="tel:+94771112222"'));
    assert.ok(files['index.html'].includes('href="mailto:hello@sahangroup.lk"'));
    assert.ok(files['index.html'].includes('<a href="https://www.instagram.com/sahangroup" target="_blank" rel="noopener noreferrer" aria-label="Sahan Group on Instagram">'));
    assert.ok(!files['index.html'].includes('sahangroup.sl?vrfl'), 'old Instagram link replaced');
    assert.ok(files['index.html'].includes('https://www.instagram.com/kaze.sl?psln='), 'company socials untouched');
    assert.ok(files['index.html'].includes('careers@sahangroup.lk'), 'careers email untouched');
    const verticals = JSON.parse(files['data/verticals.json']);
    const p0 = verticals.verticals[0].phones[0];
    assert.deepEqual([p0.display, p0.tel], ['077 111 2222', '+94771112222'], 'verticals data follows the main phone');
    assert.ok(!files['assets/js/main.js'], 'old main.js is gone and not written');
    const site = JSON.parse(files['data/site.json']);
    assert.equal(site.email, 'hello@sahangroup.lk');
    assert.deepEqual(site.phone, { display: '077 111 2222', tel: '+94771112222' });
    // only the intended strings changed: undo them and the page must match the original byte for byte
    const igOld = JSON.parse(read('data/site.json')).socials.instagram;
    const undone = files['index.html'].split('hello@sahangroup.lk').join('info@sahangroup.lk')
      .split('+94771112222').join('+94772399049').split('077 111 2222').join('+94 77 239 9049')
      .split('href="https://www.instagram.com/sahangroup"').join('href="' + igOld + '"');
    assert.equal(undone, read('index.html'));
    assert.deepEqual(errs, []);
    await page.close();
  });

  await test('Site settings: bad values are refused before anything is sent', async () => {
    const page = await browser.newPage();
    const { calls } = await mockGitHub(page);
    await signIn(page, BASE);
    await page.click('[data-tab="settings"]');
    await page.fill('#s-email', 'not-an-email');
    await page.fill('#s-fb', 'javascript:alert(1)');
    await page.click('[data-settings] button[type=submit]');
    const msg = await page.textContent('[data-settings-error]');
    assert.match(msg, /Main email/);
    assert.match(msg, /Facebook/);
    assert.equal(calls.length, 0);
    await page.close();
  });

  await test('Change text: replaces visible text on every page, never inside links or code', async () => {
    const page = await browser.newPage();
    const errs = watchErrors(page);
    const { calls } = await mockGitHub(page);
    await signIn(page, BASE);
    await page.click('[data-tab="replace"]');
    await page.fill('#r-find', 'Kaze Restaurant & Pub');
    await page.fill('#r-with', 'Kaze Restaurant & Bar');
    await page.click('[data-replace] button[type=submit]');
    await page.waitForFunction(() => /found/.test(document.querySelector('[data-status]').textContent));
    assert.ok((await page.locator('[data-matches] li').count()) >= 1);
    await page.click('[data-replace-publish]');
    await page.waitForFunction(() => /Replaced/.test(document.querySelector('[data-status]').textContent));
    const files = committedFiles(calls);
    assert.ok(Object.keys(files).length >= 1);
    for (const [p, t] of Object.entries(files)) {
      assert.ok(!t.includes('Kaze Restaurant &amp; Pub'), p + ' still has the old text');
      const before = read(p);
      assert.equal(t.split('Kaze Restaurant &amp; Bar').join('Kaze Restaurant &amp; Pub'), before, p + ': only that text may change');
    }
    assert.deepEqual(errs, []);
    await page.close();
  });

  await test('Change text: links and code are left alone; readable attributes follow', async () => {
    const page = await browser.newPage();
    await page.goto(BASE + 'admin/');
    const r = await page.evaluate(() => window.SahanAdminText.replaceText(
      '<a href="sahan.html" title="Sahan">Sahan</a><script>var Sahan=1</script><p>Sahan &amp; co</p>', 'Sahan', 'Avora'));
    assert.equal(r.text, '<a href="sahan.html" title="Avora">Avora</a><script>var Sahan=1</script><p>Avora &amp; co</p>');
    assert.equal(r.count, 3);
    await page.close();
  });

  await test('Test mode: ?branch=admin-sandbox reads and writes only that branch', async () => {
    const page = await browser.newPage();
    const { calls } = await mockGitHub(page);
    const reads = [];
    page.on('request', (r) => { if (r.url().includes('/contents/')) reads.push(r.url()); });
    await signIn(page, BASE, '?branch=admin-sandbox');
    assert.match(await page.textContent('[data-branch]'), /Test mode · admin-sandbox/);
    await page.click('[data-action="toggle"]');
    await page.click('[data-publish]');
    await page.waitForFunction(() => /test branch/.test(document.querySelector('[data-status]').textContent));
    assert.ok(reads.every((u) => !u.includes('ref=main')), 'must not read main in test mode');
    const ref = calls.find((c) => c.path.startsWith('/git/refs/heads/'));
    assert.equal(ref.path, '/git/refs/heads/admin-sandbox');
    assert.equal(calls.filter((c) => c.path === '/git/refs/heads/main').length, 0);
    await page.close();
  });

  await test('Admin page loads under the live CSP with no inline-script or connect errors', async () => {
    const page = await browser.newPage();
    const errs = watchErrors(page);
    await page.goto(BASE + 'admin/');
    await page.locator('#a-token').waitFor();
    assert.deepEqual(errs, []);
    await page.close();
  });

};
