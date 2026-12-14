/* Sahan Group site checks.
   Run:  cd tests && npm install && node run.cjs          (all suites, dive-math unit tests first)
         node run.cjs site | properties | admin           (one suite)
   In the cloud:  PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node run.cjs
   Serves the site locally with the same Content-Security-Policy as netlify.toml and drives
   Chromium with Playwright. No test touches the network: images.higgs.ai is stubbed with a
   local photo and the admin's GitHub API is mocked (see admin.cjs). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const CSP = /Content-Security-Policy = "([^"]+)"/.exec(read('netlify.toml'))[1];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const FIXTURE_IMAGE = path.join(ROOT, 'assets/img/avora-day-900.webp');
/* Hero pictures: each of the 24 files gets its own numbered stand-in (tests/fixtures/dive/NN.webp, 1-based). */
const DIVE_FILES = [...read('assets/js/dive-data.js').matchAll(/file: '([^']+)'/g)].map((m) => m[1]);
function fixtureFor(url) {
  const src = new URL(url).searchParams.get('url') || '';
  const i = DIVE_FILES.findIndex((f) => src === f || src.endsWith('/' + f));
  return i < 0 ? FIXTURE_IMAGE : path.join(__dirname, 'fixtures/dive', String(i + 1).padStart(2, '0') + '.webp');
}

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'], 'Content-Security-Policy': CSP });
      return res.end(read('404.html'));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('  ✓ ' + name); }
  catch (e) { results.push(['FAIL', name]); console.log('  ✗ ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}

/* Console errors, uncaught exceptions and CSP violations all end up here. */
function watchErrors(page) {
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  return errs;
}

(async () => {
  const only = process.argv[2];
  const srv = await serve();
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  // Headless Chromium draws WebGL 2 with SwiftShader.
  const launch = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  if (process.env.PW_CHROMIUM_PATH) launch.executablePath = process.env.PW_CHROMIUM_PATH;
  const browser = await chromium.launch(launch);

  /* A fresh page in its own context. Remote hero photos come from local fixtures.
     newPage({ ..., failImages: true }) makes every images.higgs.ai request fail instead;
     failImages: [7, 9] fails only those hero pictures (1-based spec numbers). */
  async function newPage(opts = {}) {
    const { failImages, ...ctxOpts } = opts;
    const ctx = await browser.newContext(ctxOpts);
    const page = await ctx.newPage();
    await page.route('https://images.higgs.ai/**', (r) => {
      const url = r.request().url();
      const n = path.basename(fixtureFor(url), '.webp'); // '01' … '33' for hero pictures
      if (failImages === true || (Array.isArray(failImages) && failImages.includes(+n))) return r.abort('failed');
      return r.fulfill({ path: fixtureFor(url), contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } });
    });
    /* The Engineering hero video lives on Higgsfield's CDN: serve a tiny local clip instead. */
    await page.route('https://d2ol7oe51mr4n9.cloudfront.net/**', (r) => r.fulfill({ path: path.join(__dirname, 'fixtures/hero.mp4'), contentType: 'video/mp4' }));
    page.errors = watchErrors(page);
    const close = page.close.bind(page);
    page.close = async () => { await close(); await ctx.close(); };
    return page;
  }

  const ctx = { ROOT, BASE, CSP, browser, read, exists, test, watchErrors, newPage };
  /* Pure dive maths first: Node unit tests, no browser. */
  if (!only || only === 'dive-math') {
    const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'dive-math.test.mjs')], { encoding: 'utf8' });
    process.stdout.write(r.stdout + r.stderr);
    results.push([r.status === 0 ? 'PASS' : 'FAIL', 'dive-math unit tests']);
  }
  for (const suite of ['site', 'engineering', 'properties', 'careers', 'admin']) {
    if (only && only !== suite) continue;
    await require('./' + suite + '.cjs')(ctx);
  }

  await browser.close();
  srv.close();
  const failed = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\n${results.length - failed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
