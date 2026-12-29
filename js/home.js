// The fixed scene behind the home page. Scrolling moves through a list of stops; between two
// stops the cells morph from one formation to the next and the camera flies between poses.
import { THREE, createField, createLabels, createStage } from './gl.js';
import { cityCells, cityX, cityZ, eloCells, honeycomb, pack, styleCells } from './shapes.js';
import { clamp, lerp, loadJSON, reducedMotion, smallScreen } from './support.js';

const COUNT = smallScreen ? 1920 : 3090;

// pos/look: camera pose on arrival. posEnd/lookEnd: pose when leaving, so it drifts while you read.
// shift: slides the picture to leave room for text (fraction of half the screen; + is right/up).
const POSES = {
  hero: { form: 0, wave: 1, dim: 1, fov: 42, fog: [16, 50],
    pos: [-3, 8.5, 21], look: [1, 1.6, -4], posEnd: [0, 11, 19], lookEnd: [0, 0, -4], shift: [0.12, -0.12] },
  about: { form: 0, wave: 0.7, dim: 0.5, fov: 42, fog: [16, 52],
    pos: [4, 16, 17], look: [0, 0, -3], posEnd: [8, 20, 12], lookEnd: [0, 0, -2], shift: [0, 0] },
  nba: { form: 1, wave: 0, dim: 1, fov: 34, fog: [38, 78],
    pos: [17, 15, 31], look: [0, 2.2, 0], posEnd: [27, 11, 20], lookEnd: [1, 2.4, 0], shift: [0.36, -0.02] },
  styles: { form: 2, wave: 0, dim: 1, fov: 34, fog: [26, 58],
    pos: [-15, 6, 27], look: [0, 0, 0], posEnd: [13, 9, 28], lookEnd: [0, 0, 0], shift: [-0.36, 0] },
  city: { form: 3, wave: 0, dim: 1, fov: 34, fog: [54, 96],
    pos: [3, 41, 38], look: [0, 0, 1], posEnd: [-9, 28, 40], lookEnd: [0, 0, 0.5], shift: [0.34, -0.03] },
  record: { form: 0, wave: 0.45, dim: 0.34, fov: 42, fog: [18, 56],
    pos: [0, 26, 9], look: [0, 0, 0], posEnd: [0, 22, 14], lookEnd: [0, 0, -2], shift: [0, 0] },
  contact: { form: 0, wave: 0.8, dim: 1, fov: 42, fog: [16, 48],
    pos: [-8, 9, 19], look: [2, 0.6, -4], posEnd: [-5, 7, 19], lookEnd: [2, 1, -4], shift: [0.1, -0.2] },
};
// Phones are narrow: stand further back and put the subject in the upper part of the screen.
const PHONE = {
  hero: { shift: [0.1, 0.42], pos: [4, 9, 19], posEnd: [4, 12, 18], look: [4, 1.6, -4], lookEnd: [3, 0, -4] }, contact: { shift: [0, -0.25] },
  nba: { fov: 48, pos: [20, 20, 42], posEnd: [27, 17, 38], shift: [0, 0.3], fog: [58, 100] },
  styles: { fov: 44, pos: [-13, 6, 33], posEnd: [8, 8, 34], shift: [0, 0.3], fog: [34, 66] },
  city: { fov: 48, pos: [1, 46, 38], posEnd: [-5, 40, 42], shift: [0, 0.3], fog: [70, 120] },
};

const vec = (a) => new THREE.Vector3(...a);
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export async function startHome({ canvas, labels, onLost }) {
  const [elo, styles, city] = await Promise.all(
    ['data/elo.json', 'data/styles.json', 'data/nyc-leads.json'].map(loadJSON));

  const cols = smallScreen ? 43 : 68;
  const forms = [
    honeycomb(COUNT, cols, Math.floor(COUNT / cols), 0.59),
    pack(eloCells(elo, smallScreen ? 2 : 1), COUNT),
    pack(styleCells(styles), COUNT),
    pack(cityCells(city), COUNT),
  ];

  const stops = [...document.querySelectorAll('[data-scene]')].map((el) => {
    const pose = { ...POSES[el.dataset.scene], ...(smallScreen ? PHONE[el.dataset.scene] : null) };
    for (const key of ['pos', 'look', 'posEnd', 'lookEnd']) pose[key] = vec(pose[key]);
    return { el, pose, name: el.dataset.scene, start: 0, end: 0 };
  });

  const field = createField(COUNT);
  const u = field.uniforms;
  let pins, pinsOn = false;

  /* Scroll position to stops. Measured on refresh only, never per frame. */
  let target = scrollY, current = scrollY;
  function measure() {
    const vh = innerHeight;
    for (const s of stops) {
      const box = s.el.getBoundingClientRect();
      s.start = box.top + scrollY - vh * 0.12;
      s.end = Math.max(s.start + 1, box.bottom + scrollY - vh * 0.95);
    }
    stops[0].start = 0;
  }

  /* Pointer */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: 0, seen: false };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1);
  const ground = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();

  function frame(dt, time) {
    current += (target - current) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5));
    let i = 0;
    while (i < stops.length - 1 && current >= stops[i + 1].start) i++;
    const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)];
    let t = a === b ? 0 : clamp((current - a.end) / Math.max(1, b.start - a.end));
    if (reducedMotion) t = t < 0.5 ? 0 : 1;
    const drift = reducedMotion ? 0 : smooth(clamp((current - a.start) / (a.end - a.start)));
    const e = smooth(t);
    const A = a.pose, B = b.pose;

    field.show(forms[A.form], forms[B.form]);
    u.uMix.value = t;
    u.uFlight.value = A.form === B.form ? 0 : 1;
    u.uColorMix.value = A.form === B.form ? 1 : 0;
    u.uWaveA.value = A.form === B.form ? lerp(A.wave, B.wave, e) : A.wave;
    u.uWaveB.value = A.form === B.form ? u.uWaveA.value : B.wave;
    u.uDim.value = lerp(A.dim, B.dim, e) * (1 - 0.5 * Math.sin(Math.PI * t) * u.uFlight.value);
    u.uFogNear.value = lerp(A.fog[0], B.fog[0], e);
    u.uFogFar.value = lerp(A.fog[1], B.fog[1], e);

    // Camera: drift within a stop, then an arc over to the next one, plus pointer parallax.
    const ease = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * ease;
    pointer.y += (pointer.ty - pointer.y) * ease;
    pointer.on += ((pointer.seen ? 1 : 0) - pointer.on) * ease;
    eye.copy(A.pos).lerp(A.posEnd, drift).lerp(B.pos, e);
    look.copy(A.look).lerp(A.lookEnd, drift).lerp(B.look, e);
    eye.y += Math.sin(Math.PI * e) * (A.form === B.form ? 1 : 5);
    eye.x += pointer.x * 1.6;
    eye.y += pointer.y * 0.9;
    stage.camera.position.copy(eye);
    stage.camera.lookAt(look);
    stage.camera.fov = lerp(A.fov, B.fov, e);
    stage.shiftX = lerp(A.shift[0], B.shift[0], e);
    stage.shiftY = lerp(A.shift[1], B.shift[1], e);
    stage.project();
    stage.camera.updateMatrixWorld();

    ndc.set(pointer.x, pointer.y);
    ray.setFromCamera(ndc, stage.camera);
    if (ray.ray.intersectPlane(floor, ground)) u.uPointer.value.copy(ground);
    u.uPointerNdc.value.copy(ndc);
    u.uPointerOn.value = reducedMotion ? 0 : pointer.on;
    u.uAspect.value = stage.camera.aspect;
    if (!reducedMotion) {
      u.uTime.value = time;
      u.uScan.value = ((time * 5) % 52) - 26;
      u.uScanOn.value = 0.8;
      if (u.uRipple.value.z >= 0) u.uRipple.value.z += dt;
    }

    const cityShown = (a.name === 'city' && t < 0.12) || (b.name === 'city' && t > 0.93);
    if (cityShown || pinsOn) {
      for (const p of pins.list) p.on = cityShown;
      pins.layer.update();
      pinsOn = cityShown;
    }
  }

  const stage = createStage(canvas, {
    continuous: !reducedMotion, frame, lost: onLost,
    resized: () => measure(),
  });
  stage.scene.add(field.mesh);

  const layer = createLabels(labels, stage);
  pins = { layer, list: [['Staten Island', -28, -23], ['Brooklyn', -1, -10], ['Manhattan', -4, 13], ['Queens', 19, 3], ['Bronx', 11, 29]]
    .map(([name, x, y]) => layer.add(name, cityX(x), 4.2, cityZ(y))) };
  pinsOn = true;

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (self) => { target = self.scroll(); stage.invalidate(); },
    onRefresh: (self) => { measure(); target = self.scroll(); stage.invalidate(); },
  });
  measure();
  target = current = scrollY;

  if (!reducedMotion) {
    addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = 1 - (e.clientY / innerHeight) * 2;
      pointer.seen = true;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { pointer.seen = false; });
    addEventListener('pointerdown', () => {
      u.uRipple.value.set(u.uPointer.value.x, u.uPointer.value.z, 0);
    }, { passive: true });
  }
  stage.invalidate();
}
