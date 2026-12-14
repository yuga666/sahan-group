/* Hero films (Engineering, Careers): the film plays only when the visitor allows motion,
   and pauses while it is off screen. With reduced motion the poster stays. */
(function () {
  'use strict';
  var v = document.querySelector('[data-hero-video]');
  if (!v) return;
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var inView = true;
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function apply() {
    if (mq.matches) { v.autoplay = false; v.pause(); return; }
    v.autoplay = true;
    if (inView) play(); else v.pause();
  }
  apply();
  if (mq.addEventListener) mq.addEventListener('change', apply);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (mq.matches) return;
      if (inView) play(); else v.pause();
    }).observe(v);
  }
})();
