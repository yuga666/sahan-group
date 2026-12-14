/* Sahan Engineering page: the hero film plays only when the visitor allows motion,
   and pauses while it is off screen. With reduced motion the poster stays. */
(function () {
  'use strict';
  var v = document.querySelector('[data-hero-video]');
  if (!v) return;
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function apply() {
    if (mq.matches) { v.autoplay = false; v.pause(); return; }
    v.autoplay = true;
    play();
  }
  apply();
  if (mq.addEventListener) mq.addEventListener('change', apply);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      if (mq.matches) return;
      if (entries[0].isIntersecting) play(); else v.pause();
    }).observe(v);
  }
})();
