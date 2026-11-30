/* Makes tests/fixtures/dive/01.webp … 33.webp: recognisable stand-ins for the 33 hero pictures, served by
   run.cjs in place of https://images.higgs.ai (unreachable in tests). Each is square, numbered with its 1-based
   spec number, and marks the middle half where the next picture sits.
   Run once:  PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node make-dive-fixtures.cjs */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const out = path.join(__dirname, 'fixtures/dive');
  fs.mkdirSync(out, { recursive: true });
  const launch = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};
  const browser = await chromium.launch(launch);
  const page = await browser.newPage();
  const urls = await page.evaluate(() => {
    const res = [];
    for (let n = 1; n <= 33; n++) {
      const c = document.createElement('canvas');
      c.width = c.height = 512;
      const g = c.getContext('2d');
      const hue = (n * 47) % 360;
      const grad = g.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, `hsl(${hue} 55% 62%)`);
      grad.addColorStop(1, `hsl(${(hue + 30) % 360} 50% 28%)`);
      g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2;
      for (let r = 40; r < 400; r += 40) { g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.strokeRect(128, 128, 256, 256);
      g.fillStyle = '#fff'; g.font = '700 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(n), 64, 64); g.fillText(String(n), 448, 448);
      res.push(c.toDataURL('image/webp', 0.8));
    }
    return res;
  });
  urls.forEach((u, i) => fs.writeFileSync(path.join(out, String(i + 1).padStart(2, '0') + '.webp'), Buffer.from(u.split(',')[1], 'base64')));
  await browser.close();
  console.log('wrote', urls.length, 'fixtures to', out);
})();
