/* main.js — shared site behavior: theme, accent, nav, reveals */
(function () {
  'use strict';

  // ---- Theme ----
  const root = document.documentElement;
  const savedTheme = localStorage.getItem('da-theme') || 'dark';
  root.setAttribute('data-theme', savedTheme);

  const savedAccent = localStorage.getItem('da-accent');
  if (savedAccent) root.style.setProperty('--accent-h', savedAccent);

  function setTheme(t) {
    root.setAttribute('data-theme', t);
    localStorage.setItem('da-theme', t);
    syncThemeIcon();
  }
  function syncThemeIcon() {
    const isDark = root.getAttribute('data-theme') === 'dark';
    document.querySelectorAll('[data-theme-icon]').forEach((el) => {
      el.innerHTML = isDark ? SUN : MOON;
    });
  }
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  document.addEventListener('click', (e) => {
    const tt = e.target.closest('[data-theme-toggle]');
    if (tt) {
      setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    }
  });
  syncThemeIcon();

  // ---- Appearance popover + accent swatches ----
  const pop = document.getElementById('appearance-pop');
  const popBtn = document.getElementById('appearance-btn');
  if (popBtn && pop) {
    popBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pop.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!pop.contains(e.target) && e.target !== popBtn) pop.classList.remove('open');
    });
  }
  function syncSwatches() {
    const cur = root.style.getPropertyValue('--accent-h').trim() || '152';
    document.querySelectorAll('.swatch').forEach((s) => {
      s.setAttribute('aria-pressed', s.dataset.h === cur ? 'true' : 'false');
    });
  }
  document.querySelectorAll('.swatch').forEach((s) => {
    s.style.background = `oklch(0.75 0.17 ${s.dataset.h})`;
    s.addEventListener('click', () => {
      root.style.setProperty('--accent-h', s.dataset.h);
      localStorage.setItem('da-accent', s.dataset.h);
      syncSwatches();
    });
  });
  syncSwatches();

  // ---- Nav scroll state ----
  const nav = document.querySelector('.nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // ---- Scroll-based reveals (robust everywhere; no IntersectionObserver) ----
  function inView(el, m) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (!vh) return true; // zero-height capture/print context → just reveal
    const r = el.getBoundingClientRect();
    return r.top < vh * (m || 0.92) && r.bottom > 0;
  }
  const revealQueue = [];
  // shared hook other scripts (charts.js) use to run code when an element enters view
  window.onReveal = function (el, cb) {
    if (!el) return;
    if (inView(el)) cb();
    else revealQueue.push({ el: el, cb: cb });
  };
  function checkReveals() {
    document.querySelectorAll('.reveal:not(.in)').forEach((el) => {
      if (inView(el)) {
        el.classList.add('in');
      }
    });
    for (let i = revealQueue.length - 1; i >= 0; i--) {
      if (inView(revealQueue[i].el)) { revealQueue[i].cb(); revealQueue.splice(i, 1); }
    }
    fillBars(false);
  }

  // ---- Bar fills (independent of reveals; bulletproof) ----
  // Each [data-fill] bar fills based on its OWN position. A guaranteed
  // fallback force-fills any remaining bars after load so none stay empty.
  function fillBars(force) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    document.querySelectorAll('[data-fill]').forEach((b) => {
      if (b.dataset.filled) return;
      const r = b.getBoundingClientRect();
      const visible = !vh || (r.top < vh * 1.05 && r.bottom > -40);
      if (force || visible) {
        b.style.setProperty('transform', 'scaleX(' + (parseFloat(b.dataset.fill) / 100) + ')', 'important');
        b.dataset.filled = '1';
      }
    });
  }
  window.addEventListener('scroll', checkReveals, { passive: true });
  window.addEventListener('resize', checkReveals);
  window.addEventListener('load', () => { checkReveals(); setTimeout(() => fillBars(true), 1600); });
  checkReveals();
  requestAnimationFrame(checkReveals);
  // safety net even if 'load' already fired
  setTimeout(() => fillBars(true), 1800);
  // expose for late-registered hooks
  window.checkReveals = checkReveals;

  // ---- Active nav link on scroll (index page) ----
  const sections = [...document.querySelectorAll('section[id]')];
  const navLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')];
  if (sections.length && navLinks.length) {
    function spy() {
      const y = window.scrollY + 140;
      let current = sections[0].id;
      sections.forEach((s) => { if (s.offsetTop <= y) current = s.id; });
      navLinks.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === '#' + current));
    }
    window.addEventListener('scroll', spy, { passive: true });
    spy();
  }
})();
