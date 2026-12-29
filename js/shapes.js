// Turn the JSON files in data/ into formations. The home scene and the case-study viewers
// share these, so a point sits in the same place in both.
import { color, formation, THREE } from './gl.js';
import { clamp } from './support.js';

const ROOT3 = Math.sqrt(3);
const mixed = new THREE.Color();

/** Color ramp from cool steel through old gold to bright gold. */
let stops;
export function heat(t) {
  stops ??= ['steel', 'steel-2', 'metal', 'gold', 'pale'].map(color);
  const s = clamp(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  return mixed.copy(stops[i]).lerp(stops[i + 1], s - i);
}

export const archetypeColors = () => [0, 1, 2, 3, 4].map((i) => color(`arch-${i}`));

/** Blue below zero, gold above, for net rating. */
export function diverge(v, limit = 10) {
  const t = clamp(v / limit, -1, 1);
  return mixed.copy(color('neutral')).lerp(color(t < 0 ? 'cold' : 'gold'), Math.abs(t) ** 0.7);
}

/** Honeycomb floor: decorative, not data. */
export function honeycomb(n, cols, rows, radius) {
  const f = formation(n);
  const steel = color('steel'), deep = color('navy');
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const x = (c - cols / 2 + (r % 2) / 2) * ROOT3 * radius;
    const z = (r - rows / 2) * 1.5 * radius;
    mixed.copy(deep).lerp(steel, (Math.sin(i * 91.7) + 1) / 2).multiplyScalar(0.8);
    f.pos.set([x, 0, z, 0.35], i * 4);
    f.col.set([mixed.r, mixed.g, mixed.b, r < rows ? radius * 0.955 : 0], i * 4);
  }
  return f;
}

/* ---------- Elo landscape: time (x) by team (z) by rating (height) ---------- */

export const ELO_FLOOR = 1200;
const eloHeight = (elo) => 0.25 + ((elo - ELO_FLOOR) / 600) * 7.5;

/** x of each week, with a gap where the offseason was. */
function weekPositions(weeks) {
  const x = [0];
  for (let i = 1; i < weeks.length; i++) {
    const days = (Date.parse(weeks[i]) - Date.parse(weeks[i - 1])) / 864e5;
    x.push(x[i - 1] + (days > 30 ? 3 : 1));
  }
  const step = 30 / x[x.length - 1];
  return x.map((v) => v * step - 15);
}

export function eloCells({ weeks, teams }, every = 1) {
  const xs = weekPositions(weeks);
  const cells = [];
  teams.forEach((team, k) => {
    // Strongest team at the back, so it never hides the others.
    const z = (k - teams.length / 2 + 0.5) * 0.62;
    for (let w = (weeks.length - 1) % every; w < weeks.length; w += every) {
      const elo = team.elo[w];
      cells.push({
        x: xs[w], y: 0, z, h: eloHeight(elo), r: 0.165 * (every > 1 ? 1.7 : 1),
        c: heat((elo - 1280) / 480).clone(), team: k, week: w, elo,
      });
    }
  });
  return cells;
}

/* ---------- Style map: the first three principal components ---------- */

export const STYLE_SCALE = 1.75;
export function styleCells({ rows }) {
  const colors = archetypeColors();
  return rows.map(([team, season, pc1, pc2, pc3, archetype, net]) => ({
    x: pc1 * STYLE_SCALE, y: pc2 * STYLE_SCALE, z: pc3 * STYLE_SCALE, h: 0.2, r: 0.19,
    c: colors[archetype], team, season, archetype, net,
  }));
}

/* ---------- New York: 600 m squares, north away from the viewer ---------- */

export const CITY_SCALE = 0.42;
export const cityX = (x) => (x + 4) * CITY_SCALE;
export const cityZ = (y) => -(y - 0.5) * CITY_SCALE;

// Levels run 0-10 on a square-root scale, so squaring them makes height follow density.
export function cityCells({ cells }, measure = 'leads') {
  return cells.map(([x, y, properties, leads, borough]) => {
    const level = measure === 'leads' ? leads : properties;
    const share = level / 10;
    return {
      x: cityX(x), y: 0, z: cityZ(y), h: 0.16 + share ** 2 * 6.8, r: CITY_SCALE * 0.56,
      c: heat(level < 3 ? level * 0.08 : 0.2 + share * 0.8).clone(), properties, leads, borough,
    };
  });
}

/* ---------- Packing ---------- */

/** Write cells into a formation of `n`. Spare instances wait, invisible, inside real cells. */
export function pack(cells, n = cells.length) {
  const f = formation(n);
  const order = n === cells.length ? cells : [...cells].sort((a, b) => a.z - b.z || a.x - b.x);
  let previous = -1;
  for (let i = 0; i < n; i++) {
    const k = Math.floor((i * order.length) / n);
    const { x, y, z, h, r, c } = order[k];
    f.pos.set([x, y, z, h], i * 4);
    f.col.set([c.r, c.g, c.b, k === previous ? 0 : r], i * 4);
    previous = k;
  }
  return f;
}
