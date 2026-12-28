# Home hero: endless zoom dive (from Yuga's AERIS brief, rebranded for Sahan Group)

Picture data (24 files, titles, card lines, heights, water regions, chapters) lives in `assets/js/dive-data.js`.
Image URL = `pictureUrl(file, w)` with w ∈ {512, 1024, 2048, 4096} and q = {72, 80, 78, 74}. Always output=webp,
default=1. The small card thumbnail uses the 512 px URL of the picture it names. Do not generate or substitute
other images.

## 2. How the zoom is drawn
- One canvas fills the viewport (fixed, behind the hero UI), drawn with WebGL 2 in a single pass: every screen
  pixel is taken from the one picture that shows there, and only inside a soft edge are two blended, so cost does
  not grow with the number of pictures stacked. Background while loading: #0d1420.
- Position is one real number T, counted in pictures. T = k + f (k integer, 0 ≤ f < 1). Picture k is drawn
  centred, enlarged by 2^f; picture k+1 over its middle at half that size; k+2 over that at a quarter. Three
  pictures always take part. Indices wrap around the ring (mod 24), so T can grow or shrink forever.
- Pictures are square and cover the screen: at f = 0 the side of picture k equals max(viewport width, height).
  Everything zooms about the exact centre of the screen.
- The two pictures laid on top fade out at their edges over 3% of their side (smoothstep), so borders never
  show. For the first one on top, that soft edge closes to nothing as f goes from 0.72 to 1 (smoothstep): at
  f = 1 it covers its square completely, which is exactly what the screen shows when k ticks over. Nothing
  changes on screen at the handover. No seams, cross-fades or cuts, in either direction.
- Sharpness: every picture is loaded at 512 px before the page opens (the loader's progress bar follows this).
  Around the current position keep better versions: 1024 px for pictures up to nine ahead and five behind
  (loaded one at a time, nearest first, dropped beyond thirteen away), and a sharp version for the picture on
  screen, the next three in the direction of travel and one behind. Sharp = 4096 px when the canvas is wider
  than 1100 device px on a non-phone, 2048 px above 560, otherwise 1024. At most three sharp downloads at once;
  sharp versions more than three pictures away are released (six for 2048). A better version fades in over the
  one shown in 0.45 s. Textures use mipmaps with trilinear filtering; mip level computed from on-screen size,
  bias -0.5.
- Nothing may hold up a frame (steady 120 fps on 120 Hz). Large pictures (2048, 4096) are uploaded a strip at a
  time: 128 rows/frame for 4096, 256 rows for 2048 (two strips per frame on 60 Hz). Their half-size mip level is
  then built in four bands on following frames, remaining levels in one more frame; a picture is only shown once
  complete. 4096 textures are never thrown away but handed on to the next picture; five are created while the
  loader is up. While the dive moves faster than 1.4 pictures/s no sharp downloads start; 1024 carries the view.
  Sharp pictures still downloading but more than four pictures behind are let go.
- A picture drawn larger than its file is firmed up: each texel pushed away from the average of its four
  neighbours, never past the lightest/darkest of them (strength rises from 0 when one texel covers 0.7 screen
  px to a max of 1.4).
- Device pixel ratio capped at 2, lowered in quarter steps while the canvas would exceed 9.5 million pixels.
- Still water breathes: in pictures with a `water` region, water inside that picture's own ring is displaced by a
  fraction of a pixel in fine horizontal ripples that drift slowly, with a faint glint; it dies away toward both
  edges of the ring so joins stay exact; off for prefers-reduced-motion. Region: top edge as fraction of picture
  height; half-width at that edge and how much it widens toward the bottom, as fractions of width.

## 3. Movement and input
- Opens at T = 4.1 and never stands still: left alone it drifts inward at 0.085 pictures/s.
- SCROLL (owner request 28 Dec 2026, replaces the wheel and touch pushes below): the page scroll moves the dive. The runway
  (`.dive` 420vh, so 320vh of scrolling) carries the loop from wherever it is to T = 18.2: past Kaze (17), into Pure
  Spring (18). Each step is handed out smoothly (rate 7/s, at most 14 pictures/s); scrolling back to the top returns to the opening picture. Arrow and Page keys only scroll the page. See `scrollDive` and `glideStep`.
- (Until 28 Dec) Wheel/trackpad: each wheel event adds clamp(deltaY, -240, 240) × 0.0022 pictures/s to the speed (line/page
  modes converted to px first). Down dives in, up backs out.
- Drag (mouse/touch): every px dragged upward adds 0.008 to speed, downward subtracts. Cursor grab / grabbing.
- Keys: ArrowDown/PageDown +0.9, ArrowUp/PageUp -0.9, Space pauses/resumes the drift (only while the hero is
  in view and focus is not in a form field).
- Speed limited to ±3.2 pictures/s. After a push speed eases back to the drift exponentially (rate 1.6/s while
  faster than the drift, 0.8/s while slower). Drift keeps the direction of the last real push.
- Clicking the first card gives a push of +1.5.
- prefers-reduced-motion: no drift; moves only on scroll, drag or keys.
- SAHAN ADAPTATION: the hero sits in a pinned section (`.dive`, height 420vh, or 220vh when only the still picture can show; inner sticky 100vh). Page scroll
  is NOT blocked: scrolling moves the dive AND the page; once the runway ends, #about scrolls up over the
  hero with a rounded top edge. When the hero is fully off screen the render loop pauses (resume on return).

## 4. Interface (over the picture)
Fonts: Helvetica Neue (`--font-body`; since 28 Dec, was Poppins). Text white unless noted. Two shades:
from top rgba(8,14,26,.42) → transparent at 24% height; from bottom rgba(6,10,20,.72) → → .38 at 38% → transparent at 64% (deeper since 1 Dec so the intro reads on bright photos).
- Navigation: the shared site header (top, padding 30px top, 6.5vw sides), Helvetica 13px/500, link gap
  clamp(18px, 3vw, 52px); hover: 1px white underline grows from the left in .5s and leaves to the right.
- (Replaced 30 Nov by the Sahan Group logo image.) Was: wordmark top centre: "SAHAN" Marcellus clamp(30px, 3.1vw, 46px) letter-spacing .2em; under it "GROUP" Poppins
  10px/600 letter-spacing .42em.
- Fixed Sahan intro bottom-left (owner request 1 Dec; replaces the chapter headline, which no longer changes):
  "EST. 2001 · GAMPAHA" (sun, 28px hairline) and "SAHAN GROUP · SRI LANKA", h1 "25 years of / proven trust."
  (second line sun), five sector pills (Real estate, Hospitality, F&B, Financial services, Logistics) and the
  lede "Five sectors, one group. A quarter century of delivery behind every one." The copy is the owner's own.
- (REMOVED 30 Nov at the owner's request — no cards over the hero.) Was: Two white cards bottom-right (right 4.2vw, same bottom, 16px apart), radius 20px, text #121418, shadow
  0 20px 50px -18px rgba(0,0,0,.45), lift 4px on hover. Card one (min-width 270px) names the picture the dive
  reaches next: 96×74 thumbnail radius 13px, "NEXT" (10px/600, .22em, #9aa1ad), title (15px/600), one line
  (11px, #6b7280), 24px black round arrow button top right that nudges 3px on hover; title/line swap with a quick
  fade. Card two: height number 34px/600 tabular figures + small "m", under it "above sea level" (12px, #8b93a1);
  number glides smoothly.
- Height ruler right edge (2.1vw in, from 18vh to 30vh above the bottom): 1px white line at 55% opacity, tick
  every 10 m from 0–240 m (long ticks + labels "0 m","60 m","120 m","180 m","240 m"), and an 11px white dot with a
  soft warm glow riding the line at the current height.
- Scroll cue (28 Dec, all screen sizes): gold outlined mouse with a dot that drops and fades every 1.6s, "Scroll now"
  (gold, 14px/700) and "See who we are" (white, 13px/500). Stays until Pure Spring is reached. Full spec: SCROLL-CUE-AND-FONTS.md.
- Loader: full-screen #0d1420 with the Sahan Group logo and a 160px hairline that fills as the 512px pictures
  arrive; fades out over 1s, then nav, headline, cards and ruler rise 16px and fade in, staggered .15–.6s
  (cubic-bezier(.16,1,.3,1)). If WebGL 2 is unavailable or images fail, show a static fallback (still image or
  gradient) and still remove the loader within 6s.

## 5. Chapters, cards, heights
Chapter from the integer picture index of the picture filling most of the screen. First card always shows the
picture after the one that currently fills most of the screen. Between two pictures the height eases smoothly.

## 6. Small screens
The scroll cue shows at every width (positions in SCROLL-CUE-AND-FONTS.md). Below 760px the side links and ruler are hidden, wordmark stays centred,
headline 12vw and sits 150px above the bottom, the two cards span the width at the bottom (20px insets, 10px
apart; thumbnail 64×52, no arrow button, long card text ends in an ellipsis). Picture always covers the screen.
