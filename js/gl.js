// The shared WebGL layer: a stage (renderer, sizing, render loop, bloom) and the field,
// a set of instanced hexagonal cells that every 3D view on the site is made of.
import * as THREE from 'three';
import { token, smallScreen, clamp } from './support.js';

// Colors go from CSS tokens to the screen unchanged.
THREE.ColorManagement.enabled = false;
export { THREE };
export const color = (name) => new THREE.Color(token(name));

/* ---------- Cell geometry ---------- */

// A unit hexagonal prism with a chamfered top. `aCap` pulls vertices down from the top by a
// distance tied to the radius, so the chamfer keeps its shape however tall the cell is.
function cellGeometry() {
  const position = [], normal = [], cap = [], rim = [];
  const corner = (k, r) => {
    const a = ((k * 60 + 30) * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const vertex = (x, y, z, n, c, e) => {
    position.push(x, y, z); normal.push(...n); cap.push(c); rim.push(e);
  };
  const INNER = 0.84;
  for (let k = 0; k < 6; k++) {
    const [ix, iz] = corner(k, INNER), [jx, jz] = corner(k + 1, INNER);
    const [ox, oz] = corner(k, 1), [px, pz] = corner(k + 1, 1);
    const mid = ((k * 60 + 60) * Math.PI) / 180;
    const side = [Math.cos(mid), 0, Math.sin(mid)];
    const slope = [side[0] * 0.7, 0.714, side[2] * 0.7];
    const up = [0, 1, 0];
    vertex(0, 1, 0, up, 0, 0); vertex(jx, 1, jz, up, 0, 1); vertex(ix, 1, iz, up, 0, 1);
    vertex(ix, 1, iz, slope, 0, 1); vertex(jx, 1, jz, slope, 0, 1); vertex(px, 1, pz, slope, 1, 1);
    vertex(ix, 1, iz, slope, 0, 1); vertex(px, 1, pz, slope, 1, 1); vertex(ox, 1, oz, slope, 1, 1);
    vertex(ox, 1, oz, side, 1, 0); vertex(px, 1, pz, side, 1, 0); vertex(px, 0, pz, side, 0, 0);
    vertex(ox, 1, oz, side, 1, 0); vertex(px, 0, pz, side, 0, 0); vertex(ox, 0, oz, side, 0, 0);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 1));
  g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1));
  return g;
}

// Compress highlights by brightness, not per channel, so bright gold stays gold instead of
// clipping to lemon yellow.
const toneCurve = /* glsl */ `
  vec3 tone(vec3 c) {
    float m = max(c.r, max(c.g, c.b));
    float k = m < .62 ? m : .62 + .38 * (1. - exp(-(m - .62) / .38));
    return mix(c * (k / max(m, 1e-4)), vec3(k), smoothstep(1.1, 3.2, m) * .45);
  }`;

const vertexShader = /* glsl */ `
  attribute float aCap, aRim, aSeed;
  attribute vec4 aFrom, aTo;    // xyz = foot of the cell, w = height
  attribute vec4 aFromC, aToC;  // rgb, w = radius
  uniform float uMix, uColorMix, uFlight, uTime, uWaveA, uWaveB, uPointerOn, uAspect, uScan, uScanOn;
  uniform vec3 uPointer;        // pointer on the ground plane
  uniform vec2 uPointerNdc;
  uniform vec3 uRipple;         // x, z, age in seconds
  uniform vec3 uGold;
  varying vec3 vNormalW, vWorld, vColor;
  varying float vRim, vUp, vGlow, vDepthDown;

  float land(vec2 p, float t) {
    float a = sin(p.x * .21 + t * .34 + sin(p.y * .19) * 1.3) * .5 + .5;
    float b = sin(p.y * .29 - t * .27 + p.x * .10) * .5 + .5;
    float c = sin((p.x + p.y) * .46 + t * .5) * .5 + .5;
    return (a * b * 3.4 + c * .55) * mix(.3, 1.25, smoothstep(-15., 13., p.x));
  }

  void main() {
    float delay = aSeed * .38;
    float t = smoothstep(delay, delay + .62, uMix);
    float air = sin(3.14159265 * t) * uFlight;

    vec3 foot = mix(aFrom.xyz, aTo.xyz, t);
    float height = mix(aFrom.w, aTo.w, t);
    float ct = max(t * uFlight, uColorMix);
    vec4 c = mix(aFromC, aToC, ct);
    float radius = c.w;

    // Mid-morph the cells break loose, curl around the centre and tumble.
    float swirl = air * (.35 + aSeed * .9);
    float sw = sin(swirl), cw = cos(swirl);
    foot.xz = mat2(cw, sw, -sw, cw) * foot.xz;
    foot.y += air * (1.5 + 7. * fract(aSeed * 7.31));
    height = mix(height, radius * 1.4, air * .85);

    float wave = mix(uWaveA, uWaveB, t);
    float ground = land(foot.xz, uTime) * wave;
    vec2 toPointer = foot.xz - uPointer.xz;
    float near = exp(-dot(toPointer, toPointer) * .11) * uPointerOn;
    float ring = distance(foot.xz, uRipple.xy) - uRipple.z * 13.;
    float ripple = exp(-ring * ring * .35) * exp(-uRipple.z * 1.7) * step(.0, uRipple.z);
    height += (ground + near * 1.9 + ripple * 2.2) * step(.001, wave) * min(wave, 1.);

    vec3 local = vec3(position.x * radius, position.y * height - aCap * min(radius * .16, height * .5), position.z * radius);
    vec3 n = normal;
    float spin = air * (4. + aSeed * 5.);
    float ss = sin(spin), cs = cos(spin);
    mat3 tumble = mat3(1., 0., 0., 0., cs, ss, 0., -ss, cs);
    vec3 world = foot + tumble * local;

    vec4 centre = projectionMatrix * viewMatrix * vec4(foot + vec3(0., height, 0.), 1.);
    vec2 screen = (centre.xy / centre.w - uPointerNdc) * vec2(uAspect, 1.);
    float torch = exp(-dot(screen, screen) * 26.) * uPointerOn;
    float scan = foot.x - uScan;
    float sweep = exp(-scan * scan * 1.6) * uScanOn * (1. - air);

    float crest = smoothstep(1.1, 3.6, ground);
    // Decorative cells turn gold when touched; data cells only brighten, so their color stays true.
    float touched = clamp((near + ripple) * wave, 0., 1.);
    vColor = mix(c.rgb, uGold, max(crest * .85, touched * .8));
    vGlow = torch * .5 + near * wave * .55 + ripple * wave * .9 + sweep * .4 + air * .35;
    vNormalW = tumble * n;
    vWorld = world;
    vRim = aRim;
    vUp = position.y;
    vDepthDown = height - local.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform vec3 uGround, uNavy, uMetal, uGold;
  uniform float uDim, uFogNear, uFogFar;
  varying vec3 vNormalW, vWorld, vColor;
  varying float vRim, vUp, vGlow, vDepthDown;
  ${toneCurve}

  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 key = normalize(vec3(.55, .75, .25));
    vec3 h = normalize(key + v);
    float lit = max(dot(n, key), 0.);
    float back = max(dot(n, normalize(vec3(-.7, .25, -.6))), 0.);
    float top = smoothstep(.6, .9, n.y);

    // Light pools at the top of each cell and drains toward the ground.
    float drain = mix(exp(-vDepthDown * .55), 1., top);
    vec3 col = vColor * (.16 + .72 * lit) * mix(.22, 1., drain);
    col += uNavy * (.3 * back + .14) * drain;
    col += uMetal * pow(max(dot(n, h), 0.), 46.) * .7;

    // A thin bright line around each cap makes the honeycomb.
    float w = fwidth(vRim) * 1.4;
    float line = smoothstep(.93 - w, .97, vRim) * step(.3, n.y);
    col += (vColor * .75 + uMetal * .12) * line;
    col += uMetal * pow(1. - max(dot(n, v), 0.), 4.) * .22 * drain;
    col += (uGold * .2 + vColor * .95) * vGlow * (top * .75 + .35 * drain);

    float fog = smoothstep(uFogNear, uFogFar, distance(cameraPosition, vWorld));
    col = mix(col * uDim, uGround, fog);
    gl_FragColor = vec4(tone(col), 1.);
  }`;

/** Buffers for one arrangement of `n` cells. */
export const formation = (n) => ({ pos: new Float32Array(n * 4), col: new Float32Array(n * 4) });

/** `n` instanced cells that morph between formations. */
export function createField(n) {
  const geometry = cellGeometry();
  geometry.instanceCount = n;
  const seeds = new Float32Array(n);
  for (let i = 0; i < n; i++) seeds[i] = (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1;
  for (let i = 0; i < n; i++) if (seeds[i] < 0) seeds[i] += 1;
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      uMix: { value: 0 }, uColorMix: { value: 0 }, uFlight: { value: 1 }, uTime: { value: 0 },
      uWaveA: { value: 0 }, uWaveB: { value: 0 },
      uPointer: { value: new THREE.Vector3() }, uPointerNdc: { value: new THREE.Vector2() },
      uPointerOn: { value: 0 }, uAspect: { value: 1 }, uRipple: { value: new THREE.Vector3(0, 0, -1) },
      uScan: { value: 0 }, uScanOn: { value: 0 }, uDim: { value: 1 },
      uFogNear: { value: 30 }, uFogFar: { value: 70 },
      uGround: { value: color('ground') }, uNavy: { value: color('navy') },
      uMetal: { value: color('metal') }, uGold: { value: color('gold') },
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  // Each formation is uploaded once; morphing only swaps which buffers are bound.
  const uploaded = new Map();
  const upload = (f) => {
    if (!uploaded.has(f)) {
      uploaded.set(f, {
        pos: new THREE.InstancedBufferAttribute(f.pos, 4),
        col: new THREE.InstancedBufferAttribute(f.col, 4),
      });
    }
    return uploaded.get(f);
  };
  let from = null, to = null;
  return {
    mesh,
    uniforms: material.uniforms,
    show(a, b = a) {
      if (a === from && b === to) return;
      from = a; to = b;
      const A = upload(a), B = upload(b);
      geometry.setAttribute('aFrom', A.pos); geometry.setAttribute('aFromC', A.col);
      geometry.setAttribute('aTo', B.pos); geometry.setAttribute('aToC', B.col);
    },
    /** Tell the GPU that a formation's arrays changed. */
    touch(f) {
      const a = upload(f);
      a.pos.needsUpdate = a.col.needsUpdate = true;
    },
  };
}

/* ---------- Bloom ---------- */

const quadVertex = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

function createBloom(renderer) {
  const type = THREE.HalfFloatType;
  const full = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4 });
  const chain = [4, 12].map((div) => ({
    div,
    a: new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }),
    b: new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }),
  }));
  const blur = new THREE.ShaderMaterial({
    vertexShader: quadVertex, depthTest: false,
    uniforms: { uTex: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; uniform float uCut;
      vec3 tap(float o) {
        vec3 c = texture2D(uTex, vUv + uStep * o).rgb;
        return c * mix(1., smoothstep(.45, 1.1, max(c.r, max(c.g, c.b))), uCut);
      }
      void main() {
        vec3 c = tap(0.) * .227;
        c += (tap(1.38) + tap(-1.38)) * .316;
        c += (tap(3.23) + tap(-3.23)) * .070;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const combine = new THREE.ShaderMaterial({
    vertexShader: quadVertex, depthTest: false,
    uniforms: {
      uTex: { value: full.texture }, uNear: { value: chain[0].b.texture },
      uWide: { value: chain[1].b.texture }, uSeed: { value: 0 },
    },
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uTex, uNear, uWide; uniform float uSeed;
      ${toneCurve}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
      void main() {
        vec3 c = texture2D(uTex, vUv).rgb;
        c += texture2D(uNear, vUv).rgb * .55 + texture2D(uWide, vUv).rgb * .7;
        c = tone(c);
        vec2 q = vUv - .5;
        c *= 1. - dot(q, q) * .55;
        c += (hash(gl_FragCoord.xy) - .5) * .016;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quad, flat);
  };
  return {
    resize(w, h) {
      full.setSize(w, h);
      for (const { div, a, b } of chain) {
        a.setSize(Math.ceil(w / div), Math.ceil(h / div));
        b.setSize(Math.ceil(w / div), Math.ceil(h / div));
      }
    },
    render(scene, camera, time) {
      renderer.setRenderTarget(full);
      renderer.render(scene, camera);
      let source = full.texture;
      blur.uniforms.uCut.value = 1;
      for (const { a, b } of chain) {
        blur.uniforms.uTex.value = source;
        blur.uniforms.uStep.value.set(1 / a.width, 0);
        pass(blur, a);
        blur.uniforms.uCut.value = 0;
        blur.uniforms.uTex.value = a.texture;
        blur.uniforms.uStep.value.set(0, 1 / a.height);
        pass(blur, b);
        source = b.texture;
      }
      combine.uniforms.uSeed.value = time % 10;
      pass(combine, null);
    },
  };
}

/* ---------- Stage ---------- */

/**
 * One canvas: renderer, camera, sizing and a render loop that stops when the canvas is off
 * screen or the tab is hidden. `frame(dt, time)` runs before each render and may return true
 * to ask for another frame; with `continuous` every frame is drawn.
 */
export function createStage(canvas, { fov = 40, continuous = false, frame, resized, lost }) {
  let bloom = null;
  const wantBloom = !smallScreen;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !wantBloom, powerPreference: 'high-performance' });
  renderer.setClearColor(color('ground'), 1);
  if (wantBloom) bloom = createBloom(renderer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.5, 200);
  const maxRatio = Math.min(devicePixelRatio || 1, smallScreen ? 1.5 : 2);
  const stage = { renderer, scene, camera, canvas, width: 1, height: 1, shiftX: 0, shiftY: 0 };
  let ratio = maxRatio, running = false, handle = 0, last = 0, time = 0, visible = true, dead = false;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || dead) return;
    stage.width = w; stage.height = h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    bloom?.resize(Math.round(w * ratio), Math.round(h * ratio));
    camera.aspect = w / h;
    stage.project();
    resized?.(w, h);
    stage.invalidate();
  }

  // Slide the picture sideways or up without turning the camera, to leave room for text.
  stage.project = () => {
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -stage.shiftX;
    camera.projectionMatrix.elements[9] = -stage.shiftY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  // If frames are slow, give up resolution first, then bloom.
  let slow = 0, counted = 0;
  function adapt(ms) {
    if (ms > 200) return;
    slow += ms;
    if (++counted < 45) return;
    const average = slow / counted;
    slow = counted = 0;
    if (average < 30) return;
    if (ratio > 1) ratio = Math.max(1, ratio * 0.75);
    else if (bloom) bloom = null;
    else if (ratio > 0.7) ratio = 0.7;
    else return;
    resize();
  }

  function tick(now) {
    handle = 0;
    const ms = last ? now - last : 16;
    last = now;
    const dt = Math.min(ms, 60) / 1000;
    time += dt;
    const more = frame?.(dt, time);
    camera.updateMatrixWorld();
    if (bloom) bloom.render(scene, camera, continuous ? time : 0);
    else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
    if (continuous) adapt(ms);
    if (continuous || more) request(); else last = 0;
  }
  function request() {
    if (!handle && running && !dead) handle = requestAnimationFrame(tick);
  }
  stage.invalidate = request;

  function update() {
    const on = visible && !document.hidden;
    if (on === running) return;
    running = on;
    last = 0;
    if (on) request();
    else { cancelAnimationFrame(handle); handle = 0; }
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', update);
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => {
    dead = true;
    cancelAnimationFrame(handle);
    lost?.();
  });

  resize();
  update();
  return stage;
}

/* ---------- Labels ---------- */

/** HTML labels pinned to points in the scene. Decorative: the same facts are in the page text. */
export function createLabels(container, stage) {
  const items = [];
  const v = new THREE.Vector3();
  return {
    add(text, x, y, z, className = '') {
      const el = document.createElement('span');
      el.className = `pin ${className}`;
      el.textContent = text;
      container.append(el);
      const item = { el, x, y, z, on: true };
      items.push(item);
      return item;
    },
    update() {
      for (const it of items) {
        v.set(it.x, it.y, it.z).project(stage.camera);
        const show = it.on && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98;
        it.el.style.opacity = show ? 1 : 0;
        if (!show) continue;
        const x = (v.x * 0.5 + 0.5) * stage.width, y = (0.5 - v.y * 0.5) * stage.height;
        const half = it.el.offsetWidth / 2 + 4;
        it.el.style.transform =
          `translate(${clamp(x, half, stage.width - half).toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    },
  };
}
