// @ts-nocheck
// Shelf 9, "The row": one line of large bottles on a thick rail that runs away from you. The room takes the tone of the one in front.
// The same rail can fold into rows seen from above (`fold`), which the app doesn't use: its shelf already shows them all.
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { makeBottle, setDim, setLeft, disposeBottle } from './bottles.js';
import { SEASON_TONES } from '@/lib/theme';
import { lch, toLch, mix, smooth, toneChanger, mirror, slab, spring, castFrom, inHand, readier, SET_GLSL, shadowGlsl, shadowUniforms } from './set79.js';

const rad = Math.PI / 180, SLOT = 13.5, WIDE = 11, THICK = 5.4, ACROSS = 3, NEAR = 7, FOV = 24, half = (fov) => Math.tan(fov / 2 * rad), TAN = half(FOV);
// phi: how far the rail turns away from a straight line into the distance. pitch: how far the camera looks down. px: screen pixels per cm at the front bottle.
export const LOOK = { phi: 20, pitch: 15, px: 27.5, x: 0.32, foot: 0.755, front: -16, rest: -20, gloss: 1, allPitch: 30, allGap: 43, allFov: 8, allTall: 14, allCast: [0.24, 0.13], lamp: [-0.8, 1, -0.42] };

// The room is the season's colour. Each bottle only makes it lighter or deeper, by these [lightness, strength, hue]:
// dark bottles stand on lighter tones, clear ones on deep tones.
const TONES = {
  gio: [0.42, 0.055, 205], khamrah: [0.37, 0.095, 40], million: [0.76, 0.14, 82], santal: [0.70, 0.045, 85], tobacco: [0.63, 0.095, 62], cdni: [0.70, 0.022, 95],
  aventus: [0.43, 0.05, 160], terre: [0.63, 0.15, 48], homme: [0.68, 0.115, 72], invictus: [0.45, 0.045, 285], ninepm: [0.515, 0.16, 33], saphir: [0.39, 0.06, 165],
};
export function toneOf(b, season) {
  const [, c, h] = toLch(SEASON_TONES[season]);
  return lch(toLch(own(b))[0], c, h);
}
function own(b) {
  if (TONES[b.like]) return lch(...TONES[b.like]);
  const [l, c, h] = toLch(b.color), pick = [...b.id].reduce((n, x) => n + x.charCodeAt(0), 0) % 4;
  if (c < 0.03) return l > 0.6 ? lch(0.42, 0.05, [235, 165, 20, 285][pick]) : lch(0.71, 0.05, [60, 25, 100, 250][pick]);
  if (l < 0.44) return lch(0.71, Math.min(Math.max(c * 1.1, 0.06), 0.09), h);
  return h > 58 && h < 125 ? lch(0.45, 0.09, 58) : lch(0.42, Math.min(Math.max(c, 0.06), 0.115), h); // deep yellow turns to mud: it becomes amber
}

const RAIL = /* glsl */ `
varying vec3 vW, vN; uniform vec3 uTone, uEye, uLamp; uniform float uTop, uMirror, uDark; uniform sampler2D uSeen; uniform vec2 uScreen;
${SET_GLSL}${shadowGlsl(NEAR)}
void main() {
  vec3 N = normalize(vN), V = normalize(vW - uEye), R = reflect(V, N); float up = clamp(N.y, 0., 1.), lamp = max(dot(N, uLamp), 0.) / uLamp.y;
  vec3 sh = mix(vec3(1.), shaded(vW.xz, 0.), smoothstep(.55, .95, N.y));
  vec3 c = uTone * (.42 + .10 * up + .68 * lamp * sh);
  float low = smoothstep(-${THICK.toFixed(1)}, -.4, vW.y); c *= mix(.80, 1., low);            // the side darkens towards the ground
  c *= mix(mix(.76, 1., uMirror), 1., smoothstep(.2, .6, N.y));                               // in the rows its face carries the names in white
  float F = .045 + .955 * pow(1. - max(-dot(V, N), 0.), 5.);
  vec3 seen = studio(R, .10);
  if (up > .9 && uMirror > 0.) {                                                                // polished top: the bottles, softly
    vec2 at = gl_FragCoord.xy / uScreen; vec4 m = vec4(0.); float far = 0.;
    for (int i = 0; i < ${NEAR}; i++) { vec2 cs = uBox[i].zw, d = vW.xz - uBox[i].xy; if (uBulk[i].w > 0.) far = max(far, exp(-max(box(mat2(cs.x, cs.y, -cs.y, cs.x) * d, uBulk[i].xy), 0.) * .16)); }
    float r = mix(9., 1., far); 
    for (int i = 0; i < 9; i++) { float a = float(i) * 2.4 + hash(gl_FragCoord.xy) * 6.28, l = sqrt((float(i) + .5) / 9.) * r; m += texture2D(uSeen, at + vec2(cos(a), sin(a) * 1.8) * l / uScreen); }
    m /= 9.; vec3 k = m.rgb / max(m.a, .001); k = mix(k / 12.92, pow((k + .055) / 1.055, vec3(2.4)), step(.04045, k));
    seen = mix(seen, k, m.a * far); F = mix(F, min(F * 1.5 + .05, .6), m.a * far);
  }
  c = mix(c, seen, F * uMirror * .5 * mix(1., .75, float(up < .9))) * mix(vec3(1.), sh, .4);
  gl_FragColor = show(c * uDark);
}`;
const GROUND = /* glsl */ `
varying vec3 vW; uniform vec3 uTone; uniform float uDark; uniform vec4 uRail, uRailBulk;
uniform vec2 uCast;
${SET_GLSL}
void main() {
  vec2 cs = uRail.zw, d = vW.xz - uRail.xy; mat2 turn = mat2(cs.x, cs.y, -cs.y, cs.x); vec2 q = turn * d, s = turn * uCast; float tall = uRailBulk.z, most = 0.;
  for (int j = 0; j < 6; j++) { float k = float(j) / 5., w = .2 + k * tall * .5; most = max(most, 1. - smoothstep(-w, w, box(q - s * k * tall, uRailBulk.xy))); }
  float near = max(box(q, uRailBulk.xy), 0.);
  vec3 m = vec3(1. - most * .5) * (1. - .34 * exp(-near * .9) - .16 * exp(-near * .2));
  gl_FragColor = show(uTone * m * uDark);
}`;
const PLACE = 'varying vec3 vW, vN; uniform float uLong; void main(){ vec4 w = modelMatrix * vec4(position + vec3(sign(position.x) * uLong, 0., 0.), 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }';

const CSS = `.s9{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:"Familjen Grotesk",system-ui,sans-serif}
.s9 .glass{position:absolute;inset:0;width:100%;height:100%;display:block}
.s9 .name{position:absolute;left:20px;right:20px;margin:0;pointer-events:none;font-weight:700;font-size:44px;line-height:42px;letter-spacing:-.035em;text-wrap:balance}
.s9 .name small{display:block;font-weight:500;font-size:16px;line-height:22px;letter-spacing:0;margin-top:8px}
.s9 .tag{position:absolute;left:0;top:0;width:var(--w);margin-left:calc(var(--w) / -2);overflow-wrap:anywhere;pointer-events:none;color:#fff;font-weight:500;font-size:15px;line-height:17px;letter-spacing:-.01em;text-align:center;text-wrap:balance;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;will-change:transform}
.s9 .band{position:absolute;left:0;right:0;pointer-events:none;background:var(--tone);opacity:0}.s9 .band.a{top:0}.s9 .band.a::after{content:"";position:absolute;left:0;right:0;top:100%;height:14px;background:linear-gradient(var(--tone),transparent)}.s9 .band.b{bottom:0}`;
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

/** join: the row is drawn in the picture of another shelf (shelf-21.js): { studio, free(): nobody is touching anything, air(bottle, i): a bottle that is still flying }. */
export async function mount(el, host, join) {
  const root = document.createElement('div'); root.className = 's9'; root.innerHTML = `<style>${CSS}</style><div class="glass" aria-hidden="true"></div><div class="tags" aria-hidden="true"></div><div class="band a"></div><div class="band b"></div><h2 class="name" aria-hidden="true"></h2>`; el.append(root);
  const canvas = root.querySelector('.glass'), title = root.querySelector('.name'), tags = root.querySelector('.tags'), bands = root.querySelectorAll('.band');
  let { bottles, insets, season } = host, W = 1, H = 1;
  const tones = new Map(), studio = createStudio(canvas, { background: '#000', backdrop: '#888', fov: 24, shadows: false, on: join.studio }), { scene, camera } = studio;
  const setTone = toneChanger(studio), glassy = mirror(studio, 0.5), first = readier(studio), line = new THREE.Group(), set = new THREE.Group(); scene.add(set, line);
  // What moves. at: which bottle is in front. fold: 0 the line, 1 the rows. scroll: first row in view. hand: 1 when a bottle is out. arrive: 1 to 0 when a new one lands.
  const at = spring(0), fold = spring(0, 15), scroll = spring(0), hand = spring(0, 16), spin = spring(0, 14, 0.002), pull = spring(0, 18, 0.2), arrive = spring(0, 13), all = [at, fold, scroll, hand, spin, pull, arrive];
  let held = null, gone = false, cover = 0, fresh = null, found = null, going = false, finger = null, shown = '', toned = '';

  // ---- things
  const shared = { uTone: { value: new THREE.Color() }, uEye: { value: camera.position }, uLamp: { value: new THREE.Vector3() }, uEnv: studio.light.seen.uEnv, uMirror: { value: 1 }, uDark: { value: 1 }, uSeen: { value: glassy.texture }, uScreen: { value: new THREE.Vector2() }, uCast: { value: new THREE.Vector2() }, uSoft: { value: 0.42 } };
  const lamp = shared.uLamp.value.set(...LOOK.lamp).normalize(); shared.uCast.value.set(-lamp.x / lamp.y, -lamp.z / lamp.y);
  const made = new Map(), names = new Map(); let rails = [];
  const bottleOf = (b) => { let g = made.get(b.id); if (!g) { g = makeBottle(b, { left: b.left ?? 0.8 }); g.visible = false; line.add(g); made.set(b.id, g); } return g; };
  // One long rail while the bottles stand in line; lengths of three, cut from it, for the rows of "See all".
  const barShape = slab(0.86, THICK, WIDE, 0.42), groundShape = new THREE.PlaneGeometry(60, WIDE + 60).rotateX(-Math.PI / 2);
  function rail(first, m, whole) {
    const u = shadowUniforms(NEAR), uLong = { value: m * SLOT / 2 - 0.43 - (whole ? 0 : 0.05) };
    const bar = new THREE.Mesh(barShape, new THREE.ShaderMaterial({ vertexShader: PLACE, fragmentShader: RAIL, uniforms: { ...shared, ...u, uLong } }));
    const ground = new THREE.Mesh(groundShape, new THREE.ShaderMaterial({ vertexShader: PLACE, fragmentShader: GROUND, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation,
      uniforms: { ...shared, uLong, uRail: { value: new THREE.Vector4() }, uRailBulk: { value: new THREE.Vector4(m * SLOT / 2, WIDE / 2, THICK, 1) } } }));
    ground.position.y = -THICK; ground.renderOrder = -5; bar.frustumCulled = ground.frustumCulled = false; const pair = new THREE.Group(); pair.add(bar, ground); set.add(pair);
    return { first, m, u, bar, ground, pair, row: first / ACROSS };
  }
  function build() {
    for (const r of rails) { r.bar.material.dispose(); r.ground.material.dispose(); } set.clear(); rails = [];
    rails.push(rail(0, Math.max(bottles.length, 1), true)); for (let i = 0; i < bottles.length; i += ACROSS) rails.push(rail(i, Math.min(ACROSS, bottles.length - i)));
    const keep = new Set(bottles.map((b) => b.id));
    for (const [id, g] of made) if (!keep.has(id)) { line.remove(g); disposeBottle(g); made.delete(id); }
    for (const [id, t] of names) if (!keep.has(id)) { t.remove(); names.delete(id); }
    for (const b of bottles) { tones.set(b.id, toneOf(b, season)); let t = names.get(b.id); if (!t) { t = document.createElement('div'); t.className = 'tag'; t.style.display = 'none'; tags.append(t); names.set(b.id, t); } t.textContent = b.name; t.style.fontSize = b.name.length > 24 || /\S{14}/.test(b.name) ? '14px' : ''; }
    frames.clear(); shown = '';
  }

  // ---- where everything is
  const view = { X: 0, Y: 0, px: 1, pitch: 0 }, tone = new THREE.Color(), ink = new THREE.Color(), frames = new Map(), home = new THREE.Vector3();
  // How big the front bottle is drawn: small bottles a little bigger than life, and never so big that the ones behind run into its name.
  function frameOf(i) {
    const b = bottles[i]; if (!b) return { px: LOOK.px * H / 915, x: W * 0.41 }; let fr = frames.get(b.id); if (fr) return fr;
    title.replaceChildren(...wordsOf(b)); const below = insets.top + 14 + title.offsetHeight + 22, S = H / 915, foot = H * LOOK.foot, sin = Math.sin(LOOK.pitch * rad), cos = Math.cos(LOOK.pitch * rad), tall = (j) => bottleOf(bottles[j]).userData;
    let px = LOOK.px * S * (13 / tall(i).height) ** 0.55; shown = '';
    for (let j = i; j < Math.min(i + 4, bottles.length); j++) { const deep = (j - i) * SLOT * Math.cos(LOOK.phi * rad), k = 1 / (1 + (deep * cos - tall(j).height * sin) / (H / (2 * px * TAN))); px = Math.min(px, (foot - below) / ((deep * sin + tall(j).height * cos) * k)); }
    px = Math.min(px, (W - 28) / (tall(i).width + 1.4)); fr = { px, x: Math.max(W * (i === bottles.length - 1 ? 0.41 : LOOK.x), (tall(i).width / 2 * 0.96 + tall(i).depth / 2 * 0.28) * px * 1.05 + 20) }; frames.set(b.id, fr); return fr;
  }
  const rows = () => Math.ceil(bottles.length / ACROSS), allPx = () => Math.min(W / 48.5, H / 68), tagW = () => Math.min(Math.round(SLOT * allPx() - 7), 126), allTop = () => insets.top + 14 + LOOK.allTall * allPx() * Math.cos(LOOK.allPitch * rad);
  /** In the rows: where the ground under a height of the screen is, in cm towards the eye from the first row in view. */
  function groundAt(y, plane = 0) {
    const p = LOOK.allPitch * rad, s = Math.sin(p), c = Math.cos(p), px = allPx(), D = H / (2 * px * half(LOOK.allFov)), up = (allTop() - H / 2) / px, v = (H / 2 - y) / (H / 2) * half(LOOK.allFov), cy = D * s + up * c, cz = D * c - up * s;
    return cz + (cy - plane) / (s - v * c) * (-c - v * s);
  }
  function limits() { const most = rows() - 1 - (groundAt(H - insets.bottom - 78, -THICK) - WIDE / 2) / LOOK.allGap; return most < 0 ? [most * 0.45, most * 0.45] : [0, most]; }
  const scrollTo = (i) => clamp(Math.floor(i / ACROSS) - 1, ...limits());

  function apply() {
    const f = clamp(fold.value, 0, 1), up = clamp(hand.value, 0, 1), n = Math.max(bottles.length, 1);
    const i0 = clamp(Math.floor(at.value), 0, n - 1), i1 = Math.min(i0 + 1, n - 1), k = clamp(at.value - i0, 0, 1), fa = frameOf(i0), fb = frameOf(i1), nobody = lch(0.72, 0.03, 80);
    const px = Math.exp(mix(Math.log(mix(fa.px, fb.px, k)), Math.log(allPx()), f)); view.px = px; view.pitch = mix(LOOK.pitch, LOOK.allPitch, f) * rad; view.X = mix(mix(fa.x, fb.x, k), W / 2, f); view.Y = mix(H * LOOK.foot, allTop(), f);
    const lens = mix(FOV, LOOK.allFov, f), tan = half(lens), D = H / (2 * px * tan), sin = Math.sin(view.pitch), cos = Math.cos(view.pitch), rise = (view.Y - H / 2) / px;
    camera.position.set(-(view.X - W / 2) / px, D * sin + rise * cos, D * cos - rise * sin); camera.rotation.set(-view.pitch, 0, 0); camera.fov = lens; camera.near = Math.max(D - 200, D * 0.22); camera.far = D + 300; camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    // the tone
    tone.copy(tones.get(bottles[i0]?.id) ?? nobody).lerp(tones.get(bottles[i1]?.id) ?? nobody, smooth(0.15, 0.85, k)); ink.copy(tone); tone.multiplyScalar(mix(1, 0.62, up));
    scene.background.copy(tone); shared.uTone.value.copy(tone); const same = tone.getHex(); if (same !== toned) { toned = same; setTone(tone, 'day'); }

    shared.uCast.value.set(mix(-lamp.x / lamp.y * 0.45, LOOK.allCast[0], f), mix(-lamp.z / lamp.y * 0.45, LOOK.allCast[1], f)); shared.uSoft.value = 0.42; // in the rows the lamp hangs above them: long shadows would look like low sun

    // the rail and the bottles on it
    const dir = [Math.sin(LOOK.phi * rad), -Math.cos(LOOK.phi * rad)], turn = mix((90 - LOOK.phi) * rad, 0, f), here = bottles.map((b) => made.get(b.id));
    for (const r of rails) {
      const mid = (r.m - 1) / 2, a = (r.first + mid - at.value) * SLOT, x = mix(dir[0] * a, (mid - (ACROSS - 1) / 2) * SLOT, f), z = mix(dir[1] * a, (r.row - scroll.value) * LOOK.allGap, f), whole = r === rails[0];
      r.pair.position.set(x, 0, z); r.pair.rotation.y = turn; r.ground.material.uniforms.uRail.value.set(x, z, Math.cos(turn), Math.sin(turn));
      const inRows = Math.abs(r.row - scroll.value - 2) < 3.6; r.pair.visible = whole ? f < 0.001 : f >= 0.001 && inRows;
      if (whole) continue;
      for (let j = 0; j < r.m; j++) {
        const i = r.first + j, u = i - at.value, id = bottles[i].id, near = f > 0.001 ? inRows : u > -1.6 && u < 5.6;
        if (!near && id !== held) { if (here[i]) here[i].visible = false; names.get(id).style.display = 'none'; continue; }
        const b = here[i] ??= bottleOf(bottles[i]); b.visible = true;
        const o = (j - mid) * SLOT + (Math.min(u, 0) * 10 + smooth(0.2, 1, u) * up * SLOT) * (1 - f); b.position.set(x + Math.cos(turn) * o, id === fresh ? arrive.value * 5 : 0, z - Math.sin(turn) * o); b.scale.setScalar(mix(1, Math.min(1, LOOK.allTall / b.userData.height), f));
        b.rotation.set(0, mix(mix(LOOK.front, LOOK.rest, smooth(0, 1, Math.abs(u))) * rad, -12 * rad, f), 0);
        const no = found && !found.has(id); setDim(b, (no ? 0.35 : 1) * mix(1, 0.42, id === held ? 0 : up)); b.userData.near = join.air(b, i);
        label(names.get(id), b, r, f * (1 - up), no);
      }
    }
    for (const r of rails) if (r.pair.visible) { const from = r === rails[0] ? Math.max(i0 - 1, 0) : r.first; for (let j = 0; j < NEAR; j++) { const b = r !== rails[0] && j >= r.m ? null : here[from + j]; castFrom(r.u, j, b, (b && b.userData.id === held ? 1 - smooth(0, 0.5, up) : 1) * (b?.userData.near ?? 1)); } }

    // the one in the hand: in front of everything, in the middle of what the facts leave free
    const g = held && made.get(held);
    if (g && up > 0) {
      inHand(g, { camera, W, H, top: insets.top, cover, up, pull: pull.value, spin: spin.value, scale: g.scale.x, lens, pitch: view.pitch, gap: mix(26, 150, f), far: D });
    }
    shared.uMirror.value = LOOK.gloss * (1 - f);
    studio.renderer.getDrawingBufferSize(shared.uScreen.value); if (f < 0.999) glassy.draw(line);
    words(i0, i1, k, f, up);
  }

  // ---- words
  function wordsOf(b) { const s = document.createElement('small'); s.textContent = [...new Set([b.brand, b.line])].filter(Boolean).join(', '); return [b.name, s]; }
  function label(t, b, r, seen, no) {
    if (seen < 0.6) { t.style.display = 'none'; return; }
    const p = studio.project(home.set(b.position.x, -THICK * 0.5, r.pair.position.z + WIDE / 2)); t.style.display = ''; t.style.opacity = smooth(0.6, 1, seen) * (no ? 0.4 : 1);
    t.style.transform = `translate(${clamp(p.x, 16 + tagW() / 2, W - 16 - tagW() / 2).toFixed(1)}px,${p.y.toFixed(1)}px) translateY(-50%)`;
  }
  function words(i0, i1, k, f, up) {
    const b = bottles[k > 0.5 ? i1 : i0], [l, c, h] = toLch(ink), dark = l < 0.575, key = [b?.id, Math.round(l * 25), f > 0.5].join();
    title.style.top = insets.top + 14 + 'px'; title.style.opacity = (1 - smooth(0, 0.35, f)) * (1 - smooth(0, 0.4, up)) * smooth(0.1, 0.4, Math.abs(k - 0.5));
    root.style.setProperty('--tone', '#' + tone.getHexString()); bands[0].style.height = insets.top - 8 + 'px'; bands[1].style.height = insets.bottom + 'px'; for (const x of bands) x.style.opacity = smooth(0.5, 1, f);
    if (key === shown) return; shown = key;
    const on = '#' + (dark ? lch(0.95, Math.min(c, 0.04), h) : lch(0.23, Math.min(c, 0.05), h)).getHexString();
    title.style.color = on;
    title.replaceChildren(...(b ? wordsOf(b) : [])); host.tone?.(dark ? 'dark' : 'light');
  }

  // ---- moving
  function tick(dt) { let more = false; for (const s of all) more = s.step(dt) || more; if (gone && hand.value < 0.004) { held = null; gone = false; } apply(); if (!more && !finger) going = false; return going; }
  const run = () => { if (host.reduced || studio.asleep) for (const s of all) s.jump(s.to); if (!going && !studio.asleep) { going = true; studio.onFrame(tick); } };
  const index = (id) => bottles.findIndex((b) => b.id === id), front = () => clamp(Math.round(at.to), 0, Math.max(bottles.length - 1, 0));
  function goTo(i) { if (Math.abs(i - at.value) > 4) at.jump(i - Math.sign(i - at.value) * 3); at.go(i, 0); }
  function toLine(i = front()) { if (fold.value > 0.9) at.jump(i); else goTo(i); fold.go(0); run(); }
  function take(id, px) { if (held === id && !gone) { cover = px || cover; return run(); } held = id; gone = false; cover = px || 250; spin.jump(0); pull.jump(0); hand.go(1); if (fold.to < 0.5) goTo(index(id)); run(); }
  function putBack() { if (!held) return; gone = true; hand.go(0); pull.go(0); spin.go(Math.round(spin.value / (2 * Math.PI)) * 2 * Math.PI, 0); run(); }
  const open = (id) => { if (held && !gone) return; take(id, host.open(id)); };
  const shut = () => { putBack(); host.close(); };

  // ---- the finger
  const touches = new Map();
  const step = () => { const px = frameOf(front()).px; return [SLOT * Math.sin(LOOK.phi * rad) * px * 1.15, SLOT * Math.cos(LOOK.phi * rad) * Math.sin(LOOK.pitch * rad) * px * 1.15]; };
  function down(e) {
    if (!bottles.length || e.pointerType === 'touch' && (e.clientX < 16 || e.clientX > innerWidth - 16) || touches.size) return; canvas.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, e);
    if (touches.size === 2) { const [a, b] = touches.values(); finger = { pinch: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), fold: fold.value }; if (fold.value < 0.5) scroll.jump(scrollTo(front())); return; }
    const r = canvas.getBoundingClientRect(); finger = { x: e.clientX, y: e.clientY, top: r.top, t: performance.now(), at: at.value, scroll: scroll.value, spin: spin.value, way: null, last: [e.clientX, e.clientY, performance.now()], v: [0, 0], moving: Math.abs(at.v) > 0.5 || Math.abs(scroll.v) > 0.5 };
    if (!held) { at.jump(at.value); if (fold.value > 0.99) scroll.jump(scroll.value); } run();
  }
  function move(e) {
    if (!finger || !touches.has(e.pointerId)) return; touches.set(e.pointerId, e);
    if (finger.pinch) { const [a, b] = touches.values(); if (!b || held) return; const now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); fold.jump(clamp(finger.fold + (finger.pinch - now) / 170, 0, 1)); return; }
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y, t = performance.now(), l = finger.last, dt = Math.max(t - l[2], 1);
    finger.v = [mix(finger.v[0], (e.clientX - l[0]) / dt, 0.5), mix(finger.v[1], (e.clientY - l[1]) / dt, 0.5)]; finger.last = [e.clientX, e.clientY, t];
    if (!finger.way) { if (Math.hypot(dx, dy) < 8) return; finger.way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; finger.x = e.clientX; finger.y = e.clientY; return; }
    if (held) { if (gone) return; if (finger.way === 'x') spin.jump(finger.spin + dx * 0.0115); else pull.jump(dy > 0 ? dy : dy * 0.2); return; }
    if (fold.value > 0.5) { const y0 = finger.y - finger.top, z = groundAt(y0) - groundAt(y0 + dy), [a, b] = limits(), to = finger.scroll + z / LOOK.allGap; scroll.jump(to < a ? a + (to - a) * 0.3 : to > b ? b + (to - b) * 0.3 : to); return; }
    const [sx, sy] = step(), to = finger.at + (finger.way === 'x' ? -dx / sx : dy / sy), end = bottles.length - 1; at.jump(to < 0 ? to * 0.25 : to > end ? end + (to - end) * 0.25 : to);
  }
  function lift(e) {
    if (!touches.delete(e.pointerId) || !finger) return; const F = finger; if (F.pinch) { if (touches.size) return; finger = null; fold.go(fold.value > (F.fold > 0.5 ? 0.75 : 0.25) ? 1 : 0); return run(); }
    finger = null; const still = performance.now() - F.last[2] > 80, [vx, vy] = still ? [0, 0] : F.v; run();
    if (!F.way) { if (e.type === 'pointerup' && performance.now() - F.t < 500) tap(e, F); else settle(); return; }
    if (held) { if (gone) return; if (F.way === 'x') spin.go(spin.value + vx * 0.9, vx * 11.5); else if (pull.value > 70 || vy > 0.5) shut(); else pull.go(0); return; }
    if (fold.value > 0.5) { const s = LOOK.allGap * Math.sin(LOOK.allPitch * rad) * allPx(); scroll.rate = 9; scroll.go(clamp(scroll.value - vy * 190 / s, ...limits()), -vy * 1000 / s); return; }
    const [sx, sy] = step(), v = F.way === 'x' ? -vx / sx : vy / sy, from = Math.round(F.at); let to = Math.round(at.value + v * 130); if (to === from && Math.abs(at.value - from) > 0.22) to = from + Math.sign(at.value - from); // a fifth of the way is enough to mean it
    at.go(near(clamp(to, 0, bottles.length - 1), Math.sign(to - from) || 1), v * 1000);
  }
  /** While searching : the next one that matches, the way the finger went. */
  const near = (i, way = 1) => { if (!found?.size) return i; for (const d of [way, -way]) for (let j = i; bottles[j]; j += d) if (found.has(bottles[j].id)) return j; return i; };
  const settle = () => { if (!held && fold.value < 0.5) at.go(near(clamp(Math.round(at.value), 0, bottles.length - 1))); };
  function tap(e, F) {
    if (held) { if (!gone && studio.pick(e.clientX, e.clientY, 0.8)?.userData.id !== held) shut(); return; }
    const id = F.moving ? null : studio.pick(e.clientX, e.clientY, fold.value > 0.5 ? 1.9 : 0.6)?.userData.id ?? onTag(e); if (!id) return settle(); const i = index(id);
    if (fold.value > 0.5) { if (found) open(id); else toLine(i); } else if (i === Math.round(at.value)) open(id); else at.go(i);
  }
  const onTag = (e) => { if (fold.value > 0.5) for (const [id, t] of names) { if (t.style.display === 'none') continue; const r = t.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top - 12 && e.clientY < r.bottom + 12) return id; } return null; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  let wheel = 0; canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (held) return; if (fold.value > 0.5) { scroll.go(clamp(scroll.to + e.deltaY / 300, ...limits())); run(); } else if (performance.now() - wheel > 180 && Math.abs(e.deltaX + e.deltaY) > 8) { wheel = performance.now(); at.go(clamp(front() + Math.sign(e.deltaX + e.deltaY), 0, bottles.length - 1)); run(); } }, { passive: false });

  build(); studio.onResize((w, h) => { W = w; H = h; frames.clear(); tags.style.setProperty('--w', tagW() + 'px'); if (fold.to > 0.5) scroll.jump(clamp(scroll.value, ...limits())); if (!studio.asleep) apply(); }); run();

  return {
    studio, at, fold, scroll, hand, run, apply, made, line, set3d: set, root, bottleOf, ready: first.ready, front, ask: open, goTo(id) { if (!held) { goTo(index(id)); run(); } },
    set(c) {
      if ('insets' in c) { insets = c.insets; frames.clear(); }
      if (c.season && c.season !== season) { season = c.season; for (const b of bottles) tones.set(b.id, toneOf(b, season)); }
      if (c.bottles) {
        const had = new Map(bottles.map((b) => [b.id, b])), front0 = bottles[front()]?.id; bottles = c.bottles;
        for (const b of bottles) { const o = had.get(b.id), g = made.get(b.id); if (o && g && ['name', 'brand', 'ml', 'draw', 'like'].some((k) => JSON.stringify(o[k]) !== JSON.stringify(b[k]))) { line.remove(g); disposeBottle(g); made.delete(b.id); } else if (g && o.left !== b.left) setLeft(g, b.left); }
        build(); const i = had.size && bottles.length === had.size + 1 ? bottles.findIndex((b) => !had.has(b.id)) : -1;
        if (i >= 0) { fresh = bottles[i].id; arrive.jump(1); arrive.go(0); if (fold.to > 0.5) scroll.go(scrollTo(i)); else goTo(i); } else { at.jump(clamp(Math.max(index(front0), 0), 0, Math.max(bottles.length - 1, 0))); scroll.jump(clamp(scroll.value, ...limits())); }
      }
      run();
    },
    open(id, px) { if (id == null) putBack(); else if (index(id) >= 0) take(id, px); },
    show(ids) { found = ids ? new Set(ids) : null; if (ids?.length && !held) goTo(near(0)); run(); },
    dispose() { glassy.dispose(); first.dispose(); for (const g of made.values()) disposeBottle(g); for (const r of rails) { r.bar.material.dispose(); r.ground.material.dispose(); } barShape.dispose(); groundShape.dispose(); studio.dispose(); root.remove(); },
  };
}
