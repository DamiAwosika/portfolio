// The orbitable viewer used by the case studies: a field of cells, drag to rotate, buttons to
// rotate, zoom and reset, hover or tap to pick a cell. Draws only when something changes.
import { OrbitControls } from '../vendor/OrbitControls.js';
import { THREE, createField, createLabels, createStage } from './gl.js';
import { pack } from './shapes.js';
import { reducedMotion } from './support.js';

const TOOLS = {
  left: ['Rotate left', 'M9 5 4 9l5 4M4 9h9a6 6 0 0 1 0 12h-3'],
  right: ['Rotate right', 'm15 5 5 4-5 4M20 9h-9a6 6 0 0 0 0 12h3'],
  in: ['Zoom in', 'M12 5v14M5 12h14'],
  out: ['Zoom out', 'M5 12h14'],
  reset: ['Reset view', 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5'],
};

/**
 * `cells` come from shapes.js. `onPick(index | -1)` runs on hover and tap.
 * `reach` widens the hit area of each cell by a factor. `wide` is the width-to-height ratio at
 * which `pos` frames everything. `foot` is the height in pixels, at the bottom of the stage, to
 * keep clear for the hint and the buttons.
 */
export function createViewer(root, { cells, pos, look = [0, 0, 0], fov = 34, fog, reach = 1.15, wide = 1.45, foot = 0, onPick }) {
  const canvas = root.querySelector('canvas');
  // Shown first: a hidden canvas has no size.
  root.classList.add('live');
  const field = createField(cells.length);
  const u = field.uniforms;
  u.uFlight.value = 0;
  [u.uFogNear.value, u.uFogFar.value] = fog;

  // Narrow stages need more distance to fit the same width.
  // So do short ones that give up part of their height.
  const free = 1 - foot / canvas.clientHeight;
  const stand = Math.max(1, wide / (canvas.clientWidth / canvas.clientHeight), foot && 0.86 / free) ** 0.92;
  const home = new THREE.Vector3(...pos).multiplyScalar(stand);
  const centre = new THREE.Vector3(...look);
  let controls, labels;

  const stage = createStage(canvas, {
    fov,
    lost: () => root.classList.replace('live', 'lost'),
    frame: () => {
      const moving = controls.update();
      stage.camera.updateMatrixWorld();
      labels.update();
      return moving;
    },
  });
  stage.shiftY = 1 - free;
  stage.project();
  stage.scene.add(field.mesh);
  labels = createLabels(root.querySelector('.pins'), stage);

  controls = new OrbitControls(stage.camera, canvas);
  Object.assign(controls, {
    enableDamping: !reducedMotion, dampingFactor: 0.09, enableZoom: false, enablePan: false,
    minDistance: 9, maxDistance: 95, maxPolarAngle: Math.PI * 0.49, rotateSpeed: 0.7,
  });
  // Sideways drags rotate; vertical swipes still scroll the page.
  canvas.style.touchAction = 'pan-y';
  stage.camera.position.copy(home).add(centre);
  controls.target.copy(centre);
  controls.addEventListener('change', stage.invalidate);

  /** Move the camera; instant when motion is reduced. */
  function fly(position, target) {
    const end = () => { controls.update(); stage.invalidate(); };
    if (reducedMotion) {
      stage.camera.position.copy(position); controls.target.copy(target); end();
      return;
    }
    gsap.to(stage.camera.position, { ...xyz(position), duration: 1.1, ease: 'power3.inOut', overwrite: true });
    gsap.to(controls.target, { ...xyz(target), duration: 1.1, ease: 'power3.inOut', overwrite: true, onUpdate: end });
  }
  const xyz = ({ x, y, z }) => ({ x, y, z });

  const tools = document.createElement('div');
  tools.className = 'lab-tools needs-live';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Camera');
  const offset = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const act = {
    left: () => turn(-1), right: () => turn(1), in: () => zoom(0.78), out: () => zoom(1.28),
    reset: () => fly(home.clone().add(centre), centre),
  };
  function turn(way) {
    offset.copy(stage.camera.position).sub(controls.target).applyAxisAngle(up, way * 0.42);
    fly(offset.clone().add(controls.target), controls.target.clone());
  }
  function zoom(by) {
    offset.copy(stage.camera.position).sub(controls.target);
    offset.setLength(Math.min(95, Math.max(9, offset.length() * by)));
    fly(offset.clone().add(controls.target), controls.target.clone());
  }
  for (const [key, [name, path]] of Object.entries(TOOLS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = name;
    b.setAttribute('aria-label', name);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    b.addEventListener('click', act[key]);
    tools.append(b);
  }
  root.querySelector('.lab-stage').append(tools);

  /* ---------- Changing what is shown ---------- */
  // Two buffers, reused for every change: what is on screen now, and where it is going.
  const from = pack(cells), to = pack(cells);
  field.show(from, to);
  const mix = { t: 1 };
  const draw = () => { u.uMix.value = u.uColorMix.value = mix.t; stage.invalidate(); };
  /** Morph to a new set of heights and colors, one entry per existing cell. */
  function update(next) {
    gsap.killTweensOf(mix);
    const target = pack(next);
    for (const key of ['pos', 'col']) {
      const a = from[key], b = to[key];
      for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * mix.t;
      b.set(target[key]);
    }
    field.touch(from);
    field.touch(to);
    cells = next;
    mix.t = reducedMotion ? 1 : 0;
    draw();
    if (!reducedMotion) gsap.to(mix, { t: 1, duration: 0.8, ease: 'power2.out', onUpdate: draw });
  }

  /* ---------- Picking ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // Each cell is tested as an upright box: cheap, exact enough, and allocation-free.
  function pickAt(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    ndc.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    ray.setFromCamera(ndc, stage.camera);
    const { origin: o, direction: d } = ray.ray;
    let best = Infinity, found = -1;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.off) continue;
      const r = c.r * reach, pad = r - c.r;
      let near = 0, far = best;
      let a = (c.x - r - o.x) / d.x, b = (c.x + r - o.x) / d.x;
      near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
      a = (c.y - pad - o.y) / d.y; b = (c.y + c.h + pad - o.y) / d.y;
      near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
      a = (c.z - r - o.z) / d.z; b = (c.z + r - o.z) / d.z;
      near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
      if (near < far) { best = near; found = i; }
    }
    return found;
  }

  const marker = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateY(Math.PI / 6),
    new THREE.MeshBasicMaterial({ color: u.uGold.value.clone().lerp(new THREE.Color(1, 1, 1), 0.7), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  marker.visible = false;
  stage.scene.add(marker);
  let last = -1;
  /** Outline one cell. */
  function mark(i) {
    last = i;
    marker.visible = i >= 0;
    if (i >= 0) {
      const c = cells[i];
      marker.position.set(c.x, c.y + c.h / 2, c.z);
      marker.scale.set(c.r * 1.35, c.h + c.r * 0.8, c.r * 1.35);
    }
    stage.invalidate();
  }

  let queued = null, down = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    if (!queued) requestAnimationFrame(() => {
      const i = pickAt(queued.clientX, queued.clientY);
      queued = null;
      if (i !== last) { mark(i); onPick(i); }
    });
    queued = e;
  });
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
    const i = pickAt(e.clientX, e.clientY);
    mark(i);
    onPick(i, true);
  });

  draw();
  controls.update();
  return { stage, labels, controls, centre, home, update, mark, fly, cells: () => cells };
}

/** Make a set of buttons behave as one choice. Returns a function that selects by value. */
export function choice(buttons, onChange) {
  const set = (value, quiet) => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.value === value));
    if (!quiet) onChange(value);
  };
  for (const b of buttons) b.addEventListener('click', () => set(b.value));
  return set;
}
