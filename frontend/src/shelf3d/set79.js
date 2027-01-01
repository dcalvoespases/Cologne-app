// @ts-nocheck
// What the row needs: colour maths, changing the tone of the whole studio while a finger moves, soft shadows with the light that
// came through the perfume, and a soft mirror for polished surfaces.
import * as THREE from 'three';
import { RIGS } from './studio.js';
const there = new THREE.Vector3();

// ---------------------------------------------------------------- colour (OKLCH: equal steps look equal)
export const lch = (l, c, h) => {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180), L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const k = new THREE.Color(); k.r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S; k.g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S; k.b = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
  for (const x of 'rgb') k[x] = Math.min(Math.max(k[x], 0), 1); return k;
};
export const toLch = (color) => {
  const { r, g, b } = new THREE.Color(color), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
};
export const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- the tone of the room
// studio.setLook rebuilds everything, too slow for every frame. This borrows its light dome once and then only changes the wall colour in it.
export function toneChanger(studio) {
  const { renderer } = studio, render = renderer.render; let dome = null, cube = null;
  renderer.render = function (s, c) { if (s !== studio.scene && !dome) { dome = s; cube = renderer.getRenderTarget(); } return render.call(renderer, s, c); };
  studio.setLook(); renderer.render = render;
  const eye = new THREE.CubeCamera(0.1, 50, cube), white = new THREE.Vector3(1, 0.97, 0.92), wall = new THREE.Vector3();
  return (color, rig, clean = 0) => { // clean: how much of the wall's colour is kept out of what the bottles reflect
    const set = RIGS[rig], { seen, dome: d } = studio.light, c = color.clone(), start = 0.76, k = 1 - start; // the same sums as studio.js: undo the tone mapping
    const peak = Math.min(Math.max(c.r, c.g, c.b), 0.985); if (peak > start) c.multiplyScalar((k * k / (1 - peak) - k + start) / peak);
    const low = Math.min(c.r, c.g, c.b), lift = low < 0.04 ? Math.sqrt(low / 6.25) - low : 0.04; wall.set(c.r + lift, c.g + lift, c.b + lift);
    const s = color.clone().convertLinearToSRGB(); seen.uShown.value.set(s.r, s.g, s.b); seen.uWall.value.copy(wall);
    const grey = (wall.x + wall.y + wall.z) / 3 * 1.5; wall.lerp(there.set(grey, grey * 0.98, grey * 0.94), clean);
    seen.uCard.value.copy(white).multiplyScalar(set.card * 1.12).lerp(wall, 0.25); // a little whiter than the studio's own: gold has to shine on any tone
    d.uWall.value.copy(wall).multiplyScalar(set.wall); d.uFloor.value.copy(wall).multiplyScalar(set.floor); d.uRoom.value.copy(white).multiplyScalar(set.room * 1.5).lerp(wall, 0.15);
    eye.update(renderer, dome);
  };
}

// ---------------------------------------------------------------- shader pieces
export const SET_GLSL = /* glsl */ `
uniform samplerCube uEnv;
vec3 studio(vec3 d, float blur) { return textureLod(uEnv, d, log2(max(blur, .008) * 128.)).rgb; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float box(vec2 q, vec2 h) { q = abs(q) - h; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
vec4 show(vec3 c) { return linearToOutputTexel(vec4(min(c, 1.), 1.)) + vec4(vec3(hash(gl_FragCoord.xy) - .5) / 255., 0.); }`;

// Shadows worked out from simple boxes: sharp at the foot, softer the higher the thing that throws them, coloured where the light came through perfume.
export const shadowGlsl = (n) => /* glsl */ `
uniform vec4 uBox[${n}];   // x, z, cos and sin of its turn
uniform vec4 uBulk[${n}];  // half width, half depth, height, how dark
uniform vec4 uThrough[${n}]; // colour of the light that gets through, and up to which part of the height
uniform vec2 uCast; uniform float uSoft;
vec3 shaded(vec2 p, float drop) { // drop: how far below its foot the surface is
  vec3 m = vec3(1.);
  for (int i = 0; i < ${n}; i++) {
    if (uBulk[i].w <= 0.) continue;
    vec2 cs = uBox[i].zw, d = p - uBox[i].xy, way = uCast * uBulk[i].z; d -= uCast * drop;
    vec2 off = d - way * clamp(dot(d, way) / max(dot(way, way), .01), 0., 1.); if (dot(off, off) > 81.) continue; // too far from this one
    mat2 turn = mat2(cs.x, cs.y, -cs.y, cs.x); vec2 q = turn * d, s = turn * way, h = uBulk[i].xy; float lo = 0., hi = 1.;
    for (int j = 0; j < 7; j++) { float a = mix(lo, hi, .36), b = mix(lo, hi, .64); if (box(q - s * a, h) < box(q - s * b, h)) hi = b; else lo = a; } // the height that hides the lamp most
    float at = (lo + hi) * .5, w = .1 + (at * uBulk[i].z + drop) * uSoft, dist = box(q - s * at, h), most = 1. - smoothstep(-w, w, dist);
    vec3 light = uThrough[i].rgb * (1. - smoothstep(uThrough[i].w - .12, uThrough[i].w + .1, at)) * smoothstep(-.05, -.9, dist); // the walls of the glass stay dark, the perfume lets its colour through
    m *= 1. - most * uBulk[i].w * (1. - light);
    q += turn * uCast * drop; float d0 = box(q, uBulk[i].xy); m *= 1. - uBulk[i].w * (.5 * exp(-max(d0, 0.) * 3.) + .22 * exp(-max(d0, 0.) * .7)) * exp(-drop * .8);
  }
  return m;
}`;
export const shadowUniforms = (n) => ({ uBox: { value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 1, 0)) }, uBulk: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uThrough: { value: Array.from({ length: n }, () => new THREE.Vector4()) } });
const tint = new THREE.Color();
/** Tells slot i of a surface where a bottle stands. dark: 0 hides it. */
export function castFrom(u, i, bottle, dark = 1) {
  const B = u.uBulk.value[i]; if (!bottle || dark <= 0 || !bottle.visible) { B.w = 0; return; }
  const d = bottle.userData, y = bottle.rotation.y, p = bottle.position; u.uBox.value[i].set(p.x, p.z, Math.cos(y), Math.sin(y)); B.set(d.baseWidth / 2, d.baseDepth / 2, d.height, dark);
  const top = Math.max(d.glow.r, d.glow.g, d.glow.b, 0.001), t = tint.copy(d.glow).multiplyScalar(1 / top); const full = top < 0.02 ? 0 : 1.05;
  u.uThrough.value[i].set(mix(0.1, 1, t.r) * full, mix(0.1, 1, t.g) * full, mix(0.1, 1, t.b) * full, 0.72);
}

/** A box with every edge rounded, so each edge catches a line of light. Its top is at y = 0. */
export function slab(w, h, d, r, s = 5) {
  const n = 2 * s + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, N = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r], v = new THREE.Vector3(), a45 = Math.PI / 4;
  for (let i = 0; i < P.count; i++) {
    const side = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const f = N.getComponent(i, a), k = Math.round((P.getComponent(i, a) + 0.5) * n);
      if (Math.abs(f) > 0.5) { side[a] = Math.sign(f); v.setComponent(a, side[a]); } else { side[a] = k <= s ? -1 : 1; v.setComponent(a, side[a] * Math.tan((k <= s ? 1 - k / s : (k - s - 1) / s) * a45)); }
    }
    v.normalize(); N.setXYZ(i, v.x, v.y, v.z); P.setXYZ(i, side[0] * half[0] + v.x * r, side[1] * half[1] + v.y * r - h / 2, side[2] * half[2] + v.z * r);
  }
  g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- the soft mirror
/** Draws the bottles upside down, small, into a picture that a polished surface at y = 0 reads at the same place of the screen. */
export function mirror(studio, share = 0.5) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, generateMipmaps: false }), size = new THREE.Vector2(); rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; // same colours as the screen, so the same shaders serve for both
  return { texture: rt.texture,
    draw(group) { // every bottle is mirrored about its own foot (userData.floor: the height of the surface it stands on)
      const { renderer, scene, camera } = studio, bg = scene.background; renderer.getDrawingBufferSize(size).multiplyScalar(share).floor(); if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      const hidden = scene.children.filter((o) => o !== group && o.visible); for (const o of hidden) o.visible = false; scene.background = null; const flip = () => { for (const b of group.children) if (b.visible) { b.scale.y *= -1; b.position.y = 2 * (b.userData.floor ?? 0) - b.position.y; } }; flip(); group.updateMatrixWorld(true);
      renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); studio.light.seen.uFine.value = 1; renderer.render(scene, camera); renderer.setRenderTarget(null);
      flip(); group.updateMatrixWorld(true); scene.background = bg; for (const o of hidden) o.visible = true;
    }, dispose: () => rt.dispose() };
}

/** A value that follows its goal without ever going past it, and keeps the speed a finger left it with. rate 18: there in about 300 ms. */
export function spring(value, rate = 18, near = 0.0006) { // near: so close to the goal that nobody can see the rest
  return { value, to: value, v: 0, rate,
    go(to, v = this.v) { this.to = to; this.v = v; }, jump(x) { this.value = this.to = x; this.v = 0; },
    step(dt) {
      const d = this.value - this.to; if (Math.abs(d) < near && Math.abs(this.v) < near * 40) { this.value = this.to; this.v = 0; return false; }
      const k = this.v + this.rate * d, e = Math.exp(-this.rate * dt); this.value = this.to + (d + k * dt) * e; this.v = (this.v - this.rate * k * dt) * e; return true;
    } };
}

/** Puts a bottle in front of everything, in the middle of what the facts panel leaves free, and leaves it `up` of the way there (0 at home, 1 in the hand). */
export function inHand(g, { camera, W, H, top, cover, up, pull, spin, scale, lens = 24, pitch = 0, shift = 0, gap = 26, far }) {
  const { height, width } = g.userData, free = H - cover - top, big = Math.min(free * 0.58 * (height / 13) ** 0.4, free * 0.7, (W - 60) / width * height), q = big / height, near = H / (2 * q * Math.tan(lens * Math.PI / 360)), s = Math.min(1, (far - gap) / near);
  const y = -(top + free / 2 + big / 2 + 6 + pull - H / 2 + shift) / q, sin = Math.sin(pitch), cos = Math.cos(pitch); there.set(0, y * cos - near * sin, -y * sin - near * cos).multiplyScalar(s).add(camera.position);
  g.position.lerp(there, up); g.scale.setScalar(mix(scale, s, up)); g.rotation.set(-pitch * 0.55 * up, mix(g.rotation.y, -14 * Math.PI / 180, up) + spin, 0);
}

/** Draws something once where nobody sees it, so that its pictures and shapes are already on the graphics card when it first appears. */
export function readier(studio) {
  let dead = false; const rt = new THREE.WebGLRenderTarget(4, 4); rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace;
  return { async ready(thing, free) { // free(): whether nothing is moving right now
    const { renderer, camera } = studio, looks = [...renderer.compile(thing, camera)], done = () => looks.every((m) => renderer.properties.get(m).currentProgram?.isReady() ?? true);
    do await new Promise((r) => setTimeout(r, 30)); while (!dead && !(done() && free())); // not compileAsync: it goes on after the shelf is closed, and fails
    if (dead || !thing.parent) return; const was = thing.visible, culled = []; thing.visible = true; thing.traverse((o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    renderer.setRenderTarget(rt); renderer.render(thing, camera); renderer.setRenderTarget(null); for (const o of culled) o.frustumCulled = true; thing.visible = was;
  }, dispose() { dead = true; rt.dispose(); } };
}
