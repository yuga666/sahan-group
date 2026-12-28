# Handoff: Home scroll cue and brand fonts (28 Dec 2026)

## Why
Visitors should meet Kaze and Pure Spring inside the Home loop. Before this change the hero left the screen after about
four pictures of scrolling, while Kaze is 13 pictures in. Phones and tablets had no scroll hint at all.

## Approaches considered
1. A cue only. Smallest, but it would invite people to scroll and still never show Kaze.
2. A button that plays the dive to Kaze. Works, but it is a second way to move and says "tap", not "scroll".
3. **Chosen:** a cue, plus a longer runway where the page scroll itself moves the dive.

## Scroll behaviour
| Item | Value | Where |
|---|---|---|
| Runway | `.dive` 420vh (320vh of scrolling); 220vh with `.is-still` (no WebGL or no pictures) | `dive.css` |
| Start and end | T 4.1 to T 18.2 (Kaze is 17, Pure Spring is 18) | `START_T`, `SCROLL_END_T` in `dive-math.js` |
| Smoothing | 7/s, at most 14 pictures per second | `GLIDE_RATE`, `GLIDE_MAX` |
| Unchanged | slow drift, mouse drag, Space to pause | `dive.js` |

Arrow and Page keys scroll the page, and that alone moves the loop. Scrolling to the top returns to the opening picture.
Scrolling done while the pictures load is applied when the loop starts. If they have not arrived in 30 s, the still stays.

If the picture order changes, update `SCROLL_END_T`. If a visitor waits first, the pictures left are spread over the
scrolling left. If the drift has already passed Pure Spring, scrolling carries on around the loop.

## Cue
Copy: **Scroll now** / See who we are. It is text, not a button, and takes no clicks.

| Width | Position | Layout |
|---|---|---|
| 1400px and up | bottom centre | stacked, mouse 24 x 38px |
| 760 to 1399px | bottom right (`--dive-side`) | stacked |
| under 760px | one row under the intro, 26px from the bottom | mouse 20 x 32px |

| State | Behaviour |
|---|---|
| Loading | hidden, then rises 16px and fades in with the intro |
| Scrolling | stays |
| Last 3% of the runway | `.is-dived`: fades out in .5s, returns on the way back up |
| Reduced motion | the dot in the mouse stands still; scrolling still moves the pictures |

## Fonts
| Token | Stack | Use |
|---|---|---|
| `--font-body` | Helvetica Neue, Heros, Helvetica, Arial | text, menus, buttons, hero headline, small Engineering card titles |
| `--font-display` | Optima, Marcellus | page and section headings, large numbers |

Helvetica Neue and Optima are commercial fonts that ship with Apple devices, so iPhone, iPad and Mac show the real ones.
Windows and Android show free stand-ins: Heros (a subset of TeX Gyre Heros, a Helvetica clone) and Marcellus (flared like
Optima). To show the real fonts everywhere, buy web licences, add the woff2 files to `assets/fonts/`, and add
`@font-face` rules named "Helvetica Neue" and "Optima" in `site.css`.

Display headings are weight 400 because Marcellus has one weight.

## Checks
`tests/dive-math.test.mjs` (runway maths) and `tests/site.cjs` (Kaze and Pure Spring reached on desktop and phone, cue
clear of the intro at 390, 1024, 1200 and 1440px, fonts on every page).
