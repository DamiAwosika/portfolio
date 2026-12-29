// NBA case study: the Elo landscape and the matchup predictor that shares its data.
import { formatDate, loadJSON } from './support.js';

const HOME_COURT = 100; // Elo points, the same constant the platform uses

/** The platform's Elo feature: probability that the home team wins. */
export const winProbability = (home, away, homeCourt) =>
  1 / (1 + 10 ** ((away - home - homeCourt) / 400));

export async function start(root, { webgl }) {
  const data = await loadJSON('data/elo.json');
  const { weeks, teams } = data;
  const byCode = new Map(teams.map((t, i) => [t.ab, i]));
  const latest = weeks.length - 1;
  const $ = (id) => document.getElementById(id);
  const teamSelect = $('elo-team'), weekRange = $('elo-week'), readout = $('elo-readout');
  const home = $('pred-home'), away = $('pred-away');
  const rating = (n) => n.toLocaleString('en-US');

  for (const select of [teamSelect, home, away]) {
    const keep = select.value;
    if (select !== teamSelect) select.replaceChildren();
    for (const t of [...teams].sort((a, b) => a.name.localeCompare(b.name))) select.add(new Option(t.name, t.ab));
    select.value = keep;
  }
  weekRange.max = weekRange.value = latest;

  let view = null; // the 3D side; the predictor works without it

  /* ---------- Predictor ---------- */
  const sites = document.querySelectorAll('[name="pred-site"]');
  function predict() {
    const h = teams[byCode.get(home.value)], a = teams[byCode.get(away.value)];
    const neutral = document.querySelector('[name="pred-site"]:checked').value === 'neutral';
    const court = neutral ? 0 : HOME_COURT;
    const p = winProbability(h.elo[latest], a.elo[latest], court);
    const shown = Math.round(p * 100);
    $('odds-home').textContent = `${shown}%`;
    $('odds-away').textContent = `${100 - shown}%`;
    $('odds-home-name').textContent = `${h.name}, ${rating(h.elo[latest])}`;
    $('odds-away-name').textContent = `${a.name}, ${rating(a.elo[latest])}`;
    $('odds-bar').style.setProperty('--p', p * 100);
    const gap = h.elo[latest] - a.elo[latest];
    $('odds-why').textContent =
      `${h.name} ${shown}%, ${a.name} ${100 - shown}%. Rating gap ${gap < 0 ? '−' : '+'}${Math.abs(gap)}, ` +
      (neutral ? 'no home court.' : `home court +${HOME_COURT}.`);
  }
  function matchup(changed) {
    // A team can't play itself: the other side moves to the strongest team left.
    if (home.value === away.value) {
      const other = changed === home ? away : home;
      other.value = teams.find((t) => t.ab !== changed.value).ab;
    }
    predict();
    teamSelect.value = '';
    view?.highlight([[byCode.get(home.value), 'gold'], [byCode.get(away.value), 'cold']]);
  }
  home.addEventListener('change', () => matchup(home));
  away.addEventListener('change', () => matchup(away));
  for (const s of sites) s.addEventListener('change', predict);
  predict();

  /* ---------- Reading the landscape ---------- */
  function read(k, w) {
    readout.innerHTML = '<b></b><span></span><span class="big"></span>';
    const [name, when, value] = readout.children;
    if (k >= 0) {
      name.textContent = teams[k].name;
      when.textContent = `Week ending ${formatDate(weeks[w])}`;
      value.textContent = `Elo ${rating(teams[k].elo[w])}`;
      value.style.display = 'block';
    } else {
      const top = [...teams].sort((a, b) => b.elo[w] - a.elo[w]).slice(0, 3);
      name.textContent = `Strongest, week ending ${formatDate(weeks[w])}`;
      when.textContent = top.map((t) => `${t.name} ${rating(t.elo[w])}`).join(', ');
    }
  }
  const explored = () => (teamSelect.value ? byCode.get(teamSelect.value) : -1);
  teamSelect.addEventListener('change', () => {
    const k = explored();
    view?.highlight(k >= 0 ? [[k, 'gold']] : []);
    view?.point(k, +weekRange.value);
    read(k, +weekRange.value);
  });
  weekRange.addEventListener('input', () => {
    const k = explored(), w = +weekRange.value;
    weekRange.setAttribute('aria-valuetext', formatDate(weeks[w]));
    view?.point(k, w);
    read(k, w);
  });
  weekRange.setAttribute('aria-valuetext', formatDate(weeks[latest]));

  if (!webgl) return;
  const [{ createViewer }, { eloCells }, { color }] =
    await Promise.all([import('./viewer.js'), import('./shapes.js'), import('./gl.js')]);
  const base = eloCells(data);
  const viewer = createViewer(root, {
    cells: base, pos: [19, 18, 35], look: [0.4, 0.8, 0.5], fog: [56, 110], reach: 1.02,
    onPick: (i) => {
      if (i < 0) return;
      const { team, week } = viewer.cells()[i];
      read(team, week);
    },
  });
  const { labels } = viewer;
  const front = Math.max(...base.map((c) => c.z)) + 0.9;
  const seasonStarts = weeks.map((_, i) => i).filter((i) => i === 0 || Date.parse(weeks[i]) - Date.parse(weeks[i - 1]) > 30 * 864e5);
  for (const w of [...seasonStarts, latest]) {
    const label = new Date(weeks[w]).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    labels.add(label, base[w].x, -0.9, front, 'pin-axis');
  }
  const names = { gold: labels.add('', 0, 0, 0, 'pin-gold'), cold: labels.add('', 0, 0, 0, 'pin-cold') };
  names.gold.on = names.cold.on = false;

  view = {
    /** Color the chosen teams and thin the rest so they can be seen through. */
    highlight(picks) {
      const chosen = new Map(picks.map(([k, tone]) => [k, color(tone)]));
      viewer.update(base.map((c) => {
        const tone = chosen.get(c.team);
        if (tone) return { ...c, c: tone, r: c.r * 1.12 };
        return picks.length ? { ...c, c: c.c.clone().multiplyScalar(0.3), r: c.r * 0.5 } : c;
      }));
      names.gold.on = names.cold.on = false;
      for (const [k, tone] of picks) {
        const c = base[k * weeks.length + latest];
        Object.assign(names[tone], { x: c.x + 0.6, y: c.h + 0.5, z: c.z, on: true });
        names[tone].el.textContent = teams[k].name;
      }
      viewer.stage.invalidate();
    },
    point: (k, w) => viewer.mark(k < 0 ? -1 : k * weeks.length + w),
  };
  $('elo-all').addEventListener('click', () => { teamSelect.value = ''; view.highlight([]); viewer.mark(-1); read(-1, +weekRange.value); });
}
