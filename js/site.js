// Page behavior shared by every page: navigation, reveals, count-ups, tilt, and loading the
// 3D code only when it is needed.
import { hasWebGL, reducedMotion } from './support.js';

const root = document.documentElement;
const animate = Boolean(window.gsap && window.ScrollTrigger) && !reducedMotion;
if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

/* ---------- Navigation ---------- */
const nav = document.querySelector('.nav');
const menu = nav.querySelector('.nav-toggle');
function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
nav.querySelector('.nav-links').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
nav.addEventListener('focusout', (e) => { if (e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); }
});
new IntersectionObserver(([e]) => nav.classList.toggle('solid', !e.isIntersecting))
  .observe(document.querySelector('.nav-sentinel'));

const links = new Map([...nav.querySelectorAll('a[href^="#"]')].map((a) => [a.hash.slice(1), a]));
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const link = links.get(e.target.id);
    if (e.isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}, { rootMargin: '-45% 0px -54% 0px' });
for (const id of links.keys()) {
  const section = document.getElementById(id);
  if (section) spy.observe(section);
}

/* ---------- Motion ---------- */
// Elements are only hidden here, by the script that also reveals them.
if (animate) {
  const below = [...document.querySelectorAll('[data-reveal]')]
    .filter((el) => el.getBoundingClientRect().top > innerHeight * 0.92);
  gsap.set(below, { autoAlpha: 0, y: 34 });
  ScrollTrigger.batch(below, {
    start: 'top 90%', once: true,
    onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08 }),
  });
  // Keyboard users must never land on something still hidden.
  addEventListener('focusin', (e) => {
    const hidden = e.target.closest('[data-reveal]');
    if (hidden) gsap.to(hidden, { autoAlpha: 1, y: 0, duration: 0.2, overwrite: true });
  });

  for (const el of document.querySelectorAll('[data-count]')) {
    const final = el.textContent;
    const [, before, number, after] = final.match(/^(\D*)([\d,.]+)(.*)$/s);
    const value = Number(number.replaceAll(',', ''));
    const digits = number.split('.')[1]?.length ?? 0;
    const state = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 92%', once: true,
      onEnter: () => gsap.to(state, {
        v: value, duration: 1.3, ease: 'power3.out',
        onUpdate: () => {
          el.textContent = before + state.v.toLocaleString('en-US',
            { minimumFractionDigits: digits, maximumFractionDigits: digits }) + after;
        },
        onComplete: () => { el.textContent = final; },
      }),
    });
  }

  // The large photo stands up out of the honeycomb as it scrolls in.
  const plate = document.querySelector('[data-plate]');
  if (plate) {
    gsap.fromTo(plate, { rotationX: 24, scale: 0.78, transformPerspective: 1300, transformOrigin: '50% 0%' }, {
      rotationX: 0, scale: 1, ease: 'none',
      scrollTrigger: { trigger: plate.parentElement, start: 'top 98%', end: 'top 30%', scrub: 0.6 },
    });
  }

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    for (const el of document.querySelectorAll('[data-tilt]')) {
      gsap.set(el, { transformPerspective: 1000 });
      const rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power2.out' });
      const ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power2.out' });
      el.addEventListener('pointermove', (e) => {
        const box = el.getBoundingClientRect();
        ry(((e.clientX - box.left) / box.width - 0.5) * 7);
        rx((0.5 - (e.clientY - box.top) / box.height) * 7);
      });
      el.addEventListener('pointerleave', () => { rx(0); ry(0); });
    }
  }
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/* ---------- 3D ---------- */
const webgl = hasWebGL();
const drop = () => { root.classList.remove('gl'); root.classList.add('no-gl'); window.ScrollTrigger?.refresh(); };
if (!webgl) root.classList.add('no-gl');

const scene = document.getElementById('scene');
if (scene && webgl && window.ScrollTrigger) {
  root.classList.add('gl');
  import('./home.js')
    .then(({ startHome }) => startHome({ canvas: scene, labels: document.getElementById('scene-labels'), onLost: drop }))
    .then(() => { root.classList.add('gl-ready'); ScrollTrigger.refresh(); })
    .catch((error) => { console.warn('The 3D scene could not start.', error); drop(); });
}

// Each case study names its module; it loads shortly before its first section scrolls into view.
for (const el of document.querySelectorAll('[data-module]')) {
  const watch = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    watch.disconnect();
    import(`./${el.dataset.module}.js`).then((m) => m.start(el, { webgl }));
  }, { rootMargin: '600px' });
  watch.observe(el);
}
