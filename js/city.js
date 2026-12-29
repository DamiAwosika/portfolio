// Lead generator case study: New York City in 600 m squares.
import { loadJSON } from './support.js';

export async function start(root, { webgl }) {
  if (!webgl) return;
  const [data, { createViewer, choice }, { cityCells, cityX, cityZ }, { THREE }] =
    await Promise.all([loadJSON('data/nyc-leads.json'), import('./viewer.js'), import('./shapes.js'), import('./gl.js')]);
  const readout = document.getElementById('city-readout');
  const layers = { leads: cityCells(data, 'leads'), properties: cityCells(data, 'properties') };
  let measure = 'leads', borough = -1;

  function readSquare(c) {
    readout.innerHTML = '<b></b><span></span><br><span></span>';
    readout.children[0].textContent = `One square in ${data.boroughs[c.borough].name}`;
    readout.children[1].textContent = `Lead density ${c.leads} of 10`;
    readout.children[3].textContent = `Property density ${c.properties} of 10`;
  }
  const overview = readout.innerHTML;
  function readBorough() {
    if (borough < 0) { readout.innerHTML = overview; return; }
    readout.innerHTML = '<b></b><span></span>';
    readout.children[0].textContent = data.boroughs[borough].name;
    readout.children[1].textContent = `${data.boroughs[borough].share_of_leads_pct}% of qualified leads`;
  }

  const viewer = createViewer(root, {
    cells: layers.leads, pos: [2, 35, 38], look: [-0.8, 0, 0.8], fog: [62, 130], reach: 1,
    onPick: (i, clicked) => {
      if (i < 0) { if (borough < 0) readBorough(); return; }
      const c = viewer.cells()[i];
      if (clicked && c.borough !== borough) setBorough(String(c.borough));
      readSquare(c);
      if (clicked) viewer.mark(i);
    },
  });

  function draw() {
    viewer.update(layers[measure].map((c) =>
      (borough < 0 || c.borough === borough ? c : { ...c, c: c.c.clone().multiplyScalar(0.22) })));
    viewer.mark(-1);
  }
  // Where each borough's name sits, and what the camera looks at when it is in focus.
  const middle = data.boroughs.map((_, b) => {
    const own = layers.leads.filter((c) => c.borough === b);
    const mean = (key) => own.reduce((s, c) => s + c[key], 0) / own.length;
    return new THREE.Vector3(mean('x'), 0, mean('z'));
  });
  [[11, 28], [-1, -10], [-5, 12], [19, 3], [-28, -23]].forEach(([x, y], b) =>
    viewer.labels.add(data.boroughs[b].name, cityX(x), 4.4, cityZ(y)));

  const setBorough = choice(root.querySelectorAll('[data-borough]'), (value) => {
    borough = Number(value);
    draw();
    readBorough();
    const target = borough < 0 ? viewer.centre : middle[borough];
    viewer.fly(viewer.home.clone().multiplyScalar(borough < 0 ? 1 : 0.62).add(target), target);
  });
  choice(root.querySelectorAll('[data-measure]'), (value) => { measure = value; draw(); });
}
