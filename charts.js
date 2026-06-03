/* charts.js — count-ups + calibration canvas (theme-aware) for the case study */
(function () {
  'use strict';

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  // ---------- count-up numbers ----------
  function countUp(el) {
    const target = parseFloat(el.dataset.count);
    const dec = el.dataset.dec ? +el.dataset.dec : 0;
    const suffix = el.dataset.suffix || '';
    const t0 = performance.now(), dur = 1100;
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = (target * e).toFixed(dec) + suffix;
      if (k < 1) requestAnimationFrame(step);
      else el.textContent = target.toFixed(dec) + suffix;
    })(t0);
  }
  const countObs = document.querySelectorAll('[data-count]');
  countObs.forEach((el) => window.onReveal(el, () => countUp(el)));

  // ---------- calibration curve ----------
  // logreg reliability points (predicted, actual) — from the model's calibration analysis
  const CAL = [
    [0.21, 0.10], [0.34, 0.28], [0.42, 0.44], [0.48, 0.44], [0.54, 0.63],
    [0.60, 0.63], [0.65, 0.73], [0.70, 0.75], [0.77, 0.78], [0.85, 0.86],
  ];
  let calProgress = 0, calAnimating = false;

  function drawCalibration() {
    const cv = document.getElementById('cal-canvas');
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 44, r: 16, t: 16, b: 36 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const X = (v) => pad.l + v * pw;
    const Y = (v) => pad.t + (1 - v) * ph;

    const line = css('--line'), muted = css('--muted'), accent = css('--accent'), fg = css('--fg-2');

    // grid
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.fillStyle = muted;
    for (let i = 0; i <= 5; i++) {
      const v = i / 5;
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(1), Y(v)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(v), Y(0)); ctx.lineTo(X(v), Y(1)); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(v.toFixed(1), pad.l - 8, Y(v));
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(v.toFixed(1), X(v), h - pad.b + 8);
    }

    // perfect diagonal
    ctx.strokeStyle = muted; ctx.setLineDash([5, 5]); ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // model curve (animated)
    const n = Math.floor(CAL.length * calProgress);
    ctx.strokeStyle = accent; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const [px, py] = CAL[i]; (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(px), Y(py)); }
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const [px, py] = CAL[i];
      ctx.fillStyle = css('--bg'); ctx.beginPath(); ctx.arc(X(px), Y(py), 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(X(px), Y(py), 3, 0, 7); ctx.fill();
    }

    // axis labels
    ctx.fillStyle = fg; ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText('PREDICTED PROBABILITY', pad.l + pw / 2, h - 2);
    ctx.save();
    ctx.translate(11, pad.t + ph / 2); ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'top'; ctx.fillText('ACTUAL WIN RATE', 0, 0);
    ctx.restore();
  }

  function animateCal() {
    if (calAnimating) return; calAnimating = true;
    const t0 = performance.now();
    (function step(now) {
      calProgress = Math.min(1, (now - t0) / 1400);
      drawCalibration();
      if (calProgress < 1) requestAnimationFrame(step);
    })(t0);
  }

  const calEl = document.getElementById('cal-canvas');
  if (calEl) window.onReveal(calEl, animateCal);

  // redraw on resize + theme/accent change
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawCalibration, 120); });
  new MutationObserver(() => requestAnimationFrame(drawCalibration))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
})();
