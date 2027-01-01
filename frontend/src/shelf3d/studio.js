// @ts-nocheck
// The photo studio: renderer, lights, reflections, shadows, and a loop that only draws when something moves.
// Sizes are centimetres. Nothing here knows about bottles except pick(), which reads their userData.
import * as THREE from 'three';

const rad = THREE.MathUtils.degToRad;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const ease = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  settle: (t) => 1 - Math.cos(t * Math.PI * 1.5) * Math.exp(-5.5 * t) * (1 - t), // goes a hair past, then rests
};

// ---------------------------------------------------------------- light
// Every lamp is a rectangle seen from the bottles. yaw: 0 is behind the camera, 90 is the right, 180 is the wall. w and h: half its size,
// all in degrees. soft: how much its edge fades. fall: how much its light fades from one side to the other (+ brighter on the right), which is
// what gives glass one crisp edge and one that melts away. A negative power is a black flag: it takes light away and draws the dark edge of glass.
export const RIGS = {
  day: {
    room: 0.3, wall: 1, floor: 0.75, card: 0.95,
    lamps: [
      { yaw: -56, pitch: 12, w: 20, h: 46, power: 6, soft: 0.05, fall: -0.94 }, // the big softbox, left
      { yaw: 60, pitch: 10, w: 5, h: 44, power: 5.5, soft: 0.03, fall: 0.5 }, // thin strip, right
      { yaw: 0, pitch: 82, w: 48, h: 26, power: 3.4, soft: 0.3 }, // overhead
      { yaw: 98, pitch: 4, w: 13, h: 60, power: -1.5, soft: 0.12 }, // flags
      { yaw: -98, pitch: 4, w: 13, h: 60, power: -1.5, soft: 0.12 },
      { yaw: -8, pitch: 34, w: 50, h: 22, power: 1.8, soft: 0.36 }, // over the camera: a gradient on flat metal
    ],
    key: { yaw: -38, pitch: 52, power: 1.6, color: '#fff6ea' },
  },
};
const LAMPS = 6;

// The light seen in each direction, drawn once into a small cube picture that glass, metal and three.js materials then read.
const DOME_GLSL = /* glsl */ `
varying vec3 vDir; uniform vec4 uLamps[${LAMPS * 3}]; uniform float uFall[${LAMPS}]; uniform vec3 uRoom, uWall, uFloor;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(uRoom, uWall, smoothstep(.3, -.5, d.z));
  c = mix(uFloor * (.55 + .45 * smoothstep(-1., .1, d.y)), c, smoothstep(-.16, .1, d.y));
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 f = uLamps[i * 3], r = uLamps[i * 3 + 1], k = uLamps[i * 3 + 2];
    float z = dot(d, f.xyz);
    vec2 p = vec2(dot(d, r.xyz), dot(d, cross(f.xyz, r.xyz))) / max(z, .02), h = vec2(f.w, r.w);
    vec2 m = 1. - smoothstep(h - k.w, h + k.w, abs(p));
    float side = clamp(.5 + .5 * p.x / h.x * sign(uFall[i]), 0., 1.);
    c += k.rgb * m.x * m.y * mix(1., side * side, abs(uFall[i])) * (1. - .3 * min(p.y * p.y / (h.y * h.y), 1.)) * smoothstep(0., .15, z);
  }
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;

const direction = (yaw, pitch) => new THREE.Vector3(Math.sin(rad(yaw)) * Math.cos(rad(pitch)), Math.sin(rad(pitch)), Math.cos(rad(yaw)) * Math.cos(rad(pitch)));

// The wall is given as the colour you SEE on screen. Light needs the value before tone mapping (Khronos Neutral, undone here).
function unmapped(color) {
  const c = new THREE.Color(color), start = 0.76, d = 1 - start;
  const peak = Math.min(Math.max(c.r, c.g, c.b), 0.985);
  if (peak > start) c.multiplyScalar((d * d / (1 - peak) - d + start) / peak);
  const low = Math.min(c.r, c.g, c.b), lift = low < 0.04 ? Math.sqrt(low / 6.25) - low : 0.04;
  return new THREE.Vector3(c.r + lift, c.g + lift, c.b + lift);
}

function lightUniforms() {
  const v = () => ({ value: new THREE.Vector3() });
  return { // `seen` is what bottles read (materials.js); `dome` is only for drawing the light once
    seen: { uEnv: { value: null }, uWall: v(), uCard: v(), uShown: v(), uFine: { value: 1 } },
    dome: { uLamps: { value: Array.from({ length: LAMPS * 3 }, () => new THREE.Vector4()) }, uFall: { value: Array(LAMPS).fill(0) }, uRoom: v(), uWall: v(), uFloor: v() },
  };
}
function setLight({ seen, dome }, rig, backdrop) {
  const wall = unmapped(backdrop), white = new THREE.Vector3(1, 0.97, 0.92), shown = new THREE.Color(backdrop).convertLinearToSRGB();
  seen.uShown.value.set(shown.r, shown.g, shown.b);
  seen.uWall.value.copy(wall); dome.uWall.value.copy(wall).multiplyScalar(rig.wall);
  dome.uFloor.value.copy(wall).multiplyScalar(rig.floor);
  dome.uRoom.value.copy(white).multiplyScalar(rig.room).lerp(wall, 0.25);
  seen.uCard.value.copy(white).multiplyScalar(rig.card).lerp(wall, 0.35); // the reflector behind the liquid, so it glows on a dark wall too
  rig.lamps.forEach((l, i) => {
    const f = direction(l.yaw, l.pitch), r = Math.abs(l.pitch) > 70 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(f).normalize();
    if (Math.abs(l.pitch) > 70) r.addScaledVector(f, -r.dot(f)).normalize();
    const k = new THREE.Color(l.color ?? '#fffaf2');
    dome.uFall.value[i] = l.fall ?? 0;
    dome.uLamps.value[i * 3].set(f.x, f.y, f.z, Math.tan(rad(l.w)));
    dome.uLamps.value[i * 3 + 1].set(r.x, r.y, r.z, Math.tan(rad(l.h)));
    dome.uLamps.value[i * 3 + 2].set(k.r * l.power, k.g * l.power, k.b * l.power, l.soft);
  });
}

// ---------------------------------------------------------------- the studio
/** createStudio(canvas, { background, backdrop, rig, fov, shadows, maxDpr })
 *  background: page colour behind the bottles, or null for a see-through canvas. backdrop: the colour glass sees behind it (default: background).
 *  on: another studio, to draw in its picture: its own scene, camera and light, but the same graphics. `canvas` is then any element of the same size, for the fingers. It starts asleep. */
export function createStudio(canvas, { background = null, backdrop = background ?? '#e9e8e6', rig = 'day', fov = 22, shadows = true, maxDpr = 2, on = null } = {}) {
  const renderer = on?.renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, alpha: background === null, powerPreference: 'high-performance' });
  if (!on) {
    renderer.toneMapping = THREE.NeutralToneMapping; // made for product pictures: colours stay what they are, only the glare is compressed
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
  }

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 1, 400);
  camera.position.set(0, 9, 60); camera.lookAt(0, 6, 0);
  const light = lightUniforms(); scene.userData.light = light.seen;

  const key = new THREE.DirectionalLight('#fff', 1);
  key.castShadow = shadows; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.normalBias = 0.05; key.shadow.bias = -0.0006;
  scene.add(key, key.target);

  // The same light as a picture, for ordinary three.js materials (your shelf, wall and floor).
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: light.dome, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: DOME_GLSL }));
  const domeScene = new THREE.Scene(); domeScene.add(dome);
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const eye = new THREE.CubeCamera(0.1, 50, cube); light.seen.uEnv.value = cube.texture;
  let now = { rig, backdrop }, env = null;
  // Bottles that stand in front of another colour than the backdrop: bottle.userData.light = studio.wallLight('#d9542b').
  const walls = new Map();
  function paintWall(w, color) { setLight({ seen: w.seen, dome: light.dome }, typeof now.rig === 'string' ? RIGS[now.rig] : now.rig, color); w.eye.update(renderer, domeScene); }
  /** The studio's light with another colour of wall. One per colour, kept up to date by setLook. */
  function wallLight(color) {
    let w = walls.get(color); if (w) return w.seen;
    const c = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    w = { cube: c, eye: new THREE.CubeCamera(0.1, 50, c), seen: { ...lightUniforms().seen, uFine: light.seen.uFine } }; w.seen.uEnv.value = c.texture;
    walls.set(color, w); paintWall(w, color); setLight(light, typeof now.rig === 'string' ? RIGS[now.rig] : now.rig, now.backdrop); return w.seen;
  }
  function setLook({ rig: r = now.rig, backdrop: b = now.backdrop, background: bg } = {}) {
    now = { rig: r, backdrop: b };
    const set = typeof r === 'string' ? RIGS[r] : r;
    for (const [color, w] of walls) paintWall(w, color);
    setLight(light, set, b);
    eye.update(renderer, domeScene);
    if (!on) { // only ordinary three.js materials need it, and a second studio has none
      const pm = new THREE.PMREMGenerator(renderer), old = env;
      env = pm.fromCubemap(cube.texture); scene.environment = env.texture;
      pm.dispose(); old?.dispose();
    }
    key.color.set(set.key.color); key.intensity = set.key.power; key.userData.from = direction(set.key.yaw, set.key.pitch); aim();
    if (bg !== undefined) scene.background = bg === null ? null : new THREE.Color(bg);
    moved();
  }
  // Points the lamp and its shadow at the part of the scene in use: centre, and half the width it must cover, in cm.
  let area = { x: 0, y: 6, z: 0, r: 22 };
  function aim(a = area) {
    area = a; key.target.position.set(a.x, a.y, a.z); key.position.copy(key.target.position).addScaledVector(key.userData.from, a.r * 2.5);
    const c = key.shadow.camera; c.left = c.bottom = -a.r; c.right = c.top = a.r; c.near = 1; c.far = a.r * 5; c.updateProjectionMatrix();
  }

  // ---- drawing only when needed
  // While something moves the glass is worked out once per pixel; when it stops, one last picture is drawn with four, so it rests perfectly clean.
  let sharp = maxDpr, frames = 0, spent = 0; // slow phones: a softer picture instead of a slow one
  let raf = 0, onScreen = true, dead = false, last = 0, rest = 0, asleep = !!on, paint = null;
  // three.js keeps asking about shaders after dispose() and fails, so its waiting is done here, where closing the shelf ends it.
  if (!on) renderer.compileAsync = (object, camera, target) => new Promise((ready) => {
    const waiting = renderer.compile(object, camera, target);
    (function check() {
      if (!dead) for (const m of waiting) if (renderer.properties.get(m).currentProgram?.isReady() !== false) waiting.delete(m);
      if (dead || !waiting.size) ready(object); else setTimeout(check, 10);
    })();
  });
  const tickers = new Set(), resized = new Set();
  const awake = () => onScreen && !document.hidden && !dead && !asleep;
  function invalidate() { if (!raf && awake()) raf = requestAnimationFrame(loop); }
  function moved() { renderer.shadowMap.needsUpdate = true; invalidate(); }
  function loop(t) {
    raf = 0; const took = t - last, dt = Math.min(took / 1000, 0.05) || 0.016; last = t;
    if (tickers.size && took > 0 && took < 250) { spent += took; if (++frames === 30) { if (spent / 30 > 24) (on ?? api).softer(); frames = spent = 0; } }
    for (const fn of [...tickers]) if (fn(dt, t) === false) tickers.delete(fn);
    draw(1);
    clearTimeout(rest);
    if (tickers.size) invalidate(); else rest = setTimeout(() => { if (!raf && awake()) draw(4); }, 90);
  }
  function draw(fine) { if (asleep) return; light.seen.uFine.value = fine; if (paint) paint(); else renderer.render(scene, camera); }
  const wake = () => { last = performance.now(); invalidate(); };
  /** Two studios in one picture: the one that sleeps draws nothing and its movements wait. */
  function sleep(yes) { asleep = yes; if (yes) { cancelAnimationFrame(raf); raf = 0; clearTimeout(rest); } else wake(); }
  /** fn(seconds since last frame) runs every frame until it returns false. */
  function onFrame(fn) { tickers.add(fn); wake(); return () => tickers.delete(fn); }
  /** tween(ms, ease.out, k => ...) goes from 0 to 1. With reduced motion it jumps to 1. Returns { done: Promise, stop() }. */
  function tween(ms, easing, step) {
    let t = 0, finish; const done = new Promise((r) => { finish = r; });
    if (calm() || ms <= 0) { step(1); moved(); finish(); return { done, stop() {} }; }
    const stop = onFrame((dt) => { t = Math.min(t + dt * 1000 / ms, 1); step(easing(t)); renderer.shadowMap.needsUpdate = true; if (t === 1) { finish(); return false; } });
    return { done, stop };
  }

  // ---- size
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (!on) { renderer.setPixelRatio(Math.min(devicePixelRatio, sharp)); renderer.setSize(w, h, false); }
    camera.aspect = w / h; for (const fn of resized) fn(w, h);
    camera.updateProjectionMatrix(); draw(1); invalidate();
  }
  const sizes = new ResizeObserver(resize); sizes.observe(canvas);
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }); seen.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  const lost = (e) => { e.preventDefault(); dead = true; }, back = () => { dead = false; setLook(); resize(); };
  const glass = renderer.domElement; glass.addEventListener('webglcontextlost', lost); glass.addEventListener('webglcontextrestored', back);

  // ---- fingers and labels
  const ray = new THREE.Raycaster(), box = new THREE.Box3(), inv = new THREE.Matrix4(), hit = new THREE.Vector3();
  /** The bottle under a finger, or null. x and y as in a pointer event. slack: extra centimetres around each bottle. */
  function pick(x, y, slack = 0.4) {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((x - b.left) / b.width) * 2 - 1, y: 1 - ((y - b.top) / b.height) * 2 }, camera);
    let best = null, near = Infinity;
    scene.traverseVisible((o) => {
      const u = o.userData; if (!u.isBottle) return;
      const local = ray.ray.clone().applyMatrix4(inv.copy(o.matrixWorld).invert());
      box.min.set(-u.width / 2 - slack, 0, -u.depth / 2); box.max.set(u.width / 2 + slack, u.height + slack, u.depth / 2);
      if (!local.intersectBox(box, hit)) return;
      const far = hit.applyMatrix4(o.matrixWorld).distanceTo(ray.ray.origin);
      if (far < near) { near = far; best = o; }
    });
    return best;
  }
  /** Where a point of the scene is on the page, in CSS pixels from the canvas corner. Give a Vector3, or an object and a height above its base. */
  function project(what, up = 0) {
    const v = what.isVector3 ? what.clone() : what.localToWorld(new THREE.Vector3(0, up, 0));
    v.project(camera);
    return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight, visible: Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && v.z < 1 };
  }

  function dispose() {
    dead = true; cancelAnimationFrame(raf); clearTimeout(rest); tickers.clear(); sizes.disconnect(); seen.disconnect(); document.removeEventListener('visibilitychange', wake);
    glass.removeEventListener('webglcontextlost', lost); glass.removeEventListener('webglcontextrestored', back);
    dome.geometry.dispose(); dome.material.dispose(); env?.dispose(); cube.dispose(); for (const w of walls.values()) w.cube.dispose(); key.dispose(); if (!on) { renderer.dispose(); renderer.forceContextLoss(); }
  }

  if (background !== null) scene.background = new THREE.Color(background);
  setLook(); resize();
  const api = { renderer, scene, camera, key, light, draw, setLook, wallLight, aim, invalidate, moved, onFrame, tween, pick, project, onResize: (fn) => { resized.add(fn); resize(); }, resize, dispose,
    /** One step less sharp, down to one dot per pixel. */ softer() { const now = renderer.getPixelRatio(); if (now > 1) { sharp = Math.max(now * 0.8, 1); resize(); } },
    sleep, get asleep() { return asleep; }, get moving() { return tickers.size > 0; }, /** fn draws instead of the plain picture of the scene. null: back to normal. */ paint(fn) { paint = fn; } };
  return api;
}

// ---------------------------------------------------------------- shadow under one bottle
const blobPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const blobMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uHalf: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uRound: { value: 0 }, uTint: { value: new THREE.Vector3() }, uPower: { value: 1 } },
  vertexShader: 'varying vec2 p, turned; varying float front; uniform vec2 uSize, uHalf; void main(){ p = position.xz * uSize; mat3 m = mat3(modelMatrix); turned = normalize(m[0]).xz * p.x + normalize(m[2]).xz * p.y; vec2 to = abs(vec2(normalize(m[0]).z, normalize(m[2]).z)); front = dot(to, uHalf); vec3 q = vec3(p.x, position.y, p.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
  fragmentShader: /* glsl */ `varying vec2 p, turned; varying float front; uniform vec2 uHalf; uniform vec3 uTint; uniform float uRound, uPower;
    float away(vec2 q, vec2 h, float r) { q = abs(q) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    void main() {
      float d = away(p, uHalf, uRound);
      float a = .66 * exp(-max(d, 0.) * 3.2) + .2 * exp(-max(d, 0.) * .85);
      vec2 g = (turned - vec2(uHalf.x * .30, front + .9)) / vec2(uHalf.x * .85, 1.5); // coloured light that came through the liquid, always towards the eye
      vec3 glow = uTint * exp(-dot(g, g) * 1.3) * .34 * smoothstep(-.1, .5, d);
      float edge = smoothstep(4.6, 2.6, d);
      gl_FragColor = vec4(glow, a * (1. - .35 * dot(glow, vec3(1.)))) * uPower * edge;
    }` });
export const forgetBlobs = () => blobPlane.dispose();
/** Adds the soft dark patch (and a little coloured light) under a bottle. It moves with it. shadow.userData.power(0..1) fades it when the bottle is lifted. */
export function contactShadow(bottle, { power = 1 } = {}) {
  const u = bottle.userData, m = new THREE.Mesh(blobPlane, blobMaterial.clone()), v = m.material.uniforms, half = new THREE.Vector2(u.baseWidth / 2 - 0.12, u.baseDepth / 2 - 0.12);
  v.uHalf.value = half; v.uSize.value = new THREE.Vector2(half.x * 2 + 10, half.y * 2 + 10); v.uRound.value = Math.min(half.x, half.y, u.corner + 0.2);
  if (u.glow) { const { r, g, b } = u.glow, top = Math.max(r, g, b, 0.001); v.uTint.value.set(r, g, b).multiplyScalar((top - Math.min(r, g, b)) / top); } // clear perfume throws no colour
  v.uPower.value = power; m.position.y = 0.02; m.renderOrder = -1; m.frustumCulled = false; m.userData.power = (p) => { v.uPower.value = p; };
  bottle.add(m); return m;
}
