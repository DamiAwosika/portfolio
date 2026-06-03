/* predictor.js — interactive matchup win-probability demo
   Representative team ratings; logistic model mirrors the platform's approach. */
(function () {
  'use strict';
  const mount = document.getElementById('predictor');
  if (!mount) return;

  // Representative net ratings + an Elo-style strength (illustrative, not live).
  const TEAMS = [
    { ab: 'BOS', name: 'Boston Celtics',        net:  9.2, elo: 1655 },
    { ab: 'OKC', name: 'Oklahoma City Thunder', net:  8.4, elo: 1640 },
    { ab: 'DEN', name: 'Denver Nuggets',        net:  6.1, elo: 1612 },
    { ab: 'CLE', name: 'Cleveland Cavaliers',   net:  5.6, elo: 1601 },
    { ab: 'NYK', name: 'New York Knicks',       net:  4.3, elo: 1585 },
    { ab: 'MIN', name: 'Minnesota Timberwolves',net:  4.0, elo: 1580 },
    { ab: 'DAL', name: 'Dallas Mavericks',      net:  3.2, elo: 1568 },
    { ab: 'MIL', name: 'Milwaukee Bucks',       net:  3.0, elo: 1564 },
    { ab: 'IND', name: 'Indiana Pacers',        net:  2.4, elo: 1552 },
    { ab: 'HOU', name: 'Houston Rockets',       net:  2.2, elo: 1549 },
    { ab: 'PHX', name: 'Phoenix Suns',          net:  1.8, elo: 1542 },
    { ab: 'LAL', name: 'Los Angeles Lakers',    net:  1.5, elo: 1538 },
    { ab: 'ORL', name: 'Orlando Magic',         net:  1.2, elo: 1531 },
    { ab: 'LAC', name: 'LA Clippers',           net:  1.0, elo: 1528 },
    { ab: 'GSW', name: 'Golden State Warriors', net:  0.8, elo: 1524 },
    { ab: 'MIA', name: 'Miami Heat',            net: -0.4, elo: 1502 },
  ];
  const OVERRIDE = { GSW: 'gs', NOP: 'no', NYK: 'ny', SAS: 'sa', UTA: 'utah', WAS: 'wsh' };
  const logo = (ab) => `https://a.espncdn.com/i/teamlogos/nba/500/${(OVERRIDE[ab] || ab.toLowerCase())}.png`;

  let home = 'BOS', away = 'NYK', site = 'home'; // site: home | neutral

  mount.innerHTML = `
    <div class="pred-head">
      <span class="pred-tag">// interactive demo · representative ratings</span>
      <div class="pred-site" role="tablist">
        <button data-site="home" class="active">Home court</button>
        <button data-site="neutral">Neutral (Finals)</button>
      </div>
    </div>
    <div class="pred-board">
      <div class="pred-team" data-side="home">
        <img class="pred-logo" alt="" />
        <select class="pred-select" data-role="home"></select>
        <div class="pred-side-label">HOME</div>
      </div>
      <div class="pred-vs">
        <div class="pred-prob"><span data-prob-home>50</span><small>%</small></div>
        <div class="pred-bar"><span class="pred-fill"></span></div>
        <div class="pred-prob alt"><span data-prob-away>50</span><small>%</small></div>
        <div class="pred-verdict" data-verdict>Even matchup</div>
      </div>
      <div class="pred-team" data-side="away">
        <img class="pred-logo" alt="" />
        <select class="pred-select" data-role="away"></select>
        <div class="pred-side-label">AWAY</div>
      </div>
    </div>
    <div class="pred-break">
      <div class="pb"><span>Net-rating edge</span><b data-b="net">—</b></div>
      <div class="pb"><span>Elo differential</span><b data-b="elo">—</b></div>
      <div class="pb"><span>Home-court boost</span><b data-b="hca">—</b></div>
      <div class="pb"><span>Model win prob</span><b data-b="prob">—</b></div>
    </div>`;

  const selHome = mount.querySelector('[data-role="home"]');
  const selAway = mount.querySelector('[data-role="away"]');
  TEAMS.forEach((t) => {
    selHome.add(new Option(`${t.ab} · ${t.name}`, t.ab));
    selAway.add(new Option(`${t.ab} · ${t.name}`, t.ab));
  });
  selHome.value = home; selAway.value = away;

  const get = (ab) => TEAMS.find((t) => t.ab === ab);

  function compute() {
    const H = get(home), A = get(away);
    const hca = site === 'home' ? 2.6 : 0;
    const margin = (H.net - A.net) + hca;            // point spread proxy
    const eloDiff = (H.elo - A.elo) + (site === 'home' ? 100 : 0);
    const p = 1 / (1 + Math.exp(-0.158 * margin));   // logistic, NBA-scaled
    return { p, margin, hca, eloDiff, H, A };
  }

  let raf;
  function render(animate = true) {
    const { p, hca, eloDiff, H, A } = compute();
    const ph = Math.round(p * 100), pa = 100 - ph;
    mount.querySelector('[data-side="home"] .pred-logo').src = logo(home);
    mount.querySelector('[data-side="away"] .pred-logo').src = logo(away);
    const fill = mount.querySelector('.pred-fill');
    fill.style.width = ph + '%';

    const vH = mount.querySelector('[data-prob-home]');
    const vA = mount.querySelector('[data-prob-away]');
    const verdict = mount.querySelector('[data-verdict]');
    const winner = ph >= pa ? H : A;
    const conf = Math.max(ph, pa);
    const label = conf >= 70 ? 'Strong edge' : conf >= 58 ? 'Lean' : 'Toss-up';
    verdict.textContent = `${winner.ab} ${label} · ${conf}%`;
    verdict.style.color = conf >= 58 ? 'var(--accent)' : 'var(--muted)';

    mount.querySelector('[data-b="net"]').textContent = (H.net - A.net >= 0 ? '+' : '') + (H.net - A.net).toFixed(1);
    mount.querySelector('[data-b="elo"]').textContent = (eloDiff >= 0 ? '+' : '') + Math.round(eloDiff);
    mount.querySelector('[data-b="hca"]').textContent = hca ? `+${hca.toFixed(1)} pts` : 'neutral';
    mount.querySelector('[data-b="prob"]').textContent = `${ph}% / ${pa}%`;

    cancelAnimationFrame(raf);
    if (!animate) { vH.textContent = ph; vA.textContent = pa; return; }
    const sH = +vH.textContent || 50, sA = +vA.textContent || 50;
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / 450);
      const e = 1 - Math.pow(1 - k, 3);
      vH.textContent = Math.round(sH + (ph - sH) * e);
      vA.textContent = Math.round(sA + (pa - sA) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    })(t0);
  }

  selHome.addEventListener('change', () => {
    home = selHome.value;
    if (home === away) { // avoid same team
      const alt = TEAMS.find((t) => t.ab !== home);
      away = alt.ab; selAway.value = away;
    }
    render();
  });
  selAway.addEventListener('change', () => {
    away = selAway.value;
    if (home === away) { const alt = TEAMS.find((t) => t.ab !== away); home = alt.ab; selHome.value = home; }
    render();
  });
  mount.querySelectorAll('.pred-site button').forEach((b) => {
    b.addEventListener('click', () => {
      mount.querySelectorAll('.pred-site button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      site = b.dataset.site;
      render();
    });
  });

  render(false);
})();
