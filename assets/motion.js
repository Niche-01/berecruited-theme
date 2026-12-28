/* ==========================================================================
   Be Recruited - central motion controller.
   One controller. Sections declare intent with data attributes; this file
   owns every observer, every rAF loop, and the reduced-motion kill switch.
   ========================================================================== */
(function () {
  'use strict';

  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');
  var SAVE_DATA = (navigator.connection && navigator.connection.saveData) === true;
  var COARSE = window.matchMedia('(pointer: coarse)');

  var BR = (window.BR = window.BR || {});
  BR.reduced = function () { return REDUCE.matches; };
  BR.saveData = SAVE_DATA;

  var teardown = [];
  function onCleanup(fn) { teardown.push(fn); }

  /* ---------------------------------------------------------------- reveal */
  var revealIO = null;
  function initReveal(scope) {
    var nodes = scope.querySelectorAll('[data-reveal]:not(.is-visible)');
    if (!nodes.length) return;
    if (BR.reduced()) {
      nodes.forEach(function (n) { n.classList.add('is-visible'); });
      return;
    }
    if (!revealIO) {
      revealIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('is-visible');
          revealIO.unobserve(e.target);
        });
      }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
      onCleanup(function () { revealIO.disconnect(); revealIO = null; });
    }
    // auto-stagger siblings that share a parent and carry no explicit delay
    var groups = new Map();
    nodes.forEach(function (n) {
      if (!n.style.getPropertyValue('--reveal-delay') && n.dataset.revealDelay == null) {
        var p = n.parentElement;
        var arr = groups.get(p) || [];
        arr.push(n); groups.set(p, arr);
      } else if (n.dataset.revealDelay != null) {
        n.style.setProperty('--reveal-delay', n.dataset.revealDelay + 'ms');
      }
      revealIO.observe(n);
    });
    groups.forEach(function (arr) {
      if (arr.length < 2) return;
      arr.forEach(function (n, i) { n.style.setProperty('--reveal-delay', Math.min(i * 90, 540) + 'ms'); });
    });
  }

  /* --------------------------------------------------- split headline lines */
  function splitLines(scope) {
    scope.querySelectorAll('[data-split="lines"]:not([data-split-done])').forEach(function (el) {
      el.setAttribute('data-split-done', '');
      var lines = el.innerHTML.split(/<br\s*\/?>/i);
      el.innerHTML = lines.map(function (l, i) {
        return '<span class="line-mask" style="--line-i:' + i + '"><span>' + l + '</span></span>';
      }).join('');
    });
    scope.querySelectorAll('[data-split="words"]:not([data-split-done])').forEach(function (el) {
      if (el.children.length) return;
      el.setAttribute('data-split-done', '');
      el.classList.add('word-reveal');
      el.innerHTML = el.textContent.trim().split(/\s+/).map(function (w, i) {
        return '<span class="word" style="--word-i:' + i + '">' + w + '</span>';
      }).join(' ');
    });
  }

  /* -------------------------------------------------------------- counters */
  var counterIO = null;
  function initCounters(scope) {
    var nodes = scope.querySelectorAll('[data-count-to]:not([data-counted])');
    if (!nodes.length) return;
    var paint = function (el, v) {
      var dec = parseInt(el.dataset.countDecimals || '0', 10);
      el.textContent = (el.dataset.countPrefix || '') + v.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (el.dataset.countSuffix || '');
    };
    if (BR.reduced()) {
      nodes.forEach(function (el) { el.setAttribute('data-counted', ''); paint(el, parseFloat(el.dataset.countTo) || 0); });
      return;
    }
    if (!counterIO) {
      counterIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting || e.target.hasAttribute('data-counted')) return;
          var el = e.target;
          el.setAttribute('data-counted', '');
          counterIO.unobserve(el);
          var target = parseFloat(el.dataset.countTo) || 0;
          var dur = parseInt(el.dataset.countDuration || '1500', 10);
          var t0 = performance.now();
          (function step(now) {
            var p = Math.min((now - t0) / dur, 1);
            paint(el, target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(step);
          })(t0);
        });
      }, { threshold: 0.4 });
      onCleanup(function () { counterIO.disconnect(); counterIO = null; });
    }
    nodes.forEach(function (el) { paint(el, 0); counterIO.observe(el); });
  }

  /* ----------------------------------------- pause offscreen / hidden loops */
  var loopIO = null;
  function initLoopPausing(scope) {
    var nodes = scope.querySelectorAll('.marquee, .ambient');
    if (!nodes.length) return;
    if (!loopIO) {
      loopIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var t = e.target;
          if (t.classList.contains('marquee')) t.classList.toggle('is-paused', !e.isIntersecting);
          else t.style.setProperty('animation-play-state', e.isIntersecting ? 'running' : 'paused');
          var before = t.querySelector(':scope > *');
          if (t.classList.contains('ambient')) t.dataset.offscreen = e.isIntersecting ? '' : 'true';
        });
      }, { rootMargin: '120px' });
      onCleanup(function () { loopIO.disconnect(); loopIO = null; });
    }
    nodes.forEach(function (n) { loopIO.observe(n); });
  }

  /* --------------------------------------------------------- magnetic CTAs */
  function initMagnetic(scope) {
    if (BR.reduced() || COARSE.matches) return;
    scope.querySelectorAll('.magnetic:not([data-magnetic-done])').forEach(function (el) {
      el.setAttribute('data-magnetic-done', '');
      var raf = 0, tx = 0, ty = 0, cx = 0, cy = 0, active = false;
      function loop() {
        cx += (tx - cx) * 0.16; cy += (ty - cy) * 0.16;
        el.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
        if (active || Math.abs(cx) > 0.1 || Math.abs(cy) > 0.1) raf = requestAnimationFrame(loop);
        else { el.style.transform = ''; raf = 0; }
      }
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        tx = (e.clientX - (r.left + r.width / 2)) * 0.28;
        ty = (e.clientY - (r.top + r.height / 2)) * 0.34;
        active = true;
        if (!raf) raf = requestAnimationFrame(loop);
      });
      el.addEventListener('pointerleave', function () { tx = 0; ty = 0; active = false; if (!raf) raf = requestAnimationFrame(loop); });
    });
  }

  /* ----------------------------------------------------------- tilt panels */
  function initTilt(scope) {
    if (BR.reduced() || COARSE.matches) return;
    scope.querySelectorAll('[data-tilt]:not([data-tilt-done])').forEach(function (el) {
      el.setAttribute('data-tilt-done', '');
      el.classList.add('tilt');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(900px) rotateX(' + (-py * 5).toFixed(2) + 'deg) rotateY(' + (px * 6).toFixed(2) + 'deg) translateY(-6px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }

  /* ------------------------------------------- GSAP: parallax, pin, scrub */
  function initGsap(scope) {
    if (BR.reduced() || !window.gsap || !window.ScrollTrigger) return;
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);

    // parallax layers
    scope.querySelectorAll('.parallax:not([data-gsap-done])').forEach(function (wrap) {
      wrap.setAttribute('data-gsap-done', '');
      if (COARSE.matches) return;
      wrap.querySelectorAll('.parallax__layer').forEach(function (layer) {
        var depth = parseFloat(layer.dataset.depth || '0.25');
        gsap.fromTo(layer, { yPercent: -depth * 50 }, {
          yPercent: depth * 50, ease: 'none',
          scrollTrigger: { trigger: wrap, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
        });
      });
    });

    // vertical progress tracks (process steps)
    scope.querySelectorAll('[data-track]:not([data-gsap-done])').forEach(function (el) {
      el.setAttribute('data-gsap-done', '');
      gsap.to(el, {
        '--track-progress': 1, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 72%', end: 'bottom 60%', scrub: 0.6 },
      });
    });

    // scroll progress bar
    var bar = document.querySelector('.scroll-progress');
    if (bar && !bar.hasAttribute('data-gsap-done')) {
      bar.setAttribute('data-gsap-done', '');
      gsap.to(bar, {
        scaleX: 1, ease: 'none',
        scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
      });
    }
  }

  /* -------------------------------------------------------- Lenis + rAF */
  function initLenis() {
    if (BR.reduced() || !window.Lenis || window.__brLenis) return;
    var lenis = new window.Lenis({ duration: 1.05, smoothWheel: true, syncTouch: false });
    window.__brLenis = lenis;
    var raf = 0, running = true;
    function frame(t) { if (running) lenis.raf(t); raf = requestAnimationFrame(frame); }
    raf = requestAnimationFrame(frame);
    if (window.ScrollTrigger) {
      lenis.on('scroll', window.ScrollTrigger.update);
      window.ScrollTrigger.refresh();
    }
    document.addEventListener('visibilitychange', function () { running = !document.hidden; });
    // The browser restores the previous scroll position after Lenis has already
    // read it as 0, leaving its internal offset stale: the first anchor click
    // then computes its target against the wrong origin and jumps to the top.
    // Re-sync once the restore has settled.
    window.addEventListener('load', function () { lenis.reset(); });
    // in-page anchors route through Lenis so smooth scroll stays consistent
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var t = document.querySelector(id);
      if (!t) return;
      e.preventDefault();
      lenis.scrollTo(t, { offset: -90 });
      history.pushState(null, '', id);
    });
  }

  /* ------------------------------------------------------------- boot */
  function init(scope) {
    scope = scope || document;
    splitLines(scope);
    initReveal(scope);
    initCounters(scope);
    initLoopPausing(scope);
    initMagnetic(scope);
    initTilt(scope);
    initGsap(scope);
  }
  BR.init = init;

  function boot() {
    init(document);
    initLenis();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Theme editor: sections are swapped in and out of the DOM at runtime.
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
  document.addEventListener('shopify:section:unload', function () {
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  });
  document.addEventListener('shopify:section:select', function (e) { init(e.target); });

  REDUCE.addEventListener('change', function () {
    if (!BR.reduced()) return;
    teardown.splice(0).forEach(function (fn) { try { fn(); } catch (err) {} });
    document.querySelectorAll('[data-reveal]').forEach(function (n) { n.classList.add('is-visible'); });
    if (window.ScrollTrigger) window.ScrollTrigger.getAll().forEach(function (t) { t.kill(); });
    if (window.__brLenis) { window.__brLenis.destroy(); window.__brLenis = null; }
  });
})();
