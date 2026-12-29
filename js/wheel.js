// The rock-paper-scissors wheel. Reads its numbers from the matrix table on the page.

const POINTS = [0, 1, 2, 3, 4].map((i) => {
  const a = ((i * 72 - 90) * Math.PI) / 180;
  return [50 + Math.cos(a) * 37, 50 + Math.sin(a) * 39];
});

export function start(root) {
  const rows = [...document.querySelectorAll('#matrix tbody tr')];
  const names = rows.map((r) => r.querySelector('th').textContent.trim());
  const edge = rows.map((r) => [...r.querySelectorAll('td')].map((td) => Number(td.dataset.v)));
  const svg = root.querySelector('svg');
  const readout = document.getElementById('wheel-readout');
  const make = (tag, attributes) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    svg.append(el);
    return el;
  };

  const box = { w: 620, h: 583 };
  const paths = [];
  // Half the size of a node box in drawing units, plus a little air.
  const buttons = [...root.querySelectorAll('.wheel-node')];
  const unit = box.w / root.querySelector('.wheel').clientWidth;
  const node = { w: (buttons[0].offsetWidth / 2) * unit + 7, h: (buttons[0].offsetHeight / 2) * unit + 7 };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    if (edge[i][j] <= 0) continue; // drawn once, from the winner to the loser
    const [ax, ay] = [POINTS[i][0] / 100 * box.w, POINTS[i][1] / 100 * box.h];
    const [bx, by] = [POINTS[j][0] / 100 * box.w, POINTS[j][1] / 100 * box.h];
    const length = Math.hypot(bx - ax, by - ay), nx = (bx - ax) / length, ny = (by - ay) / length;
    // Trim both ends to the node boxes and bow the line away from the centre.
    const trim = Math.min(node.w / Math.abs(nx), node.h / Math.abs(ny));
    const bend = 16;
    const p0 = [ax + nx * trim, ay + ny * trim], p1 = [bx - nx * trim, by - ny * trim];
    const mx = (ax + bx) / 2 - ny * bend, my = (ay + by) / 2 + nx * bend;
    const path = make('path', { d: `M${p0} Q${mx} ${my} ${p1}`, 'stroke-width': 1.5 + edge[i][j] * 1.6, 'marker-end': 'url(#arrow)' });
    // Off-centre, so labels on crossing lines don't collide.
    const at = 0.36;
    const q = (a, c, b) => (1 - at) ** 2 * a + 2 * at * (1 - at) * c + at ** 2 * b;
    const label = make('g', { transform: `translate(${q(p0[0], mx, p1[0])} ${q(p0[1], my, p1[1])})` });
    label.append(make('rect', { x: -23, y: -12, width: 46, height: 24 }), make('text', { y: 1 }));
    label.lastChild.textContent = edge[i][j].toFixed(2);
    label.style.display = 'none';
    paths.push({ path, label, i, j });
  }

  for (const { label } of paths) svg.append(label); // above every line
  buttons.forEach((b, i) => {
    b.style.left = `${POINTS[i][0]}%`;
    b.style.top = `${POINTS[i][1]}%`;
    b.addEventListener('click', () => select(i));
  });

  function select(k) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
    for (const { path, label, i, j } of paths) {
      path.setAttribute('class', i === k ? 'beats' : j === k ? 'loses' : 'off');
      label.style.display = i === k || j === k ? '' : 'none';
      if ((i === k || j === k) && window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const n = path.getTotalLength();
        gsap.fromTo(path, { strokeDasharray: n, strokeDashoffset: n }, {
          strokeDashoffset: 0, duration: 0.7, ease: 'power2.out', overwrite: true,
          onComplete: () => gsap.set(path, { clearProps: 'strokeDasharray,strokeDashoffset' }),
        });
      }
    }
    const others = names.map((name, j) => ({ name, v: edge[k][j] })).filter((_, j) => j !== k);
    const list = (items, kind, sign) => items.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      .map(({ name, v }) => `<li class="${kind}"><span>${name}</span><b>${sign}${Math.abs(v).toFixed(2)} pts</b></li>`).join('');
    readout.innerHTML = `<h3>${names[k]}</h3>
      <p class="group-label">Has the edge over</p><ul class="edge-list">${list(others.filter((o) => o.v > 0), 'win', '+')}</ul>
      <p class="group-label">Gives up an edge to</p><ul class="edge-list">${list(others.filter((o) => o.v < 0), 'lose', '−')}</ul>`;
  }
  select(2);
}
