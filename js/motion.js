/* ==========================================================================
   Dapur Praktis — motion.js
   Scroll progress, floating WhatsApp FAB, staggered IntersectionObserver,
   animated stat counters, 3D cursor tilt + spotlight, ambient warm steam
   canvas on hero photo, and fly-to-cart micro-interaction.
   ========================================================================== */
(function () {
  'use strict';

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 1. Scroll progress, sticky header, parallax & WA FAB ----------
  function initScrollEffects() {
    const header = document.querySelector('.site-header');
    const progress = document.getElementById('scroll-progress');
    const waFab = document.getElementById('wa-fab');
    let ticking = false;

    const onScroll = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        const y = window.scrollY || window.pageYOffset || 0;
        const docH = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);

        if (header) header.classList.toggle('scrolled', y > 20);
        if (progress) progress.style.width = Math.min((y / docH) * 100, 100).toFixed(2) + '%';
        if (waFab) waFab.classList.toggle('visible', y > 260);

        if (!reduced) {
          const cards = document.querySelectorAll('.hero-float-card');
          cards.forEach(function (c, i) {
            const depth = (i % 2 === 0 ? -1 : 1) * Math.min(y * 0.045, 28);
            c.style.marginTop = depth + 'px';
          });
        }
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ---------- 2. Reveal-on-scroll observer (shared globally with app.js) ----------
  function initRevealOnScroll() {
    if (reduced || !('IntersectionObserver' in window)) {
      document.querySelectorAll('[data-reveal]').forEach(function (el) {
        el.style.opacity = '1';
        el.style.transform = 'none';
        el.classList.add('revealed');
      });
      return;
    }

    const style = document.createElement('style');
    style.textContent =
      '[data-reveal]{opacity:0;transform:translateY(26px) scale(0.985);transition:opacity .72s cubic-bezier(.16,1,.3,1),transform .72s cubic-bezier(.16,1,.3,1);}' +
      '[data-reveal].revealed{opacity:1;transform:none}';
    document.head.appendChild(style);

    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          const delay = Number(e.target.dataset.revealDelay || 0);
          setTimeout(function () {
            e.target.classList.add('revealed');
          }, delay);
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });

    window.RevealObserver = io;
    document.querySelectorAll('[data-reveal]').forEach(function (el) {
      io.observe(el);
    });
  }

  // ---------- 3. Animated stat counters ----------
  function initCounters() {
    const counters = document.querySelectorAll('[data-counter]');
    if (!counters.length || reduced) return;

    counters.forEach(function (el) {
      const target = parseInt(el.dataset.counter, 10);
      if (isNaN(target)) return;
      const duration = 900;
      const start = performance.now();
      el.textContent = '0';

      function step(now) {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased);
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = target;
      }
      setTimeout(function () { requestAnimationFrame(step); }, 350);
    });
  }

  // ---------- 4. Interactive 3D tilt + spotlight glow ----------
  function initTiltCards() {
    if (reduced) return;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

    function attachTilt(el) {
      if (el.dataset.tiltBound) return;
      el.dataset.tiltBound = '1';
      const mode = el.dataset.tilt || 'card';
      const maxDeg = mode === 'subtle' ? 4.5 : 6;

      el.addEventListener('pointermove', function (e) {
        const rect = el.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const rx = (0.5 - py) * maxDeg * 2;
        const ry = (px - 0.5) * maxDeg * 2;

        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        el.style.transform =
          'perspective(950px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-4px)';
      });

      el.addEventListener('pointerleave', function () {
        el.style.transform = '';
      });
    }

    document.querySelectorAll('[data-tilt]').forEach(attachTilt);

    // Subtle parallax on hero Polaroids
    const stage = document.querySelector('.hero-stage');
    if (stage) {
      const dishTop = stage.querySelector('.dish-top');
      const dishBottom = stage.querySelector('.dish-bottom');
      stage.addEventListener('pointermove', function (e) {
        const rect = stage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        if (dishTop) dishTop.style.marginLeft = (nx * 16).toFixed(1) + 'px';
        if (dishBottom) dishBottom.style.marginRight = (-nx * 16).toFixed(1) + 'px';
        if (dishTop) dishTop.style.marginTop = (ny * 12).toFixed(1) + 'px';
        if (dishBottom) dishBottom.style.marginBottom = (-ny * 12).toFixed(1) + 'px';
      });
      stage.addEventListener('pointerleave', function () {
        if (dishTop) { dishTop.style.marginLeft = ''; dishTop.style.marginTop = ''; }
        if (dishBottom) { dishBottom.style.marginRight = ''; dishBottom.style.marginBottom = ''; }
      });
    }
  }

  // ---------- 5. Warm rising steam wisps & golden kitchen sparks over Hero photo ----------
  function initHeroSteamCanvas() {
    const canvas = document.getElementById('hero-3d');
    if (!canvas || reduced) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, rafId = null, running = true;
    const sparks = [];
    const wisps = [];
    const SPARK_COUNT = 26;
    const WISP_COUNT = 12;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth || 400;
      h = canvas.clientHeight || 400;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnSpark(randomY) {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 10,
        r: 1.2 + Math.random() * 2.4,
        vy: -(0.35 + Math.random() * 0.65),
        vx: (Math.random() - 0.5) * 0.35,
        alpha: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2
      };
    }

    function spawnWisp(randomY) {
      return {
        x: w * (0.18 + Math.random() * 0.55),
        y: randomY ? h * (0.2 + Math.random() * 0.6) : h * 0.62,
        r: 22 + Math.random() * 34,
        vy: -(0.28 + Math.random() * 0.32),
        life: randomY ? Math.random() : 0,
        maxLife: 1,
        sway: Math.random() * Math.PI * 2
      };
    }

    resize();
    for (let i = 0; i < SPARK_COUNT; i++) sparks.push(spawnSpark(true));
    for (let i = 0; i < WISP_COUNT; i++) wisps.push(spawnWisp(true));

    document.addEventListener('visibilitychange', function () {
      running = !document.hidden;
      if (running && !rafId) draw();
    });

    function draw(t) {
      if (!running) { rafId = null; return; }
      rafId = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, w, h);

      // Soft warm rising steam puffs
      for (let i = 0; i < wisps.length; i++) {
        const p = wisps[i];
        p.y += p.vy;
        p.x += Math.sin((t || 0) * 0.0014 + p.sway) * 0.32;
        p.r += 0.08;
        p.life += 0.004;

        const fade = Math.sin(Math.min(p.life, 1) * Math.PI);
        if (p.life >= 1 || p.y < -40) {
          wisps[i] = spawnWisp(false);
          continue;
        }
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grad.addColorStop(0, 'rgba(255, 250, 242, ' + (fade * 0.16).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(255, 250, 242, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle golden warmth sparks
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.y += s.vy;
        s.x += s.vx + Math.sin((t || 0) * 0.002 + s.phase) * 0.18;
        if (s.y < -12) {
          sparks[i] = spawnSpark(false);
          continue;
        }
        const pulse = 0.65 + 0.35 * Math.sin((t || 0) * 0.004 + s.phase);
        ctx.fillStyle = 'rgba(255, 224, 178, ' + (s.alpha * pulse).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    window.addEventListener('resize', resize);
    requestAnimationFrame(draw);
  }

  // ---------- 6. Fly-to-cart thumbnail animation ----------
  function flyToCart(sourceEl) {
    if (reduced || !sourceEl) return;
    const cartBtn = document.getElementById('cart-open');
    if (!cartBtn) return;

    const card = sourceEl.closest('.product-card, .product-qv-modal');
    const imgEl = card ? card.querySelector('img') : null;
    const srcRect = (imgEl || sourceEl).getBoundingClientRect();
    const dstRect = cartBtn.getBoundingClientRect();

    const flyer = document.createElement('img');
    flyer.className = 'fly-cart-item';
    flyer.src = imgEl ? imgEl.src : '';
    flyer.alt = '';
    flyer.style.left = (srcRect.left + srcRect.width / 2 - 28) + 'px';
    flyer.style.top = (srcRect.top + srcRect.height / 2 - 28) + 'px';
    flyer.style.transform = 'scale(1)';
    flyer.style.opacity = '1';
    document.body.appendChild(flyer);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        flyer.style.left = (dstRect.left + dstRect.width / 2 - 14) + 'px';
        flyer.style.top = (dstRect.top + dstRect.height / 2 - 14) + 'px';
        flyer.style.transform = 'scale(0.28) rotate(18deg)';
        flyer.style.opacity = '0.2';
      });
    });

    setTimeout(function () {
      flyer.remove();
    }, 680);
  }

  window.DapurMotion = {
    flyToCart: flyToCart
  };

  // ---------- Boot ----------
  function boot() {
    initScrollEffects();
    initRevealOnScroll();
    initCounters();
    initTiltCards();
    initHeroSteamCanvas();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
