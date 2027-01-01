// @ts-nocheck
// "Boxes and row": number 8 and number 9 in one picture. The shelf of boxes comes first; "Row" makes the bottles jump out of their boxes and land on the rail.
// Number 8 (shelf-8.js, the boxes) owns the graphics. Number 9 (shelf-9.js, the row) draws in the same picture with its own scene, camera and light, and is prepared while nobody touches anything.
import * as THREE from 'three';
import { mount as mountShelf } from './shelf-8.js';
import { mount as mountRow } from './shelf-9.js';
import { weld } from './boxes.js';
import { smooth, mix } from './set79.js';

const MANY = 6 /* the row shows no more at once */, rad = Math.PI / 180;
// Milliseconds. gap: between one bottle and the next. lid: the box comes forward and opens. jump: when its bottle leaves, after its box starts. fly, rest: in the air, and settling. high: of the arc, in screens. rail: it comes up under them, or an empty one would look like a slanted light.
export const TIMES = {
  row: { first: 0, gap: 48, lid: 170, jump: 105, fly: 500, rest: 150, high: 0.26, sink: [40, 680], rail: [300, 640] },
  shelf: { first: 20, gap: 34, lid: 120, jump: 0, fly: 340, rest: 0, high: 0.15, sink: [0, 500], rail: [0, 240] },
};
// The real list, for keyboards and screen readers. Nothing of it is seen until the keyboard is on one: then its name shows over the switch.
const CSS = `.s21list{list-style:none;margin:0;padding:0}.s21list button{position:absolute;left:16px;bottom:calc(var(--low) + 8px);max-width:calc(100% - 32px);min-height:48px;padding:8px 18px;border:0;border-radius:12px;background:#fff;color:#15181a;font:700 16px/20px "Familjen Grotesk",system-ui,sans-serif;text-align:left;outline:3px solid #15181a;outline-offset:-3px}
.s21list button:not(:focus-visible){width:1px;height:1px;min-height:0;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.s21cover{position:absolute;inset:0;touch-action:none}.s21old{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), quiet = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 60)));

export async function mount(el, host) {
  const now = { ...host, insets: { ...host.insets } }; // the news that arrive before the row exists are kept here
  let showing = 'shelf', held = null, row = null, making = null, dead = false, flight = null, asked = null, fingers = 0, kept = null, away = false;
  const tones = {}, calm = () => host.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hostFor = (side) => ({ ...now, insets: insetsFor(side), tone(t) { tones[side] = t; if (side === showing) host.tone?.(t); }, open(id) { hold(id); return host.open(id); }, close() { hold(null); host.close(); } });
  const hold = (id) => { held = id; list21.inert = !!id; }; // while one is out, the keyboard goes to its facts
  // The boxes start 24 px higher than the header ends.
  const insetsFor = (side) => (side === 'shelf' ? { top: Math.max(now.insets.top - 24, 0), bottom: now.insets.bottom } : { ...now.insets });

  const shelf = await mountShelf(el, hostFor('shelf')), S = shelf._, { studio } = S, { renderer, scene, camera } = studio;
  const side = () => (showing === 'row' && row ? row : shelf);

  // ---------------------------------------------------------------- the list
  const style = document.createElement('style'), list21 = document.createElement('ul'); style.textContent = CSS; list21.className = 's21list'; el.append(style, list21); let listed = '';
  function fill() {
    el.style.setProperty('--low', now.insets.bottom + 'px'); list21.setAttribute('aria-label', now.label); const key = JSON.stringify(now.bottles.map((b) => [b.id, b.name, b.brand, b.line])); if (key === listed) return; listed = key;
    list21.replaceChildren(...now.bottles.map((b) => { const li = document.createElement('li'), k = document.createElement('button'); k.type = 'button'; k.textContent = [b.name, b.brand, b.line].filter(Boolean).join(', ');
      k.onfocus = () => { if (!k.matches(':focus-visible')) return; finish(); if (showing === 'row') row.goTo(b.id); else S.reveal(b.id); }; k.onblur = () => S.unreveal(b.id); k.onclick = () => { finish(); if (!asked && !held) (showing === 'row' ? row : S).ask(b.id); }; li.append(k); return li; }));
  }

  // ---------------------------------------------------------------- getting the row ready, in small pieces and only while nothing moves
  const down = () => { fingers++; }, up = () => { fingers = Math.max(0, fingers - 1); };
  addEventListener('pointerdown', down, true); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, up, true);
  const free = () => !fingers && !flight && !studio.moving && !row?.studio.moving, hurry = () => asked === 'row';
  const list = () => now.bottles, index = (id) => list().findIndex((b) => b.id === id);
  /** The cologne at the top of the shelf: the first of the first line that is mostly in view. Back where you were, if the shelf was not moved since. */
  function top() {
    if (kept && kept.scroll === S.scroll && index(kept.id) >= 0) return index(kept.id);
    const edge = S.yOf(S.top + 16), high = S.pitch - S.THICK, r = S.rows.findIndex((x, i) => -i * S.pitch + high * 0.55 < edge); const id = S.rows[Math.max(r, 0)]?.items[0]?.b.id; return Math.max(index(id), 0);
  }
  async function makeRow() {
    if (row || dead) return; const mine = hostFor('row'), made = await mountRow(el, mine, { studio, free: () => free() || hurry(), air: (b, i) => flight?.air(b, i) ?? 1 });
    if (dead) return made.dispose(); row = made; row.root.style.visibility = 'hidden'; 
    if (now.bottles !== mine.bottles) row.set({ bottles: now.bottles }); row.set({ insets: insetsFor('row') });
  }
  /** The bottles the row needs around this one, one at a time. */
  async function ready(i) {
    for (let k = Math.max(i - 1, 0); k < Math.min(i + MANY, list().length); k++) { const b = list()[k]; if (!row.made.has(b.id)) { if (!hurry()) await quiet(); if (dead || !row) return; if (index(b.id) !== k) return; await row.ready(row.bottleOf(b), () => dead || free() || hurry()); } }
  }
  let turn = 0;
  async function prepare() { // runs for as long as the shelf is open: what comes next is always ready
    while (!dead) {
      await wait(row ? 240 : 500); if (dead || flight || asked || away || document.hidden || !free()) continue; await quiet(); if (dead || away || !free()) continue;
      if (!row) { await (making ??= makeRow()); continue; }
      const i = showing === 'row' ? row.front() : top(); if (turn !== i + 1) { await ready(i); turn = i + 1; }
    }
  }

  // ---------------------------------------------------------------- the jump
  const v = new THREE.Vector3(), H2 = () => S.H / 2, tan = () => Math.tan(row.studio.camera.fov * rad / 2);
  /** Where a point of a scene is on the screen, and how many pixels a centimetre takes there. */
  function seen(cam, p) { v.copy(p).applyMatrix4(cam.matrixWorldInverse); const k = cam.projectionMatrix.elements[5] * H2() / -v.z; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x + 1) / 2 * S.H * wide(), y: (1 - v.y) / 2 * S.H, k }; }
  const wide = () => renderer.domElement.clientWidth / renderer.domElement.clientHeight;

  function makeFlight(to) {
    const T = TIMES[to], out = to === 'row', first = row.front(), base = S.yOf(0, 1), edge = S.yOf(S.top + 16, 1), flyers = [], hidden = [];
    // Its roof: over the board above the first line in view, so the furniture can sink like one piece.
    const line = Math.max(S.rows.findIndex((_, i) => -i * S.pitch < edge), 0), roof = Math.max(line ? -(line - 1) * S.pitch + 1.2 : -Infinity, base + 0.3), half = 120;
    const crown = new THREE.Mesh(weld([...S.board(half, roof - edge, -1.5), S.quad([[-half, 0, -0.42], [half, 0, -0.42], [half, 0, -S.DEPTH], [-half, 0, -S.DEPTH]], Array(4).fill([0, 1, 0]), Array(4).fill([0.002, 0.6]))]), S.fascia.material);
    crown.frustumCulled = false; crown.position.set(0, roof, 1); scene.add(crown); S.fascia.visible = false;
    for (const [, m] of S.boxes) if (m.userData.it.row < line && m.visible) { m.visible = false; hidden.push(m); }
    const eye = camera.position.y, deep = (S.H / S.ppc) * 1.12 + (roof - base) + 1; // how far down it goes, in cm
    for (let i = first; i < Math.min(first + MANY, list().length); i++) {
      const m = S.boxes.get(list()[i].id); if (!m || !m.visible || flyers.length > 4 && m.userData.it.row !== flyers.at(-1).it.row) continue; // whole lines look tidier than one more on its own
      const { it, box } = m.userData, { base: b, lid: l } = box.parts(), g = new THREE.Group();
      l.translate(0, box.lidFrom, 0); const body = new THREE.Mesh(b, m.material), lid = new THREE.Mesh(l, m.material); for (const x of [body, lid]) x.receiveShadow = true; g.add(body, lid); g.rotation.y = it.yaw; scene.add(g); m.visible = false; hidden.push(m);
      flyers.push({ i, id: it.b.id, m, it, box, g, lid, out: it.size.d + 2.4 + (it.size.h - box.lidFrom), s: 0, n: flyers.length });
    }
    const byId = new Map(flyers.map((f) => [f.id, f])), size = renderer.getSize(new THREE.Vector2()), hinge = new THREE.Vector3(), turned = new THREE.Vector3(), at = new THREE.Vector3();
    const all = Math.max(T.sink[1], T.first + Math.max(flyers.length - 1, 0) * T.gap + (out ? T.jump + T.fly + T.rest : T.fly * 0.94 + T.lid));
    let time = 0, sunk = 0, inside = [];

    const sunkAt = (ms) => { const go = Math.min(Math.max((ms - T.sink[0]) / (T.sink[1] - T.sink[0]), 0), 1); return out ? go * go * (3 - 2 * go) : (1 - go) ** 3; };
    /** Everything is worked out from the time alone, so it can stop, jump to the end or be looked at one moment at a time. */
    function set(ms) {
      time = Math.min(ms, all); sunk = sunkAt(time);
      camera.position.y = eye + deep * sunk; camera.updateMatrixWorld(); inside = [];
      for (const f of flyers) {
        const t0 = T.first + f.n * T.gap, open = out ? (time - t0) / T.lid : 1 - (time - t0 - T.fly * 0.94) / T.lid, o = Math.min(Math.max(open, 0), 1); f.s = Math.min(Math.max((time - t0 - T.jump) / T.fly, 0), 1); f.after = time - t0 - T.jump - T.fly; if (!out) f.s = 1 - f.s; f.off = f.s > 0 ? sunkAt(t0 + T.jump + (out ? 0 : T.fly)) - sunk : 0;
        const slide = 1 - (1 - Math.min(o * 1.35, 1)) ** 3, tip = smooth(0.18, 1, o) * -118 * rad, { size: z, x, y, back } = f.it; f.z = -back - z.d / 2 + slide * f.out;
        f.g.position.set(x, y, f.z); f.lid.rotation.x = tip; hinge.set(0, f.box.lidFrom, -z.d / 2); turned.copy(hinge).applyEuler(f.lid.rotation); f.lid.position.copy(hinge).sub(turned); f.m.material.uniforms.uIn.value = 1 - slide; f.shut = o === 0;
      }
      const up = Math.min(Math.max((time - T.rail[0]) / (T.rail[1] - T.rail[0]), 0), 1); row.set3d.position.y = -34 * (out ? (1 - up) ** 3 : up ** 2);
      row.root.style.opacity = out ? smooth(0.6, 0.9, time / all) : 1 - smooth(0, 0.25, time / all);
      const line = roofLine(); showing = line > 30 ? 'row' : 'shelf'; if (tones[showing]) host.tone?.(tones[showing]);
    }
    /** The height on the screen of the furniture's roof: above it is the room of the row. */
    const roofLine = () => Math.min(seen(camera, at.set(0, roof, 0.5)).y, seen(camera, at.set(0, roof, -S.DEPTH)).y);

    /** number 9 asks where a bottle is. It gets its place on the rail, and here it is moved to where it flies. Returns how much shadow it throws. */
    function air(b, i) {
      const f = byId.get(b.userData.id); if (!f) return 1; f.b = b; b.userData.light = row.studio.light.seen; const u = b.userData, z = f.it.size, s = f.s;
      if (s === 1) { if (!f.after || f.after >= T.rest || !out) return 1; const k = f.after / T.rest; b.rotation.z = Math.sin(k * Math.PI * 2) * (1 - k) ** 2 * -0.045; b.position.y = Math.sin(Math.min(k * 1.7, 1) * Math.PI) * 0.22; return 1; }
      const fit = Math.min(1, (z.w - 1) / u.width, (z.d - 0.9) / u.depth, (z.h - 1.2) / u.height), cam = row.studio.camera, home = seen(cam, b.position), ry = b.rotation.y;
      const box = seen(camera, at.set(f.it.x, f.it.y + 0.3 - deep * f.off, f.z)), // in the air it no longer follows its box, which goes on sinking
        e = smooth(0.1, 1, s), w = mix(s > 0.1 ? (s - 0.1) / 0.9 : 0, e, 0.6), u1 = s ** 0.8, high = Math.max((f.box.cut + 3) * box.k * 1.35, S.H * T.high) * 4 * u1 * (1 - u1);
      const x = mix(box.x, home.x, w), k = Math.exp(mix(Math.log(box.k * fit), Math.log(home.k), w ** 1.25)), lowest = now.insets.top + 6 + (u.height * 1.04 + 0.6) * k, over = mix(box.y, home.y, w) - high - lowest;
      const y = lowest + (over + Math.hypot(over, 24 * Math.sin(Math.PI * s))) / 2; // its top never reaches the header's words: it slows down under them
      const lean = Math.sin(Math.min(s * 1.05, 1) * Math.PI) * Math.sign(home.x - box.x || 1) * 0.16, twist = mix(0, ry, w);
      const foot = camera.position.y + (S.H * S.EYE - y) / S.ppc * (S.dist - f.z) / S.dist; // its height in the shelf, at the depth of its box
      if (foot < f.it.y + f.box.cut + 1.1) { b.visible = false; if (!f.shut) { const c = S.ppc * S.dist / (S.dist - f.z); f.pose = { x: f.it.x + (x - box.x) / c, y: foot, z: f.z, k: k / c, ry: f.it.yaw }; inside.push(f); } return 0; }
      // the same place on the screen, seen by the camera of the row
      const far = H2() / (k * tan()), pitch = -cam.rotation.x, down8 = Math.atan((y - S.H * S.EYE) / S.ppc / S.dist), down9 = Math.atan((y - H2()) / H2() * tan());
      b.position.set((x - S.H * wide() / 2) / k, (H2() - y) / k, -far).applyMatrix4(cam.matrixWorld); b.scale.setScalar(1); b.rotation.set(mix(down8 - down9, 0, w), twist, -lean); return smooth(9, 0.5, b.position.y) * smooth(0.6, 1, s);
    }

    /** The picture: the room of the row over the roof, the furniture under it, the bottles in front of both. */
    function paint() {
      const { scene: room, camera: cam } = row.studio, line = Math.min(Math.max(Math.round(roofLine()), 0), size.y), bg = room.background, flying = new Set(flyers.map((f) => f.b).filter(Boolean)), was = new Map(row.line.children.map((b) => [b, b.visible]));
      renderer.autoClear = false; renderer.setScissorTest(false); renderer.clear(true, true, true); renderer.setScissorTest(true);
      if (line > 0) { for (const b of flying) b.visible = false; renderer.setScissor(0, size.y - line, size.x, line); renderer.render(room, cam); }
      if (line < size.y) { renderer.setScissor(0, 0, size.x, size.y - line); renderer.render(scene, camera); }
      renderer.setScissorTest(false);
      for (const f of inside) { const { b, pose } = f, [p, q, k] = [b.position.clone(), b.rotation.clone(), b.scale.x]; b.position.set(pose.x, pose.y, pose.z); b.rotation.set(0, pose.ry, 0); b.scale.setScalar(pose.k); b.visible = true; renderer.render(b, camera); b.visible = false; b.position.copy(p); b.rotation.copy(q); b.scale.setScalar(k); }
      renderer.clear(false, true, false); room.background = null; row.set3d.visible = false; for (const b of row.line.children) b.visible = flying.has(b) && was.get(b); renderer.render(room, cam);
      for (const [b, x] of was) b.visible = x; row.set3d.visible = true; room.background = bg; renderer.autoClear = true;
    }
    function end() {
      for (const f of flyers) { scene.remove(f.g); f.g.children.forEach((x) => x.geometry.dispose()); f.m.material.uniforms.uIn.value = 1; if (f.b) delete f.b.userData.light; } for (const m of hidden) m.visible = true;
      scene.remove(crown); crown.geometry.dispose(); S.fascia.visible = true; row.set3d.position.y = 0; row.root.style.opacity = ''; row.studio.paint(null);
    }
    return { to, set, air, paint, end, flyers, all, get time() { return time; }, get sunk() { return sunk; }, get inside() { return inside; }, lineAt: roofLine };
  }

  // ---------------------------------------------------------------- switching
  const cover = document.createElement('div'); cover.className = 's21cover'; cover.onpointerdown = (e) => { e.preventDefault(); finish(); };
  /** Leaves one of the two on the screen and the other asleep. */
  function rest(to) {
    showing = to; const isRow = to === 'row'; cover.remove(); studio.sleep(isRow); row?.studio.sleep(!isRow);
    if (row) row.root.style.visibility = isRow ? '' : 'hidden';
    if (isRow) row.run(); else { renderer.setClearColor(S.tone()); S.look(); studio.moved(); } if (tones[to]) host.tone?.(tones[to]);
  }
  function finish() { if (!flight) return; const { to } = flight; flight.end(); flight = null; stopClock?.(); stopClock = null; row.apply(); rest(to); }
  let stopClock = null, clockAt = 0;
  /** What is on the screen now, as a plain picture. */
  function still() { const c = renderer.domElement, old = document.createElement('canvas'); old.className = 's21old'; old.width = c.width; old.height = c.height; (showing === 'row' ? row.studio : studio).draw(1); old.getContext('2d').drawImage(c, 0, 0); return old; }
  function fade(to) { // one picture melts into the other
    const old = still(); el.insertBefore(old, style);
    rest(to); (to === 'row' ? row.studio : studio).draw(4); const a = old.animate({ opacity: [1, 0] }, { duration: 150, easing: 'linear', fill: 'forwards' }); a.onfinish = a.oncancel = () => old.remove();
  }
  /** The lamp's shadows stay as they are with every box closed: open ones would throw slanted shadows over the boxes below. Drawn once, one pixel wide. */
  function shadows() { if (!renderer.shadowMap.needsUpdate) return; renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, camera); renderer.setScissorTest(false); }
  async function go(to) {
    if (flight) finish(); if (to === (asked ?? showing)) return; asked = to;
    if (to === showing) { asked = null; return; }
    if (held) { host.close(); hold(null); side().open(null); } for (let i = 0; i < 90 && (S.hero || row?.hand.value > 0.003); i++) await wait(16);
    if (dead || asked !== to) return;
    if (to === 'row') { S.halt(); if (!row) await (making ??= makeRow()); if (dead || asked !== to) return; await ready(top()); if (dead || asked !== to) return; }
    start(to);
  }
  function start(to) {
    asked = null; if (to === 'row') { S.halt(); row.at.jump(top()); } else { const id = list()[row.front()]?.id; row.at.jump(row.front()); if (id) S.go(id); kept = id ? { id, scroll: S.scroll } : null; }
    if (calm() || !list().length) return fade(to);
    studio.sleep(true); row.studio.sleep(false); row.root.style.visibility = ''; S.look(); shadows(); flight = makeFlight(to); el.insertBefore(cover, style); row.studio.paint(flight.paint); flight.set(0); row.apply(); clockAt = 0;
    stopClock = row.studio.onFrame((_, t) => { if (!flight) return false; const ms = clockAt ? Math.min(t - clockAt, 100) : 0; clockAt = t; if (flight.frozen) return; if (flight.time + ms >= flight.all) { finish(); return false; } flight.set(flight.time + ms); row.apply(); });
  }
  const sizes = new ResizeObserver(() => { const s = el.clientWidth + 'x' + el.clientHeight; if (size !== s) { size = s; finish(); } }); let size = el.clientWidth + 'x' + el.clientHeight; sizes.observe(el); fill();
  if (host.mode === 'row' && list().length) { asked = 'row'; await makeRow(); if (host.front) row.at.jump(Math.max(index(host.front), 0)); await ready(row.front()); asked = null; if (!dead) rest('row'); }
  if (host.scroll) S.setScroll(host.scroll);
  prepare();

  const api = {
    set(c) {
      finish(); Object.assign(now, c); if (c.bottles) { turn = 0; kept = null; } const mine = (side) => ('insets' in c ? { ...c, insets: insetsFor(side) } : c);
      shelf.set(mine('shelf')); row?.set(mine('row')); if (row?.studio.asleep === false) row.studio.moved(); fill();
    },
    go, still,
    open(id, px) { finish(); hold(id ?? null); side().open(id, px); },
    /** Out of sight: nothing is drawn or prepared until it is back. */
    away(yes) { if (away === yes) return; away = yes; finish(); side() === row ? row.studio.sleep(yes) : studio.sleep(yes); if (!yes) side() === row ? row.studio.moved() : studio.moved(); },
    /** To open it again as it was. */
    where: () => ({ scroll: S.scroll, front: row ? list()[row.front()]?.id : undefined }),
    studio, quiet: () => !dead && !away && !asked && !held && !document.hidden && free(),
    show(ids) { finish(); shelf.show(ids); row?.show(ids); },
    dispose() { dead = true; sizes.disconnect(); if (flight) { flight.end(); flight = null; } removeEventListener('pointerdown', down, true); for (const k of ['pointerup', 'pointercancel']) removeEventListener(k, up, true); row?.dispose(); row = null; shelf.dispose(); for (const x of [list21, style, cover]) x.remove(); el.querySelector('.s21old')?.remove(); },
    // for tests
    _: { shelf, go, top, finish, start, get row() { return row; }, get showing() { return showing; }, get flight() { return flight; }, get asked() { return asked; }, ready, free, async rowReady() { while (!row || !turn) await wait(50); } },
  };
  el.shelf = api; return api; // on its element, so the tests find it
}
