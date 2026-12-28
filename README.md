# Sahan Group website

A static site for Sahan Group: plain HTML, CSS and vanilla JavaScript (ES modules), no build step. Netlify publishes the repository root (`netlify.toml`).

## Pages

| Page | File | What it is |
| --- | --- | --- |
| Home | `index.html` | Hero "dive" (WebGL 2, scroll-driven), About us (`#about`), Verticals (`#verticals`), Contact us (`#contact`) |
| Engineering | `engineering.html` | Sahan Engineering & Construction: hero film, pillars, capabilities, projects, development partnerships (facts in `docs/ENGINEERING-FACTS.md`) |
| Properties (hidden) | `properties.html` | AVORA Residences. Kept but not linked, not in the sitemap, `noindex` (owner, 14 Dec 2026) |
| Careers | `careers.html` | CV portal (Netlify Forms with file upload) |
| Thank you | `careers-thanks.html` | Shown after a CV is sent (`noindex`) |
| Not found | `404.html` | Same header and footer as the other pages |
| Admin | `admin/` | Properties and site settings editor (see below) |

The old `/about` and `/verticals` URLs 301 to `/#about` and `/#verticals`. `/tests/*` and `/docs/*` are served as 404 on Netlify.

## Run it locally

```bash
python3 -m http.server 8080   # then open http://localhost:8080
```

Use a server rather than opening the file directly: the pages use absolute paths (`/assets/...`) and ES modules.

## Layout

```
index.html, engineering.html, properties.html, careers.html, careers-thanks.html, 404.html
assets/css/   site.css (shared shell and tokens), dive.css (hero), properties.css, careers.css
assets/js/    site.js (nav, reveals, parallax), verticals.js (cards + dialogs from JSON), dive*.js (hero),
              avora.js (properties page), properties.js (property cards, also used by the admin), careers.js
assets/img/   Photography, AVORA brochure images (avora-brochure/), vertical logos (logos/), favicon, og-image.jpg
assets/fonts/ Heros and Marcellus: free stand-ins for Helvetica Neue and Optima on non-Apple devices (woff2, licences included)
data/         verticals.json, properties.json, site.json
admin/        index.html, admin.css, admin.js
docs/         Brief, hero spec, AVORA facts, admin test checklist (not published)
_brand/       Original supplied logo files (source folder; nothing on the site links to it)
tests/        Playwright checks (not part of the site)
```

Cache-busting: every page links CSS and JS with `?v=20261130`. When you edit a CSS or JS file by hand, bump that value in all the HTML pages (the files themselves are served with `max-age=0, must-revalidate`).

Logos appear only inside the Verticals section of the Home page. There is no logo in the header, footer or favicon artwork on any page; the header shows the typeset SAHAN / GROUP wordmark.

## Add a vertical (company)

1. Put its photos in `assets/img/` and its logo in `assets/img/logos/`.
2. In `data/verticals.json`, copy an existing object in `verticals` and edit it. Order in the file is the order on the page. Phone `tel` values are digits with `+94`; social links are full `https://` URLs. All content is rendered as text, so no HTML is allowed in the strings.
3. The **Contact us** list at the bottom of `index.html` (`#contact`) is plain HTML, not generated from the JSON. Copy an existing contact card there and add the company's phone numbers.
4. Run the tests (below). They check telephone numbers, social links and the logo rules.

## Add or edit properties

Use `/admin/`: connect with a GitHub fine-grained token that has *Contents: read and write* on this repository, add or edit a property, and press **Publish changes**. Each publish is one commit to `main`; Netlify redeploys in about a minute. The admin also edits site settings (emails, phones, socials) and does find-and-replace on page text. Listings live in `data/properties.json`. Use `/admin/?branch=admin-sandbox` to rehearse on a test branch; the checklist is in `docs/ADMIN-TESTING.md`.

## Home hero images

The hero dive loads its pictures through the `images.higgs.ai` proxy (see `PROXY` in `assets/js/dive-data.js`). The site depends on that host being reachable: it is allowed in the CSP (`img-src`, `connect-src`) in `netlify.toml`. If the host changes, update `dive-data.js`, the `index.html` thumbnail and the CSP together. If the pictures fail to load, the page keeps working without the dive.

## Careers form: Netlify setup

The form is a Netlify Form named `careers` (CV upload, honeypot `bot-field`). After the first deploy:

1. Netlify → Site configuration → Forms: make sure **Form detection is enabled** (re-deploy if you switch it on).
2. Netlify → Forms → `careers` → Settings & notifications → Form notifications → add an **email notification** to `careers@sahangroup.lk`.

Until step 2 is done, submissions are only stored in Netlify.

## Tests

```bash
cd tests && npm install
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node run.cjs        # all suites (cloud sandbox)
node run.cjs                       # locally, using Playwright's own Chromium
node run.cjs site | engineering | properties | admin | careers    # a single suite
```

`PW_CHROMIUM_PATH` points Playwright at an already-installed Chromium. The tests serve the site with the production CSP, stub `images.higgs.ai` and the GitHub API, and never use the network.

## Domain and crawling

`sitemap.xml` lists Home, Engineering and Careers (Properties is hidden). `robots.txt` blocks `/admin/` and `/careers-thanks.html`. Canonical URLs use `https://sahangroup.lk/`. If the final domain differs, update them in the pages, `sitemap.xml` and `robots.txt`. After the domain is final, add the single www/non-www redirect shown at the bottom of `netlify.toml`.

## History

`CHANGELOG.md` records each pass, newest first.
