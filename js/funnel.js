// The qualification funnel: a field of hexagons, each about 1% of the properties, that
// empties gate by gate.
import { reducedMotion } from './support.js';

const COLS = 11;
const R = 13;

export function start(root) {
  const steps = [...root.querySelectorAll('button.funnel-step')];
  const readout = document.getElementById('funnel-readout');
  const svg = root.querySelector('svg');
  // One hexagon per rounded percentage point. Group 0 is "all properties", the last is what stays.
  const whole = steps.slice(1).map((s) => Number(s.dataset.share));
  const total = whole.reduce((a, b) => a + b, 0);
  const kept = whole.length;

  // The hexagons that stay sit in the middle; the ones that go first are furthest out.
  const w = Math.sqrt(3) * R, rows = Math.ceil(total / COLS);
  svg.setAttribute('viewBox', `0 0 ${(COLS + 0.5) * w + 2} ${rows * 1.5 * R + R}`);
  const spots = Array.from({ length: total }, (_, i) => {
    const row = Math.floor(i / COLS);
    return { x: ((i % COLS) + 0.5 + (row % 2) / 2) * w, y: row * 1.5 * R + R };
  });
  const cx = (COLS * w) / 2, cy = (rows * 1.5 * R) / 2;
  spots.sort((a, b) => Math.hypot(b.x - cx, b.y - cy) - Math.hypot(a.x - cx, a.y - cy));
  const hex = Array.from({ length: 6 }, (_, k) => {
    const a = ((k * 60 + 30) * Math.PI) / 180;
    return `${(Math.cos(a) * (R - 1.5)).toFixed(2)},${(Math.sin(a) * (R - 1.5)).toFixed(2)}`;
  }).join(' ');
  const cells = [];
  whole.forEach((n, group) => {
    for (let i = 0; i < n; i++) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const { x, y } = spots[cells.length];
      g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      g.innerHTML = `<polygon points="${hex}"/>`;
      svg.append(g);
      cells.push({ el: g.firstChild, group: group + 1 });
    }
  });

  const css = getComputedStyle(document.documentElement);
  const gold = css.getPropertyValue('--gold').trim(), idle = css.getPropertyValue('--steel-2').trim();
  const metal = css.getPropertyValue('--metal').trim();
  let timer = 0, watch = null;
  function show(k) {
    steps.forEach((s, i) => (i === k ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current')));
    readout.textContent = steps[k].dataset.why;
    for (const { el, group } of cells) {
      const stays = group === kept;
      const gone = group <= k && !stays;
      const fill = stays ? (k === kept ? gold : metal) : idle;
      const to = { opacity: gone ? 0 : 1, y: gone ? 60 : 0, scale: gone ? 0.3 : 1, fill, transformOrigin: '50% 50%' };
      if (reducedMotion || !window.gsap) {
        el.style.opacity = to.opacity;
        el.style.fill = fill;
      } else gsap.to(el, { ...to, duration: 0.7, delay: Math.random() * 0.45, ease: gone ? 'power2.in' : 'power2.out', overwrite: true });
    }
  }
  function play(k = 0) {
    show(k);
    if (k < steps.length - 1) timer = setTimeout(() => play(k + 1), 1700);
  }
  // Once someone takes over, the automatic run never starts or resumes.
  const takeOver = () => { clearTimeout(timer); watch?.disconnect(); };
  steps.forEach((s, i) => s.addEventListener('click', () => { takeOver(); show(i); }));
  document.getElementById('funnel-play').addEventListener('click', () => { takeOver(); play(); });
  if (reducedMotion) { show(steps.length - 1); return; }
  show(0);
  watch = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    watch.disconnect();
    clearTimeout(timer);
    play();
  }, { threshold: 0.35 });
  watch.observe(root);
}
