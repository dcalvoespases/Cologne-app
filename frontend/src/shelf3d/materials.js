// @ts-nocheck
// Two materials for everything: glass (one pass, the light is followed through the walls, the liquid and the base) and solid (metal, plastic, paper, print).
import * as THREE from 'three';

const COMMON = /* glsl */ `
uniform mat4 modelMatrix;
varying vec3 vP, vN, vRay;
uniform samplerCube uEnv; uniform vec3 uCard;
// What a ray sees of the studio. blur: 0 for a mirror, 1 for the light of half the room.
vec3 studio(vec3 d, float blur) { return textureLod(uEnv, d, log2(max(blur, .008) * 128.)).rgb; }
vec3 world(vec3 d) { return normalize(mat3(modelMatrix) * d); }
// The lamps stand an arm's length away, so a flat face doesn't see the same light at its top and at its foot.
vec3 near(vec3 d, vec3 p) { return world(d + (p - vec3(0., 6., 0.)) * vec3(.045, .04, .045)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 seenAs(vec3 c) {
  #if defined(TONE_MAPPING)
    c = toneMapping(c);
  #endif
  return linearToOutputTexel(vec4(c, 1.)).rgb + (hash(gl_FragCoord.xy) - .5) / 255.;
}`;
const VERTEX = /* glsl */ `
varying vec3 vP, vN, vRay;
#ifdef SOLID
  attribute vec3 color; attribute vec4 mat; varying vec3 vColor; varying vec4 vMat;
#endif
varying vec2 vUv;
void main() {
  vP = position; vN = normal; vUv = uv;
  #ifdef SOLID
    vColor = color; vMat = mat;
  #endif
  vec4 w = modelMatrix * vec4(position, 1.);
  vec3 ray = isOrthographic ? -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : w.xyz - cameraPosition;
  vRay = transpose(mat3(modelMatrix)) * ray; // everything after this happens in the bottle's own space
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GLASS = /* glsl */ `
${COMMON}
varying vec2 vUv;
uniform vec3 uOut, uOutC, uIn, uInC, uQ;            // half sizes and centres of the outside and of the hollow; uQ: which axes are round
uniform float uRo, uRi, uLevel, uFrost, uDim, uSkin;
uniform vec3 uLiquid, uGlass;                       // light lost per centimetre
uniform vec3 uCoatA, uCoatB; uniform vec4 uCoat;    // painted glass: colour below and above, opacity below and above
uniform vec2 uCoatY;
uniform vec4 uCore;                                 // paint on the wall of the hollow: colour, opacity
uniform vec3 uTube; uniform vec3 uTubeSize;         // radius, opacity, lowest point
uniform vec3 uWall, uShown; uniform int uFine;
#ifdef RELIEF
  uniform sampler2D uRelief; uniform vec3 uReliefSize; // width, height, strength
#endif

// Where a line goes in and out of a box, a cylinder or an egg.
vec2 span(vec3 o, vec3 d, vec3 h) {
  o /= h; d /= h; d += vec3(1e-5) * (step(0., d) * 2. - 1.);
  vec3 a = (-1. - o) / d, b = (1. - o) / d, lo = mix(min(a, b), vec3(-1e4), uQ), hi = mix(max(a, b), vec3(1e4), uQ);
  vec2 s = vec2(max(lo.x, max(lo.y, lo.z)), min(hi.x, min(hi.y, hi.z)));
  if (uQ.x > .5) {
    vec3 e = d * uQ, p = o * uQ; float A = dot(e, e) + 1e-9, B = dot(p, e), D = B * B - A * (dot(p, p) - 1.);
    if (D < 0.) return vec2(1e4, -1e4);
    D = sqrt(D); s = vec2(max(s.x, (-B - D) / A), min(s.y, (D - B) / A));
  }
  return s;
}
// Which way the wall faces there, with its edges rounded by r.
vec3 wall(vec3 p, vec3 h, float r) {
  vec3 n = sign(p) * max(abs(p) - (h - r), 0.) * (1. - uQ) + p * 1e-4;
  if (uQ.x > .5) { vec3 q = p * uQ, g = q / (h * h) + 1e-6; n += normalize(g) * max(r - (1. - length(q / h)) * min(h.x, max(h.z, h.y * uQ.y)), 0.); }
  return normalize(n);
}
vec4 coatAt(float y) { float t = smoothstep(uCoatY.x, uCoatY.y, y); return vec4(mix(uCoatA, uCoatB, t), mix(uCoat.x, uCoat.y, t)); }
float schlick(float c, float f0) { return f0 + (1. - f0) * pow(clamp(1. - c, 0., 1.), 5.); }

// The colour of the glass at one point, and how clearly the wall behind shows through it (a).
vec4 glass(vec3 vp, vec3 V, vec3 N) {
  #ifdef RELIEF
    vec3 an = abs(N); bool side = an.x > an.z;
    vec2 ruv = vec2(side ? -vp.z * sign(N.x) : vp.x * sign(N.z), vp.y) / uReliefSize.xy + vec2(.5, 0.);
    vec3 rt = texture2D(uRelief, ruv).xyz; vec2 rn = (rt.xy * 2. - 1.) * uReliefSize.z * smoothstep(.75, .95, max(an.x, an.z));
    N = normalize(N + (side ? vec3(0., rn.y, -rn.x * sign(N.x)) : vec3(rn.x * sign(N.z), rn.y, 0.)));
  #endif
  float blur = uFrost * .55, facing = max(-dot(V, N), 0.), gloss = schlick(facing, .036);
  vec3 outer = studio(near(reflect(V, N), vp), blur) * gloss * mix(1., .55, uFrost);
  vec4 cf = coatAt(vp.y);
  vec3 through = mix(vec3(1.), cf.rgb, cf.a);
  #ifdef RELIEF
    through *= mix(.74, 1.08, rt.z); // light pools in the high parts
  #endif
  vec3 T = vec3(1.), add = vec3(0.);
  vec3 d = refract(V, N, 1. / 1.5), p = vp; float wet = 0., glassWay = 0.;

  vec3 o = vp - uInC; vec2 s = span(o, d, uIn);
  if (s.x < s.y && s.x > -.02) { // the light reaches the hollow
    vec3 a = o + d * s.x, na = wall(a, uIn, uRi); glassWay = s.x;
    na = normalize(na - d * dot(na, d) * (1. - smoothstep(0., uRi * .6, s.y - s.x))); // near its outline the hollow curves away from the eye
    float ya = a.y + uInC.y, soft = max(fwidth(vp.y), .012), under = smoothstep(-soft, soft, uLevel - ya), ior = mix(1., 1.36, under);
    vec3 d2 = refract(d, na, 1.5 / ior);
    add += studio(near(reflect(V, na), vp), blur + .02) * schlick(max(-dot(d, na), 0.), mix(.04, .003, under)) * .8;
    if (dot(d2, d2) < .5) { d = reflect(d, na); p = a + uInC; } // the wall of the hollow acts as a mirror
    else {
      float way = span(a + d2 * .001, d2, uIn).y; vec3 b = a + d2 * way; float yb = b.y + uInC.y;
      wet = way * clamp((uLevel - min(ya, yb)) / max(abs(yb - ya), .02), 0., 1.);
      // the skin of the liquid: a thin bright line on the front wall, and its flat top when seen from above
      float line = 1. - smoothstep(.015, .035 + soft, abs(ya - uLevel + .02));
      add += line * uSkin * uCard * .3;
      if (ya > uLevel && yb < uLevel) add += studio(world(reflect(d2, vec3(0., 1., 0.))), .05) * schlick(abs(d2.y), .03) * .8;
      // the dip tube
      vec2 fl = d2.xz, at = a.xz + uInC.xz; float k = -dot(at, fl) / max(dot(fl, fl), 1e-4), e = length(at + fl * k) / uTubeSize.x;
      float ty = ya + d2.y * k, fw = clamp(soft / uTubeSize.x, .02, .6);
      float tube = (1. - smoothstep(1. - fw, 1. + fw, e)) * uTubeSize.y * step(0., k) * step(k, way) * smoothstep(uTubeSize.z - .02, uTubeSize.z + .02, ty);
      vec3 before = exp(-uLiquid * wet * clamp(k / max(way, .01), 0., 1.)); float solid = step(.95, uTubeSize.y);
      add += tube * before * uTube * mix(.10 + .42 * pow(e, 5.), .55, solid) * mix(uCard, studio(world(vec3(e, 0., 1.)), .5), solid);
      add = add + uCore.rgb * uCore.a * studio(world(na), .8) * .8; T *= 1. - uCore.a;
      T *= 1. - tube * mix(.12 + .5 * pow(e, 5.), 1., solid);
      vec3 nb = -wall(b, uIn, uRi); float iob = mix(1., 1.36, smoothstep(-soft, soft, uLevel - yb));
      vec3 d3 = refract(d2, nb, iob / 1.5); if (dot(d3, d3) < .5) d3 = reflect(d2, nb);
      d = d3; p = b + uInC;
    }
  }
  // Out of the back, the sides or the heavy base, bouncing inside while the glass acts as a mirror.
  vec3 leave = d; float down = 0.;
  for (int i = 0; i < BOUNCES; i++) {
    vec3 q = p - uOutC; float t = max(span(q + d * .002, d, uOut).y, 0.); q += d * t; glassWay += t;
    vec3 n = -wall(q, uOut, uRo); leave = refract(d, n, 1.5); down = max(n.y, 0.); p = q + uOutC;
    if (dot(leave, leave) > .5) break;
    d = reflect(d, n); leave = d; T *= down > .9 ? .6 : .85; // it stands on something: the foot gives back less light
  }
  vec4 cb = coatAt(mix(p.y, vp.y, .5));
  T *= exp(-uLiquid * wet - uGlass * glassWay) * mix(vec3(1.), cb.rgb, cb.a);
  float seen = smoothstep(.80, .985, dot(leave, V)) * (1. - uFrost) * (1. - .8 * down); // 1: the wall behind is seen as through a window
  float glow = clamp(wet * .5, 0., 1.) * .8; // behind the liquid there is a reflector card, brighter near the bottom
  vec2 cp = vec2(p.x / uOut.x, p.y / uOut.y * .5);
  vec3 card = uCard * (.42 + .95 * exp(-dot(cp - vec2(0., .22), cp - vec2(0., .22)) * vec2(1.5, 3.2).y));
  vec3 behind = mix(mix(studio(world(leave), blur + .015), uWall, seen), card, glow * mix(.25, 1., smoothstep(.35, .97, dot(leave, V))));
  vec3 paint = cf.rgb * cf.a * uCoat.z * studio(world(N), .8);
  vec3 milk = uFrost * mix(vec3(.45, .55, .56), vec3(1.), smoothstep(.0, .6, facing)) * (studio(world(N), .8) * .34 + uCard * .17) * (.55 + .45 * T);
  float in1 = 1. - gloss;
  return vec4(outer + paint + milk + through * in1 * mix(1., .5, uFrost) * (add + T * behind), seen * (1. - glow) * dot(T * through, vec3(.3333)) * in1);
}
void main() {
  vec4 c = vec4(0.); vec3 out3 = vec3(0.);
  vec3 px = dFdx(vP), py = dFdy(vP), rx = dFdx(vRay), ry = dFdy(vRay), nx = dFdx(vN), ny = dFdy(vN);
  for (int i = 0; i < 4; i++) {
    if (i >= uFine) break;
    vec2 j = uFine == 1 ? vec2(0.) : vec2(i == 0 ? -.125 : i == 1 ? .375 : i == 2 ? -.375 : .125, i == 0 ? -.375 : i == 1 ? -.125 : i == 2 ? .125 : .375);
    vec4 g = glass(vP + px * j.x + py * j.y, normalize(vRay + rx * j.x + ry * j.y), normalize(vN + nx * j.x + ny * j.y));
    out3 += seenAs(g.rgb * uDim); c.a += g.a;
  }
  out3 /= float(uFine); float clear = c.a / float(uFine);
  gl_FragColor = vec4(max(out3 - clear * uShown, 0.), 1. - clear);
}`;

const SOLID = /* glsl */ `
${COMMON}
varying vec3 vColor; varying vec4 vMat; varying vec2 vUv;
uniform float uDim;
#ifdef MAP
  uniform sampler2D uMap; uniform vec4 uInk; uniform vec3 uShown; // uInk: metal, rough, brush of the print, and 1 if it may turn white
#endif
#ifdef RELIEF
  uniform sampler2D uRelief; uniform vec3 uReliefSize;
#endif
float strands(float x, float row) { return mix(hash(vec2(floor(x), row)), hash(vec2(floor(x) + 1., row)), smoothstep(0., 1., fract(x))); }
float grains(vec3 q) {
  vec3 i = floor(q), f = fract(q); f *= f * (3. - 2. * f); vec4 a, b; // the eight corners around the point
  for (int k = 0; k < 4; k++) { vec2 c = i.xy + vec2(k == 1 || k == 3, k > 1); a[k] = hash(c + i.z * 17.); b[k] = hash(c + i.z * 17. + 17.); }
  a = mix(a, b, f.z); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
}
void main() {
  vec3 V = normalize(vRay), N = normalize(vN), col = vColor; float metal = vMat.x, rough = vMat.y, brush = vMat.z, ao = vMat.w, alpha = 1.;
  #ifdef MAP
    vec4 tx = texture2D(uMap, vUv); alpha = tx.a; if (alpha < .01) discard;
    col = tx.rgb / max(alpha, .01); col = mix(col / 12.92, pow((col + .055) / 1.055, vec3(2.4)), step(.04045, col)); metal = uInk.x; rough = uInk.y; brush = uInk.z; ao = 1.;
    col = mix(col, vec3(.86), uInk.w * step(dot(uShown, vec3(.3, .59, .11)), .45)); // black letters on clear glass would vanish on a dark wall
  #endif
  #ifdef RELIEF
    vec2 ruv = vec2(vP.x * sign(N.z), vP.y) / uReliefSize.xy + vec2(.5, 0.);
    vec2 rn = (texture2D(uRelief, ruv).xy * 2. - 1.) * uReliefSize.z * smoothstep(.8, .97, abs(N.z));
    N = normalize(N + vec3(rn.x * sign(N.z), rn.y, 0.));
  #endif
  #ifndef MAP
    if (rough > .7) col *= .9 + .2 * grains(vP * 13.); // stone isn't perfectly even
    if (brush < 0.) { // wood: long grain
      float a = vP.x * 3.1 + vP.z * 2.3 + sin(vP.y * .9) * .5;
      col *= .62 + .51 * strands(a * 6., 1.) + .34 * strands(a * 17., 2.); brush = 0.;
    }
  #endif
  if (brush > 0.) { // turned or brushed metal: fine lines, and highlights drawn out across them
    float f = vP.y * 46., fade = 1. - smoothstep(.25, .9, fwidth(f)), g = strands(f, 3.);
    N = normalize(N + vec3(0., (g - .5) * .22 * brush * fade, 0.)); col *= 1. + (g - .5) * .12 * brush * fade;
  }
  float facing = max(-dot(V, N), 0.);
  vec3 F0 = mix(vec3(.034), col, metal), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - facing, 5.);
  vec3 R = near(reflect(V, N), vP), spec = studio(R, rough * rough * 1.3 + .01);
  if (brush > 0.) { vec3 u = vec3(0., brush * .45, 0.); float b = rough * rough * 1.3 + .1; spec = spec * .3 + .35 * (studio(normalize(R + u), b) + studio(normalize(R - u), b)); }
  spec *= F; vec3 lamp = studio(world(N), .9) * .62 + uCard * .07;
  #ifdef MAP
    lamp = mix(lamp, vec3(.95), .72); // print has to be read, also where the light is poor
  #endif
  vec3 diff = col * (1. - metal) * lamp;
  vec3 c = (spec * mix(ao, 1., .3) + diff * ao) * uDim;
  #ifdef MAP
    float fill = .55; // a metal label has to be read
  #else
    float fill = .15;
  #endif
  c += col * metal * uCard * fill * (.6 + .4 * N.y + .4 * smoothstep(0., 12., vP.y)) * uDim; // the room itself, so metal never goes quite dark
  gl_FragColor = vec4(seenAs(c) * alpha, alpha);
}`;

// Every mesh takes the light of the scene it is in, so one bottle works in any studio. bottle.userData.light (studio.wallLight) comes first.
function useSceneLight(renderer, scene, camera, geometry, material) {
  const l = this.parent?.userData.light ?? scene.userData.light, u = material.uniforms, dim = this.parent?.userData.dim ?? 1;
  if (l && u.uEnv !== l.uEnv) { Object.assign(u, l); material.uniformsNeedUpdate = true; }
  if (u.uDim.value !== dim) { u.uDim.value = dim; material.uniformsNeedUpdate = true; }
}
export function lit(mesh) { mesh.onBeforeRender = useSceneLight; return mesh; }

const lightSlots = () => ({ uEnv: { value: null }, uWall: v3([1, 1, 1]), uCard: v3([1, 1, 1]), uShown: v3([1, 1, 1]), uFine: { value: 1 } });
const v3 = (a) => ({ value: new THREE.Vector3(...a) });
const lin = (c) => { const k = new THREE.Color(c); return new THREE.Vector3(k.r, k.g, k.b); };
/** Light lost per cm so that `cm` centimetres of it look like this colour. */
export const lost = (color, cm) => { const c = lin(color); return new THREE.Vector3(...c.toArray().map((x) => -Math.log(Math.max(x, 0.002)) / cm)); };

export function glassMaterial(b, { hero = false } = {}) {
  const c = b.coat ?? {};
  return new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true, vertexShader: VERTEX, fragmentShader: GLASS, defines: { BOUNCES: hero ? 4 : 2, ...(b.relief ? { RELIEF: '' } : {}) },
    uniforms: { ...lightSlots(), uOut: v3(b.out), uOutC: v3([0, b.outY, 0]), uIn: v3(b.in), uInC: v3([0, b.inY, 0]), uQ: v3(b.q), uRo: { value: b.ro }, uRi: { value: b.ri },
      uLevel: { value: b.level }, uFrost: { value: b.frost ?? 0 }, uDim: { value: 1 }, uSkin: { value: 1 }, uCore: { value: new THREE.Vector4(...lin(b.core ?? '#000').toArray(), b.core ? 1 : 0) }, uLiquid: { value: b.liquid }, uGlass: { value: b.glass },
      uCoatA: { value: lin(c.low ?? '#fff') }, uCoatB: { value: lin(c.high ?? '#fff') }, uCoat: { value: new THREE.Vector4(c.a ?? 0, c.b ?? 0, c.body ?? 0.35, 0) }, uCoatY: { value: new THREE.Vector2(c.from ?? 0, c.to ?? 1) },
      uTube: { value: lin(b.tube?.color ?? '#e9eef0') }, uTubeSize: v3([b.tube?.r ?? 0.14, b.tube?.a ?? 0.5, b.tube?.y ?? b.inY - b.in[1] + 0.3]),
      ...(b.relief ? { uRelief: { value: b.relief.map }, uReliefSize: v3([b.relief.w, b.relief.h, b.relief.k]) } : {}) },
  });
}
let plain = null;
export function forgetPlain() { plain?.dispose(); plain = null; }
/** Solid parts share one material; a print or a relief gets its own. */
export function solidMaterial({ map = null, ink = [0, 0.4, 0], flips = false, relief = null } = {}) {
  if (!map && !relief && plain) return plain;
  const m = new THREE.ShaderMaterial({
    transparent: !!map, premultipliedAlpha: true, depthWrite: !map, vertexShader: VERTEX, fragmentShader: SOLID, defines: { SOLID: '', ...(map ? { MAP: '' } : {}), ...(relief ? { RELIEF: '' } : {}) },
    uniforms: { ...lightSlots(), uDim: { value: 1 }, ...(map ? { uMap: { value: map }, uInk: { value: new THREE.Vector4(...ink, flips ? 1 : 0) } } : {}), ...(relief ? { uRelief: { value: relief.map }, uReliefSize: v3([relief.w, relief.h, relief.k]) } : {}) },
  });
  if (!map && !relief) plain = m; return m;
}
