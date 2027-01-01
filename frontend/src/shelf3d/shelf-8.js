// @ts-nocheck
// "The boxes": every cologne is its own carton on thick shelves of one colour. Tap one: it slides out, opens, and the bottle comes up.
// Sizes are centimetres; ppc is how many screen pixels one centimetre takes at the front of the shelf.
import * as THREE from 'three';
import { createStudio, RIGS } from './studio.js';
import { makeBottle, disposeBottle } from './bottles.js';
import { SEASON_TONES as TONES } from '@/lib/theme';
import { makeBox, boxMaterial, furnitureMaterial, sizeOf, dressOf, colorOf, shade, lightness, strength, groundTone, hash, weld } from './boxes.js';

const THICK = 2.4, DEPTH = 12, FOV = 28, EYE = 0.05, EDGE_MARGIN = 0.9; // EYE: height of the horizon on the screen, from the top. The lens is shifted, so uprights stay upright
// The studio's lamps, with the key lamp a little lower, so it reaches into the shelves. The same direction is written in boxes.js as KEY.
const LAMPS = { ...RIGS.day, key: { ...RIGS.day.key, pitch: 42 } };
const OPEN = 720, CLOSE = 430;
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), mix = (a, b, t) => a + (b - a) * t;
const part = (t, a, b) => clamp((t - a) / (b - a)), out = (t) => 1 - (1 - t) ** 3, inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), quint = (t) => 1 - (1 - t) ** 4;
const wideFor = (n) => (n <= 1 ? 14.5 : n === 2 ? 18 : n <= 6 ? 25 : n <= 12 ? 31 : 37); // centimetres of shelf across the screen: few boxes come closer

export async function mount(el, host) {
  el.style.background = TONES[host.season]; el.style.touchAction = 'none';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none'; canvas.setAttribute('aria-hidden', 'true');
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.append(canvas);
  const S = { bottles: host.bottles, season: host.season, insets: { ...host.insets } };
  const tone = () => TONES[S.season];
  const studio = createStudio(canvas, { background: tone(), rig: LAMPS, fov: FOV }), { scene, camera, key, renderer } = studio;
  scene.background = null; renderer.setClearColor(tone()); scene.environment = null;
  key.shadow.mapSize.set(2048, 2048); key.shadow.map?.dispose(); key.shadow.map = null; // the studio already made a smaller one
  key.shadow.normalBias = 0.06; key.shadow.bias = -0.0004;

  const ground = { value: new THREE.Color(tone()) }, hush = { value: 0 }, calm = () => studio.asleep || host.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shelfGroup = new THREE.Group(); scene.add(shelfGroup);
  let W = 412, H = 915, ppc = 11.4, dist = 150, wide = 36, pitch = 22, rows = [], boxes = new Map(), scroll = 0, limit = 0, base = 0, cover = 250, dead = false;

  // ---------------------------------------------------------------- layout: always the owner's order, filled from left to right
  function layout() {
    const n = S.bottles.length; wide = wideFor(n) * Math.max(1, W / 440); ppc = W / wide; dist = (H / ppc) / 2 / Math.tan(FOV / 2 * Math.PI / 180);
    const least = 14 / ppc, room = wide - 2 * EDGE_MARGIN, gap = 0.1; rows = []; let row = null;
    for (const b of S.bottles) {
      const dress = dressOf(b), size = sizeOf(b, dress, least);
      if (!row || row.w + gap + size.w > room) rows.push(row = { w: -gap, items: [], full: false }), rows.length > 1 && (rows[rows.length - 2].full = true);
      row.items.push({ b, dress, size }); row.w += size.w + gap;
    }
    if (!rows.length) rows.push({ w: 0, items: [], full: false }); // nobody yet: the furniture still stands
    const tall = Math.max(...rows.flatMap((r) => r.items.map((i) => i.size.h)), 12); pitch = Math.max(tall + 1.9, 17) + THICK;
    rows.forEach((r, i) => {
      r.full ||= rows.length > 1 && r.w > room * 0.84; const k = r.full ? Math.min((room - gap * (r.items.length - 1)) / (r.w - gap * (r.items.length - 1)), 1.24) : 1;
      let total = -gap; for (const it of r.items) { it.size.w = +(it.size.w * k).toFixed(2); total += it.size.w + gap; }
      let x = r.full || rows.length === 1 ? -total / 2 : -room / 2;
      for (const it of r.items) { const h = hash(it.b.id), air = pitch - THICK - it.size.h; it.x = x + it.size.w / 2; it.row = i; it.back = Math.min(0.8 + ((h >>> 4) % 32) / 31 * 1.7, 0.5 + air * 0.8); /* tall ones stand further out, or the shelf above would shade their name */ it.yaw = (((h >>> 10) % 32) / 31 - 0.5) * 0.03; it.y = -i * pitch; x += it.size.w + gap; }
    });
    // how far it scrolls: from the first shelf under the header to the last one over the bottom bar
    const free = H - S.insets.top - S.insets.bottom, all = (rows.length * pitch - 0.4) * ppc; limit = Math.max(0, all - free) / ppc; if ((limit % pitch) * ppc < 30) limit -= limit % pitch; // a few px more would only push the top row into the header
    base = limit ? S.insets.top : S.insets.top + (free - all) * 0.6; // screen height of the top of the first niche
  }

  // ---------------------------------------------------------------- the furniture: one piece per shelf, with its soft shadows painted once
  const furniture = [];
  // One small picture per shelf. Red: how dark it is in corners. Green: how much of the lamp arrives. Both soft: no hard shadow ever falls on the wall.
  function shadowsOf(r, open) {
    const c = document.createElement('canvas'), X = 384, Y = 192, span = wide + 4; c.width = X; c.height = Y; const x = c.getContext('2d'), sx = X / span, wallH = 150, tall = open ? 26 : pitch - THICK, sy = wallH / tall, sz = (Y - wallH - 2) / DEPTH, side = 0.781, down = 1.143; // how far the lamp's shadows go to the right and down, per centimetre of depth
    const RED = '0,255,255', GREEN = '255,0,255'; x.fillStyle = '#fff'; x.fillRect(0, 0, X, Y); x.globalCompositeOperation = 'multiply';
    const soft = (what, points, blur, a) => { x.shadowColor = `rgba(${what},${a})`; x.shadowBlur = blur; x.shadowOffsetX = 5000; x.fillStyle = '#000'; x.beginPath(); points.forEach(([p, q]) => x.lineTo(p - 5000, q)); x.fill(); x.shadowColor = 'transparent'; }, rect = (l, t, w, h) => [[l, t], [l + w, t], [l + w, t + h], [l, t + h]];
    const X0 = (v) => (v + span / 2) * sx, up = (v) => wallH - v * sy, back = (z) => wallH + 2 + (DEPTH + z) * sz;
    x.save(); x.beginPath(); x.rect(0, 0, X, wallH); x.clip(); // the wall
    if (!open) { const g = x.createLinearGradient(0, 0, 0, wallH * 0.5); g.addColorStop(0, `rgba(${RED},.5)`); g.addColorStop(0.25, `rgba(${RED},.2)`); g.addColorStop(1, `rgba(${RED},0)`); x.fillStyle = g; x.fillRect(0, 0, X, wallH); if (r !== rows[0]) soft(GREEN, rect(-50, -50, X + 100, 50 + DEPTH * down * sy), 22, 0.95); }
    for (const it of r.items) {
      const { w, h, d } = it.size, l = it.x - w / 2, e = it.x + w / 2, zf = DEPTH - it.back, zb = zf - d; soft(RED, rect(X0(l) - 4, up(h) - 4, w * sx + 8, 400), 34, 0.42); soft(RED, rect(X0(l) + 3, up(h) + 6, w * sx + 2, 400), 12, 0.5);
      soft(GREEN, [[X0(l + zb * side), 400], [X0(l + zb * side), up(h - zb * down)], [X0(e + zb * side), up(h - zb * down)], [X0(e + zf * side), up(h - zf * down)], [X0(e + zf * side), 400]], 26, 0.8);
    }
    x.restore(); x.save(); x.beginPath(); x.rect(0, wallH + 2, X, Y); x.clip(); // the board they stand on: back at the top
    for (const it of r.items) { const { w, d } = it.size, l = it.x - w / 2, e = it.x + w / 2, zf = -it.back, f = back(zf); soft(RED, rect(X0(l) - 2, f - 60, w * sx + 6, 63), 9, 0.5); soft(RED, rect(X0(l), f - 60, w * sx, 61), 2.5, 0.75); soft(GREEN, [[X0(l), f], [X0(e), f], [X0(e + 14 * side), back(zf - 14)], [X0(l + 14 * side), back(zf - 14)]], 14, 0.8); }
    x.restore(); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t;
  }
  const quad = (pts, n, uvs) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }, N = (a) => [a, a, a, a], white = [0.002, 0.6];
  function board(half, low, back) { // the front of a thick board from y 0 down to -low: rounded edge, face, rounded edge, underside
    const R = 0.42, round = [], parts = []; for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 * (1 - k / 6); round.push([-R + R * Math.cos(a), -R + R * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let k = 6; k >= 0; k--) { const a = -Math.PI / 2 * (1 - k / 6); round.push([-R + R * Math.cos(a), -low + R + R * Math.sin(a), Math.cos(a), Math.sin(a)]); } round.push([back, -low, 0, -1]);
    for (let k = 0; k < round.length - 1; k++) { const [z0, y0, c0, s0] = round[k], [z1, y1, c1, s1] = round[k + 1]; parts.push(quad([[-half, y1, z1], [half, y1, z1], [half, y0, z0], [-half, y0, z0]], [[0, s1, c1], [0, s1, c1], [0, s0, c0], [0, s0, c0]], N(white))); } return parts;
  }
  // The board under the header: the page's words stand on it and the boxes go by behind it.
  const blankMap = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blankMap.needsUpdate = true;
  const fascia = new THREE.Mesh(weld(board(120, 60, -1.5)), furnitureMaterial(blankMap, ground, hush)), under = new THREE.Mesh(new THREE.PlaneGeometry(240, 3.4).translate(0, -1.7, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(0., 0., 0., .42 * y * y); }' }));
  fascia.frustumCulled = under.frustumCulled = false; scene.add(fascia, under);
  function furnish() {
    for (const m of furniture.splice(0)) { shelfGroup.remove(m); m.geometry.dispose(); m.material.uniforms.uMap.value.dispose(); m.material.dispose(); }
    const X = 384, Y = 192, wallH = 150, L = wide * 2 + 60, span = wide + 4, R = 0.42;
    rows.forEach((r, i) => {
      const last = i === rows.length - 1, top = i || limit ? pitch - THICK : 26, up = i ? 0 : 60, low = last ? 90 : THICK, half = L / 2, u = (x) => clamp((x / span + 0.5), 0.002, 0.998);
      const z = -DEPTH;
      const parts = [], xs = [-half, -span / 2, span / 2, half];
      for (let k = 0; k < 3; k++) { const [a, b] = [xs[k], xs[k + 1]], [p, q] = [u(a), u(b)];
        parts.push(quad([[a, 0, z], [b, 0, z], [b, top, z], [a, top, z]], N([0, 0, 1]), [[p, (wallH - 1) / Y], [q, (wallH - 1) / Y], [q, 0.004], [p, 0.004]])); // wall
        parts.push(quad([[a, 0, -R], [b, 0, -R], [b, 0, z], [a, 0, z]], N([0, 1, 0]), [[p, 1 - R / DEPTH * 0.2], [q, 1 - R / DEPTH * 0.2], [q, (wallH + 3) / Y], [p, (wallH + 3) / Y]])); } // board
      if (up) parts.push(quad([[-half, top, z], [half, top, z], [half, top + up, z], [-half, top + up, z]], N([0, 0, 1]), N([0.002, 0.004]))); // wall over the first shelf
      parts.push(...board(half, low, z));
      const m = new THREE.Mesh(weld(parts), furnitureMaterial(shadowsOf(r, !i && !limit), ground, hush)); m.position.y = -i * pitch; m.castShadow = true; furniture.push(m); shelfGroup.add(m);
    });
  }

  // ---------------------------------------------------------------- the boxes. A box is only printed again when its size or words change
  const density = () => ppc * Math.min(devicePixelRatio, 2) * 1.12;
  function stock() {
    const keep = new Map();
    for (const r of rows) r.items.forEach((it, n) => {
      const id = it.b.id, mark = [it.b.name, it.b.brand, it.b.ml, it.size.w, it.size.h, ppc.toFixed(2), it.b.note, it.b.color, it.b.draw[0], it.b.like].join('|'); let m = boxes.get(id);
      if (m?.userData.mark !== mark) {
        if (m) unprint(m); const box = makeBox(it.b, { size: it.size, dens: density(), least: 14 / ppc, note: it.b.note, dress: it.dress });
        m = new THREE.Mesh(box.geo.box, boxMaterial(box, ground, false, hush)); m.castShadow = m.receiveShadow = true; m.userData = { isBottle: true, id, mark, box, width: it.size.w, height: it.size.h, depth: it.size.d, push: 0 }; shelfGroup.add(m);
      }
      m.userData.it = it; const next = (o) => (o ? [o.size.h, it.back - o.back + it.size.d / 2] : [-9, -9]); m.material.uniforms.uNext.value.set(...next(r.items[n - 1]), ...next(r.items[n + 1]));
      place(m); keep.set(id, m); boxes.delete(id);
    });
    for (const m of boxes.values()) unprint(m); boxes = keep;
  }
  const place = (m) => { const { it, push } = m.userData; m.position.set(it.x, it.y, -it.back - it.size.d / 2 + push); m.rotation.y = it.yaw; };
  function unprint(m) { shelfGroup.remove(m); m.geometry.dispose(); m.material.dispose(); m.userData.box.maps.forEach((t) => t.dispose()); }

  // ---------------------------------------------------------------- camera
  const yOf = (sy, z = 0) => camera.position.y + (H * EYE - sy) / ppc * (dist - z) / dist; // height in the scene of a point of the screen
  let shadowAt = null;
  function look() {
    camera.fov = FOV; camera.near = dist - 40; camera.far = dist + 30; camera.position.set(0, pitch - THICK + (base - H * EYE) / ppc - scroll, dist); camera.rotation.set(0, 0, 0);
    camera.setViewOffset(W, H, 0, (EYE - 0.5) * -H, W, H); camera.updateMatrixWorld();
    const edge = yOf(S.insets.top + 16, 1); /* the header's words end 16 px lower than the first niche begins */ fascia.position.set(0, edge + 60, 1); under.position.set(0, edge, 0.95);
    // the lamp follows in whole steps of its own grid, so shadows never crawl
    const r = Math.max(H / ppc / 2 + 9, wide / 2 + 6), step = 60 * (2 * r / 2048) / Math.cos(42 * Math.PI / 180), mid = Math.round(yOf(H / 2) / step) * step;
    if (shadowAt !== mid + r) { shadowAt = mid + r; studio.aim({ x: 0, y: mid, z: 0, r }); renderer.shadowMap.needsUpdate = true; }
  }
  const setScroll = (s) => { scroll = clamp(s, 0, limit); look(); studio.invalidate(); };

  // ---------------------------------------------------------------- moving
  let glide = null;
  function slideTo(target, v = 0) { // a spring without bounce, that takes over the speed of the finger
    glide?.(); target = clamp(target, 0, limit); if (calm()) { setScroll(target); return; } let x = scroll - target; const w = 25;
    glide = studio.onFrame((dt) => { const a = v + w * x, e = Math.exp(-w * dt); x = (x + a * dt) * e; v = (v - w * a * dt) * e; if (Math.abs(x) < 0.05 && Math.abs(v) < 1.5) { setScroll(target); glide = null; return false; } setScroll(target + x); });
  }
  const snap = (s) => { const k = Math.round(s / pitch) * pitch; return s >= limit - pitch * 0.35 ? limit : Math.min(k, limit); };
  const reveal = (id) => { const m = boxes.get(id); if (m) slideTo(snap(Math.max(0, m.userData.it.row - 0.5) * pitch)); };
  function nudge(id, k) { const m = boxes.get(id); if (!m) return; const from = m.userData.push, to = k * 0.8; if (from === to) return; m.userData.stop?.(); m.userData.stop = studio.tween(calm() ? 0 : k ? 90 : 180, out, (t) => { m.userData.push = mix(from, to, t); place(m); }).stop; }

  // ---------------------------------------------------------------- opening. Everything is worked out from one number, t: 0 on the shelf, 1 open. So it can stop, turn back or jump at any moment
  let hero = null; const from = new THREE.Color(), to = new THREE.Color();
  // The ground takes the colour of the bottle, at the lightness that stands furthest from both the bottle and its box.
  const groundFor = (b, box, dress) => {
    if (dress.on) return dress.on;
    const c = colorOf(b), l = lightness(c), tint = [c, dress.to, dress.stock, dress.big, box].find((x) => x && strength(x) > 0.028) ?? c;
    return groundTone(tint, [0.64, 0.78, 0.42].map((L) => [Math.min(Math.abs(L - lightness(box)), Math.abs(L - l) * 0.9) - Math.abs(L - 0.6) * 0.2, L]).sort((x, y) => y[0] - x[0])[0][1]);
  };
  let ready = null; // built while the finger is still on the glass, so the box moves the moment it lifts
  const prepare = (id) => { if (ready?.id === id || hero) return; if (ready) scrap(ready); ready = build(id); ready.g.visible = false; };
  function build(id) {
    const m = boxes.get(id), { it, box } = m.userData, b = it.b, bottle = makeBottle(b, { quality: 'hero', left: b.left ?? 0.8 }), u = bottle.userData;
    const size = { ...it.size, d: Math.max(it.size.d, Math.min(u.depth + 1.1, 7.6)) }, fit = Math.min(1, (size.w - 1.0) / u.width, (size.d - 0.9) / u.depth, (size.h - 1.2) / u.height);
    const { scale } = placed({ size, fit, bottle }, 0);
    const fine = makeBox(b, { size, dens: Math.min(ppc * scale * Math.min(devicePixelRatio, 2) * 1.05, 2040 / (size.h + size.d + 0.3)), least: 14 / ppc, quality: 'hero', note: b.note, dress: it.dress });
    const g = new THREE.Group(), mat = boxMaterial(fine, ground, true), mesh = (geo) => { const x = new THREE.Mesh(geo, mat); x.castShadow = x.receiveShadow = true; g.add(x); return x; }, body = mesh(fine.geo.base), lid = mesh(fine.geo.lid);
    // the little stage that lifts the bottle, with the bottle's own shadow on it
    const c = document.createElement('canvas'), n = 128; c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); const kx = n / size.w, kz = n / size.d, bw = u.baseWidth * fit * kx, bd = u.baseDepth * fit * kz; x.shadowOffsetX = 5000;
    for (const [blur, a, grow] of [[16, 0.55, 4], [5, 0.6, 0]]) { x.shadowBlur = blur; x.shadowColor = `rgba(0,0,0,${a})`; x.beginPath(); x.roundRect(n / 2 - bw / 2 - grow - 5000 + 2, n / 2 - bd / 2 - grow + 3, bw + grow * 2, bd + grow * 2, u.corner > 9 ? 99 : 4); x.fill(); }
    const tone = { value: new THREE.Color(lightness(fine.stock) > 0.8 ? shade(fine.stock, 0.82, 0.04) : '#d8c5a3') }, map = new THREE.CanvasTexture(c); map.flipY = false; const a = fine.geo.tray.attributes; for (let k = 0; k < a.position.count; k++) a.uv.setXY(k, a.position.getX(k) / size.w + 0.5, a.position.getZ(k) / size.d + 0.5);
    const tray = new THREE.Mesh(fine.geo.tray, furnitureMaterial(map, tone)); g.add(tray);
    bottle.scale.setScalar(fit); g.add(bottle); scene.add(g);
    bottle.userData.light = studio.wallLight(it.dress.shine ?? groundFor(b, fine.stock, it.dress)); // shortcut: the studio keeps one 4 MB reflection per ground colour; the 15 degree steps keep that to a couple of dozen at most
    return { id, m, g, body, lid, tray, bottle, mat, fine, size, fit, t: 0, turn: 0, tone: groundFor(b, fine.stock, it.dress) };
  }
  // Where it ends: the bottle at 55 % of what the panel leaves free, the rim of the box under it, the foot of the box hidden by the panel.
  function placed({ size, fit, bottle }, cut) {
    const u = bottle.userData, free = H - S.insets.top - cover, tallPx = Math.min(free * 0.55, W * 0.66 * u.height / u.width), scale = tallPx / (u.height * fit * ppc), bottom = S.insets.top + free;
    return { free, scale, rimAt: Math.max(S.insets.top + free * 0.075 + tallPx, bottom + 14 - (cut + 0.8) * scale * ppc) };
  }
  const YAW = -0.44, TILT = 0.13, FRONT = 9;
  function pose(h) {
    const { t, g, lid, tray, bottle, start, size, scale, fine } = h, away = out(part(t, 0, 0.36)), go = inOut(part(t, 0.1, 0.62)), spin = inOut(part(t, 0.12, 0.72)), lift = inOut(part(t, 0.34, 0.66)), aside = inOut(part(t, 0.46, 0.92)), rise = quint(part(t, 0.48, 1));
    const s = mix(1, scale, go), rim = fine.cut + 0.8, z1 = FRONT, near = (dist - z1) / dist, k = scale * near; // k: true size once it is nearer to the eye
    const endY = yOf(h.rimAt, z1) - rim * k * Math.cos(TILT);
    g.scale.setScalar(mix(1, k, go)); g.position.set(mix(start.x, -size.w * 0.1 * k, go), mix(start.y, endY, go), mix(start.z + mix(start.push, size.d + 2.4, away), z1, go)); g.rotation.set(TILT * go, mix(start.yaw, YAW, spin), 0, 'XYZ');
    const lh = size.h - fine.lidFrom, up = lh + 1.6; // the lid: straight up, then behind the box on the right, where it leans
    const under = rim - (S.insets.top + h.free - h.rimAt) / (k * ppc) - lh * 0.16; // it stands behind the box, its lower part hidden by the panel
    lid.position.set(mix(0, size.w * 0.8, aside), mix(fine.lidFrom + up * lift, under, aside), mix(0, -size.d * 0.8, aside)); lid.rotation.set(-0.05 * lift * (1 - aside), 0.62 * aside, 0);
    const floor = 0.3, at = mix(floor, rim - 0.12, rise); tray.position.y = at; bottle.position.y = at + 0.01; bottle.rotation.y = 0.2 * inOut(part(t, 0.74, 1)) + h.turn; // it only turns once it is out
    const c = inOut(part(t, 0.08, 0.6)); ground.value.copy(from).lerp(to, c); hush.value = c; for (const m of boxes.values()) m.material.uniforms.uClay.value = Math.max(m.userData.blank ?? 0, c * 0.985); h.mat.uniforms.uIn.value = 1 - away; h.mat.uniforms.uNext.value.copy(h.m.material.uniforms.uNext.value);
    studio.moved();
  }
  function run(target, fast = 1) {
    const h = hero; if (!h) return; h.target = target; h.stop?.(); const end = () => { h.t = target; pose(h); if (!target) tidy(h); };
    if (calm()) return end(); const ms = (target ? OPEN : CLOSE) / fast; h.stop = studio.onFrame((dt) => { h.t = clamp(h.t + (target ? 1 : -1) * dt * 1000 / ms); if (h.t === target) { end(); return false; } if (!target) h.turn *= Math.exp(-dt * 14); pose(h); });
  }
  function scrap(h) { scene.remove(h.g); disposeBottle(h.bottle); for (const o of [h.body, h.lid, h.tray]) o.geometry.dispose(); h.mat.dispose(); h.tray.material.uniforms.uMap.value.dispose(); h.tray.material.dispose(); h.fine.maps.forEach((t) => t.dispose()); }
  function tidy(h) { scrap(h); h.m.visible = true; hush.value = 0; h.m.userData.push = 0; place(h.m); if (hero === h) hero = null; look(); studio.moved(); }
  function openBox(id) {
    if (hero) { if (hero.id === id) { Object.assign(hero, placed(hero, hero.fine.cut)); return run(1); } const h = hero; h.stop?.(); ground.value.copy(from); tidy(h); } const m = boxes.get(id); if (!m) return;
    glide?.(); glide = null; const row = m.userData.it.y, sy = H * EYE - (row + 7 - camera.position.y) * ppc; if (sy < S.insets.top || sy > H - S.insets.bottom) setScroll(snap(Math.max(0, m.userData.it.row - 0.5) * pitch));
    from.set(tone()); prepare(id); hero = ready; ready = null; const it = m.userData.it; hero.g.visible = true; Object.assign(hero, placed(hero, hero.fine.cut), { start: { x: it.x, y: it.y, z: -it.back - it.size.d / 2 + (it.size.d - hero.size.d) / 2, yaw: it.yaw, push: m.userData.push } }); to.set(hero.tone); const light = lightness(hero.tone) > 0.56;
    m.visible = false; host.tone?.(light ? 'light' : 'dark'); pose(hero); run(1);
  }
  function closeBox() { if (!hero || hero.target === 0) return; host.tone?.(toneName()); run(0); }
  const toneName = () => (lightness(tone()) > 0.66 ? 'light' : 'dark');
  function ask(id) { cover = host.open(id) || cover; openBox(id); }
  function leave() { host.close(); closeBox(); }

  // ---------------------------------------------------------------- the finger
  let grip = null, hold = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.clientX < 16 || e.clientX > innerWidth - 16 || grip) return; canvas.setPointerCapture(e.pointerId); const hit = hero ? null : studio.pick(e.clientX, e.clientY, 0.3)?.userData.id;
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, s: scroll, hit, at: [[e.timeStamp, e.clientY, e.clientX]], moving: false, was: !!glide }; glide?.(); glide = null; hero?.spin?.(); if (hit && !grip.was) { nudge(hit, 0.6); hold = setTimeout(() => { if (grip && !grip.moving) prepare(hit); }, 60); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (grip?.id !== e.pointerId) return; const dx = e.clientX - grip.x0, dy = e.clientY - grip.y0; grip.at.push([e.timeStamp, e.clientY, e.clientX]); if (grip.at.length > 6) grip.at.shift();
    if (!grip.moving && Math.hypot(dx, dy) > 7) { clearTimeout(hold); grip.moving = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (grip.hit) nudge(grip.hit, 0); grip.x = e.clientX; grip.y0 = e.clientY; }
    if (hero) { if (grip.moving === 'x' && hero.t > 0.7) { hero.turn += (e.clientX - grip.x) * 0.0115; grip.x = e.clientX; if (hero.t === 1) pose(hero); } } else if (grip.moving === 'y') setScroll(grip.s - (e.clientY - grip.y0) / ppc);
  });
  const up = (e) => {
    if (grip?.id !== e.pointerId) return; const g = grip, [t0, y0, x0] = g.at[0], dt = Math.max(e.timeStamp - t0, 1) / 1000, vy = (e.clientY - y0) / dt, vx = (e.clientX - x0) / dt; grip = null; clearTimeout(hold); const gone = e.type === 'pointercancel';
    if (hero) {
      if (!g.moving) { if (gone) return; if (hero.t < 1 && hero.target) return run(1, 6); if (hero.target && !onHero(e.clientX, e.clientY)) leave(); return; }
      if (g.moving === 'y' && (e.clientY - g.y0 > 70 || vy > 500)) return leave();
      if (g.moving === 'x' && Math.abs(vx) > 60 && !calm()) { let v = clamp(vx, -1400, 1400) * 0.0115; const h = hero; h.spin = studio.onFrame((d) => { v *= Math.exp(-d * 9); h.turn += v * d; if (Math.abs(v) < 0.05 || hero !== h) return false; if (h.t === 1) pose(h); }); }
      return;
    }
    if (g.moving === 'y') { const v = Math.abs(vy) < 40 ? 0 : -vy / ppc; slideTo(snap(scroll + v * 0.2), v); } else if (g.hit) { if (gone || g.moving || g.was) nudge(g.hit, 0); else ask(g.hit); } else if (g.was) slideTo(snap(scroll));
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (hero) return; setScroll(scroll + e.deltaY / ppc); clearTimeout(rest); rest = setTimeout(() => slideTo(snap(scroll)), 140); }, { passive: false }); let rest = 0;
  function onHero(x, y) { const r = canvas.getBoundingClientRect(), u = hero.bottle.userData, a = studio.project(hero.bottle, 0), b = studio.project(hero.bottle, u.height), half = u.width * hero.fit * hero.scale * ppc / 2 + 26; x -= r.left; y -= r.top; return Math.abs(x - a.x) < half && y > b.y - 26 || y > a.y && Math.abs(x - a.x) < hero.size.w * hero.scale * ppc * 0.62; }

  // ---------------------------------------------------------------- putting it together
  let printed = ''; const looks = () => JSON.stringify([S.insets, S.bottles.map((b) => [b.id, b.name, b.brand, b.ml, b.draw, b.like, b.note])]);
  function arrange() { if (ready) { scrap(ready); ready = null; } const r = canvas.getBoundingClientRect(); W = r.width || 412; H = r.height || 915; layout(); furnish(); stock(); scroll = clamp(scroll, 0, limit); shadowAt = null; look(); studio.moved(); printed = looks(); }
  let seen = ''; studio.onResize((w, h) => { const now = w + 'x' + h; if (dead || now === seen) { if (seen) look(); return; } seen = now; const x = hero; if (x) { x.stop?.(); ground.value.copy(from); tidy(x); } arrange(); if (x?.target) { openBox(x.id); hero.stop?.(); hero.turn = x.turn; hero.t = 1; pose(hero); } }); // an open box stays open: phones change size by themselves when the address bar hides
  host.tone?.(toneName());
  const wait = window.requestIdleCallback ?? ((f) => setTimeout(f, 300)); // get the glass ready while nobody is waiting, so the first opening is as smooth as the tenth
  wait(async () => {
    // the first bottle, and the ones with embossed glass or metal, which need shaders of their own
    for (const b of [S.bottles[0], ...S.bottles.slice(1).filter((x) => ['eros', 'khamrah', 'million'].includes(x.like))]) {
      if (dead || hero || ready || !b || !boxes.has(b.id)) break; prepare(b.id); const h = ready; h.g.visible = true; h.g.position.set(0, camera.position.y, 0); h.g.scale.setScalar(0.001);
      try { await renderer.compileAsync(h.g, camera, scene); } catch { /* it is compiled on the first tap instead */ } if (ready !== h || dead) return; studio.draw(1); scrap(h); ready = null; await new Promise((f) => setTimeout(f, 30));
    }
    for (const m of [...boxes.values()]) { if (dead) return; if (m.parent) m.userData.box.maps.forEach((t) => renderer.initTexture(t)); await new Promise((f) => setTimeout(f, 12)); } }); // and the shelves further down, one box at a time

  return {
    set(changes) {
      const old = new Set(S.bottles.map((b) => b.id)), { insets, ...rest } = changes; Object.assign(S, rest); if (insets) Object.assign(S.insets, insets);
      if (changes.season) { from.set(tone()); el.style.background = tone(); renderer.setClearColor(tone()); if (!hero) { ground.value.copy(from); host.tone?.(toneName()); } }
      const other = printed !== looks();
      if (!other && changes.bottles) for (const b of S.bottles) boxes.get(b.id).userData.it.b = b;
      if (other) { if (hero) { const h = hero; h.stop?.(); ground.value.copy(from); for (const m of boxes.values()) m.material.uniforms.uClay.value = m.userData.blank ?? 0; tidy(h); } arrange(); }
      const fresh = changes.bottles?.filter((b) => !old.has(b.id)) ?? []; if (fresh.length === 1 && old.size) { const m = boxes.get(fresh[0].id); reveal(fresh[0].id); m.userData.push = 15; place(m); m.userData.stop = studio.tween(calm() ? 0 : 420, out, (t) => { m.userData.push = 15 * (1 - t); place(m); }).stop; }
      studio.moved();
    },
    open(id, covered) { if (id) { cover = covered || cover; openBox(id); } else closeBox(); },
    show(ids) { const keep = ids && new Set(ids); let first = null; for (const [id, m] of boxes) { const a = m.material.uniforms.uClay.value, z = keep && !keep.has(id) ? 0.96 : 0; if (keep?.has(id) && !first) first = id; m.userData.blank = z; if (a !== z && !hero) studio.tween(calm() ? 0 : 220, out, (t) => { m.material.uniforms.uClay.value = mix(a, z, t); }); } if (first) reveal(first); },
    dispose() { dead = true; glide?.(); if (hero) { hero.stop?.(); tidy(hero); } if (ready) scrap(ready); for (const m of boxes.values()) unprint(m); for (const m of [...furniture, fascia]) { m.geometry.dispose(); m.material.uniforms.uMap.value.dispose(); m.material.dispose(); } studio.dispose(); canvas.remove(); },
    // for tests
    _: { studio, get hero() { return hero; }, get rows() { return rows; }, get boxes() { return boxes; }, freeze(t) { if (!hero) return; hero.stop?.(); hero.t = t; pose(hero); }, setScroll, get limit() { return limit; }, get ppc() { return ppc; }, get pitch() { return pitch; },
      // for number 21, where the bottles jump out of these boxes
      ask, reveal: (id) => { if (!hero) { reveal(id); nudge(id, 1); } }, unreveal: (id) => nudge(id, 0), fascia, board, quad, yOf, look, place, tone, go(id) { const m = boxes.get(id); if (m) slideTo(snap(m.userData.it.row * pitch)); },
      halt() { glide?.(); glide = grip = null; clearTimeout(hold); clearTimeout(rest); if (ready) { scrap(ready); ready = null; } for (const m of boxes.values()) if (m.userData.push) { m.userData.stop?.(); m.userData.push = 0; place(m); } },
      get scroll() { return scroll; }, get dist() { return dist; }, get H() { return H; }, get top() { return S.insets.top; }, EYE, THICK, DEPTH },
  };
}
