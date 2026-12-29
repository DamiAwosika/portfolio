// Style matchups case study: 776 team-seasons in the space of their first three components.
import { loadJSON, smallScreen } from './support.js';

const NEUTRAL_LIMIT = 10; // net rating at which the color ramp is full

export async function start(root, { webgl }) {
  if (!webgl) return;
  const [data, { createViewer, choice }, { styleCells, diverge, archetypeColors, STYLE_SCALE }, { THREE, color }] =
    await Promise.all([loadJSON('data/styles.json'), import('./viewer.js'), import('./shapes.js'), import('./gl.js')]);
  const $ = (id) => document.getElementById(id);
  const base = styleCells(data);
  const colors = archetypeColors();
  const readout = $('style-readout'), team = $('style-team'), season = $('style-season');
  const signed = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}`;

  let filter = 'all', tint = 'archetype', picked = -1;

  function read(i) {
    picked = i;
    if (i < 0) return;
    const c = base[i];
    readout.innerHTML = '<b></b><span></span><br><span></span>';
    const [name, , ] = readout.children;
    name.textContent = `${c.team}, ${c.season}`;
    readout.children[1].textContent = data.archetypes[c.archetype];
    readout.children[3].textContent = `Net rating ${signed(c.net)}`;
  }

  const viewer = createViewer(root, {
    cells: base, pos: [-18.2, 11.2, 37.8], fog: [56, 104], reach: smallScreen ? 2 : 1.5, wide: 0.9,
    foot: smallScreen ? 92 : 44, onPick: read,
  });
  const { stage, labels } = viewer;
  viewer.controls.maxPolarAngle = Math.PI * 0.86;

  // Axes, labeled at both ends.
  const L = 5.7 * STYLE_SCALE, D = 4.2 * STYLE_SCALE;
  const line = (points, tone, opacity) => {
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p))),
      new THREE.LineBasicMaterial({ color: color(tone), transparent: true, opacity }));
    stage.scene.add(l);
    return l;
  };
  line([[-L, 0, 0], [L, 0, 0], [0, -L, 0], [0, L, 0], [0, 0, -D], [0, 0, D]], 'metal', 0.6);
  labels.add('Mid-range', -L, 0.2, 0, 'pin-axis');
  labels.add('Rim and threes', L, 0.2, 0, 'pin-axis');
  labels.add('Inside, physical', 0, L, 0, 'pin-axis');
  labels.add('Perimeter', 0, -L - 0.9, 0, 'pin-axis');
  labels.add('Third component', 0, 0.2, D, 'pin-axis');
  let path = null;

  function draw() {
    const seasons = base.filter((c) => c.team === team.value);
    viewer.update(base.map((c) => {
      const on = team.value ? c.team === team.value : filter === 'all' || c.archetype === +filter;
      const tone = (tint === 'net' ? diverge(c.net, NEUTRAL_LIMIT) : colors[c.archetype]).clone();
      if (!on) return { ...c, c: tone.multiplyScalar(0.2), r: c.r * 0.5, off: true };
      return { ...c, c: tone, r: team.value ? c.r * 1.7 : c.r, h: team.value ? c.h * 1.7 : c.h, off: false };
    }));
    // A team's path from season to season.
    if (path) { stage.scene.remove(path); path.geometry.dispose(); path.material.dispose(); path = null; }
    if (seasons.length > 1) {
      const points = [];
      for (let i = 1; i < seasons.length; i++)
        for (const s of [seasons[i - 1], seasons[i]]) points.push([s.x, s.y + 0.15, s.z]);
      path = line(points, 'pale', 0.45);
    }
    viewer.mark(picked);
  }

  const setFilter = choice(root.querySelectorAll('[data-filter]'), (value) => {
    filter = value;
    team.value = '';
    fillSeasons();
    picked = -1;
    draw();
    const n = base.filter((c) => value === 'all' || c.archetype === +value).length;
    readout.innerHTML = '<b></b><span></span>';
    readout.children[0].textContent = value === 'all' ? 'All archetypes' : data.archetypes[+value];
    readout.children[1].textContent = `${n} team-seasons`;
  });
  choice(root.querySelectorAll('[data-tint]'), (value) => {
    tint = value;
    $('net-legend').hidden = value !== 'net';
    draw();
  });

  for (const name of [...new Set(base.map((c) => c.team))].sort()) team.add(new Option(name, name));
  function fillSeasons() {
    season.replaceChildren();
    const list = base.map((c, i) => [c, i]).filter(([c]) => c.team === team.value);
    season.disabled = !list.length;
    if (!list.length) season.add(new Option('Choose a team first', ''));
    for (const [c, i] of list.reverse()) season.add(new Option(c.season, i));
  }
  team.addEventListener('change', () => {
    if (!team.value) { setFilter('all'); return; }
    setFilter('all', true);
    filter = 'all';
    fillSeasons();
    read(+season.value);
    draw();
  });
  season.addEventListener('change', () => { read(+season.value); viewer.mark(picked); });
  fillSeasons();
}
