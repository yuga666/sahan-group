# Sahan Group site rebuild — plan (30 Nov 2026)

Spec source: Yuga's message (AERIS-style endless zoom hero, rebranded for Sahan Group) — full text in
`docs/HERO-SPEC.md`. Static site (HTML/CSS/vanilla JS, no build, Netlify, publish "."). Everything self-hosted
except the hero photos (33 in this original plan; the live list is in assets/js/dive-data.js and docs/HERO-SPEC.md), which are loaded from https://images.higgs.ai exactly as the spec says
(verified: `access-control-allow-origin: *`, so WebGL can use them).

## Global constraints (bind every task)

- Pages: `index.html` (Home: hero dive, #about, #verticals, #contact), `properties.html` (AVORA), `careers.html`,
  `404.html`. `about.html` and `verticals.html` are deleted; netlify.toml 301s them to `/#about` and `/#verticals`.
- Nav on every page (same markup): left "Home" (with a small submenu: About us → /#about, Verticals → /#verticals),
  "Properties"; right "Careers", "Contact us" (→ /#contact). Text wordmark centre: "SAHAN" (Marcellus) over
  "GROUP" (Poppins 10px/600, letter-spacing .42em), linking to /. Below 760px: wordmark + a menu button that opens
  a full-screen sheet with the same links. `aria-current="page"` on the active tab.
- LOGOS: logo image files (`assets/img/logos/*`) appear ONLY inside vertical cards/detail views. No logo image in
  header, footer, loader, favicon aside, or anywhere else. (Text wordmark is fine.) A test enforces this.
- Verticals are data-driven: `data/verticals.json` → rendered by `assets/js/verticals.js`. Adding a vertical = add an
  object. Copy never says "five sectors"; it says e.g. "A growing family of companies".
  Verticals (in order): Sahan Engineering & Construction / Sahan Homes; Kaze Restaurant & Pub; Pure Spring;
  Invest Lanka; Cassandra. AVORA is NOT a vertical (it is a property on the Properties page).
- Contacts (tel: links, exact):
  - Sahan Engineering & Construction / Sahan Homes: +94 77 239 9049 (tel:+94772399049), +94 33 223 3004 (tel:+94332233004)
  - Kaze: +94 76 818 6454 (tel:+94768186454), (033) 222 2221 (tel:+94332222221)
  - Pure Spring, Invest Lanka, Cassandra: +94 76 132 3607 (tel:+94761323607)
- Socials (exact URLs, open in new tab with rel="noopener noreferrer"):
  - Pure Spring IG https://www.instagram.com/purespring.water?psln=ZDl1MTcxa3lwZXU4 · FB https://www.facebook.com/share/19qhDEyM5W/
  - Kaze IG https://www.instagram.com/kaze.sl?psln=MTl5bmgwOGE3NzlqZw== · FB https://www.facebook.com/share/1LkSvFtDPR/
  - Sahan Homes IG https://www.instagram.com/sahan.homes?cplk=bjN1aGZ1dXdobHJj · FB https://www.facebook.com/share/19hLQZNgRC/
  - Sahan Group IG https://www.instagram.com/sahangroup.sl?vrfl=MW1sZXRuZm11ODR5cg==
- Group contact: info@sahangroup.lk, careers@sahangroup.lk, HQ 136/4 Minuwangoda Road, Miriswatta, Gampaha;
  map https://maps.app.goo.gl/sbn6VAPjmVdvaw788 (from data/site.json).
- Design tokens (put in `assets/css/site.css` :root, use everywhere):
  --night #0d1420; --night-2 #141d2e; --sand #f5efe4; --sand-2 #ebe2d2; --ink #171a21; --ink-soft #4a4f5a;
  --sun #f0a04b (fills/accents on dark only); --sun-deep #a8531a (accent text on sand);
  --lagoon #1e6f6a (secondary accent on sand); --lagoon-bright #59c2b6 (accent on dark); radius 20px cards,
  999px pills. Fonts self-hosted woff2 in assets/fonts: Marcellus 400 (wordmark + display headings),
  Poppins 400/500/600/700 (everything else). Friendly, warm, golden-hour mood.
- Motion: scroll reveals, parallax, and the hero dive. All motion respects `prefers-reduced-motion`.
- Security (keep earlier hardening): no inline <script> (no hashes needed), no inline event handlers, no secrets,
  no third-party scripts/CSS/fonts. CSP in netlify.toml: script-src 'self'; img-src 'self' data: https://images.higgs.ai;
  connect-src 'self' https://api.github.com https://images.higgs.ai; form-action 'self' mailto:; plus PR #6
  headers (COOP same-origin, X-Permitted-Cross-Domain-Policies none, frame-src 'none' except Google Maps if
  embedded, worker-src 'none', HSTS 2y). Every external link rel="noopener noreferrer".
- Careers CV: Netlify Forms (`data-netlify="true"`, honeypot `bot-field`, `enctype="multipart/form-data"`,
  file input accept .pdf,.doc,.docx, 8 MB client-side limit) — Netlify emails submissions; Yuga must set the
  notification email to careers@sahangroup.lk. Fallback mailto:careers@sahangroup.lk link shown beside the form.
- /admin/ and data/properties.json stay working (Properties page renders a "Portfolio" grid from it).
- Tests: `node tests/run.cjs` (Playwright, real CSP served). Tests are written FIRST and seen failing.
  In the cloud, launch Chromium with executablePath '/opt/pw-browsers/chromium' only via env
  `PW_CHROMIUM_PATH` (never hardcode). Tests stub https://images.higgs.ai/** with a local fixture image.
- Accessible: semantic landmarks, focus styles, alt text, 44px tap targets, contrast AA, no horizontal scroll at 360px.

## Tasks

### Task 1 — Shell, Home content sections, test harness
Fonts, tokens, shared header/nav/mobile sheet/footer, Home #about, #verticals (JSON + detail dialog with image +
logo + text + contacts + socials), #contact (all contacts + socials + email + address + map link), scroll reveals.
Delete about.html/verticals.html (+ redirects). Restructure tests into tests/run.cjs runner + tests/site.cjs
(+ keep admin tests in tests/admin.cjs, dropping ones tied to the old properties.html markup).
Hero area left as a placeholder `<section class="dive" id="top">` for Task 2.

### Task 2 — Endless zoom dive hero (WebGL 2)
Implement docs/HERO-SPEC.md sections 1–6 in assets/js/dive.js (+ pure math in assets/js/dive-math.js, unit
tested in Node). Rebrand per "Hero copy" below. Hero is pinned over a scroll runway so page scroll + wheel dive,
then content sections scroll up over it. Canvas stops rendering when the hero is off screen.

Hero copy (replaces AERIS text):
Wordmark "SAHAN" / "GROUP". Chapters:
| 01 · The City | Building / the Skyline | 1–17 |
| 02 · The Hills | Rooted in / the Land | 18–21 |
| 03 · The Home | Every Door / Stands Open | 22–28 |
| 04 · The Shore | Where Life / Comes Together | 29–33 |
Card titles = spec titles except #4 "The Tower" (line "Where the city meets the sky"), #21 "The Villa"
(line "Stone, oak and olive"). Other card lines as in spec. Card two label: "above sea level". Scroll hint
"SCROLL TO DIVE IN". Nav links are the site nav (above), not the AERIS links.

### Task 3 — Properties: AVORA
3D scroll gallery (CSS perspective tunnel: brochure photos placed along Z; scrolling flies the camera through them;
reduced-motion → simple stacked gallery), facts, unit layouts with floor-plan images, location distances,
specification, amenities, enquiry (mailto avoraresidence@gmail.com + tel links 077 732 3607 / 076 132 3607),
Portfolio grid from data/properties.json. Facts in docs/AVORA-FACTS.md.

### Task 4 — Careers: CV portal
Hero, why-work-with-us, CV form (Netlify Forms as above), success page `careers-thanks.html`, mailto fallback.

### Task 5 — Cleanup + docs
Remove unused old assets/CSS/JS, update README, sitemap, robots, 404 styling, CHANGELOG entry, netlify.toml.
