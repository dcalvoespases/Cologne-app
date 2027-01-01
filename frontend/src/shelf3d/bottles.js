// @ts-nocheck
// makeBottle(b) builds one cologne. The famous ones are modelled by hand (KNOWN); anything else gets a bottle from FAMILIES, by its shape, colour and name.
import * as THREE from 'three';
import { oval, roundRect, poly, ngon, straight, curve, chamfer, loft, paint, join } from './shapes.js';
import { glassMaterial, solidMaterial, lit, lost } from './materials.js';

// ---------------------------------------------------------------- letters
const FONTS = { grotesk: 'Familjen Grotesk', didone: 'Bodoni Moda', future: 'Jost', type: 'Courier Prime', wide: 'Michroma' };
const FALLBACK = { grotesk: 'sans-serif', didone: 'Didot, "Times New Roman", serif', future: 'Futura, sans-serif', type: 'monospace', wide: 'sans-serif' };

// Draws one line of text centred on x, y (in cm), shrunk if it is wider than `fit`. size: height of a capital letter, in cm.
function line(ctx, text, x, y, size, { font = 'grotesk', weight = 500, track = 0, color = '#111', align = 'center', fit = 99, squeeze = 1 } = {}) {
  const px = size / 0.7; ctx.font = `${weight} 100px "${FONTS[font]}", ${FALLBACK[font]}`; ctx.letterSpacing = `${track * 100}px`;
  const k = Math.min(1, fit / ((ctx.measureText(text).width - track * 100) * px / 100 * squeeze)); // track after the last letter is not ink
  ctx.save(); ctx.translate(x + (align === 'center' ? track * px * k / 2 : 0), y + size * k / 2); ctx.scale(px * k / 100 * squeeze, px * k / 100);
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color; ctx.fillText(text, 0, 0); ctx.restore(); return k;
}
function canvasTexture(w, h, dense, draw, data = false) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * dense); c.height = Math.ceil(h * dense);
  const ctx = c.getContext('2d', { willReadFrequently: data }); ctx.scale(c.width / w, c.height / h); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = true;
  return t; // colours are turned into light inside the shader, after undoing the premultiplied alpha, so thin letters keep their colour
}

// ---------------------------------------------------------------- parts
const cyl = (dia, h, y, m = {}, bevel = 0.1) => paint(loft(oval(dia, dia, m.seg ?? 40), straight(y, y + h, m.under ?? 0.04, bevel, 4)), m);
const block = (w, h, d, y, m = {}, corner = 0.18, bevel = 0.1) => paint(loft(roundRect(w, d, corner), straight(y, y + h, m.under ?? 0.05, bevel, 4)), m);
const turned = (dia, side, m = {}, round = null) => paint(loft(oval(dia, dia, m.seg ?? 40), round === null ? curve(side, 6) : chamfer(side, round, m.steps ?? 2)), m);
const ball = (dia, y, m = {}, squash = 1) => paint(new THREE.SphereGeometry(dia / 2, m.seg ?? 32, (m.seg ?? 32) * 0.6 | 0).scale(1, squash, 1).translate(0, y, 0), m);

const METAL = {
  steel: { color: '#c9cacc', metal: 1, rough: 0.16 }, brushed: { color: '#b9babd', metal: 1, rough: 0.3, brush: 0.8 }, chrome: { color: '#e4e5e8', metal: 1, rough: 0.05 },
  gold: { color: '#e2b45c', metal: 1, rough: 0.18 }, brass: { color: '#c99a4a', metal: 1, rough: 0.28, brush: 0.6 }, gunmetal: { color: '#55565a', metal: 1, rough: 0.26, brush: 0.4 }, copper: { color: '#d08a63', metal: 1, rough: 0.2 },
  black: { color: '#0b0b0d', metal: 0, rough: 0.12 }, matt: { color: '#17181a', metal: 0, rough: 0.5 }, stone: { color: '#8d8a84', metal: 0, rough: 0.75 }, wood: { color: '#7a4c2a', metal: 0, rough: 0.5, brush: -1 }, ivory: { color: '#e9e4d8', metal: 0, rough: 0.35 },
};

// The glass of a bottle. Sizes in cm; wall: how thick the sides are; base and top: the solid glass under and over the liquid.
function glassBody({ shape = 'slab', w, h, d, corner = 0.6, edge = 0.2, wall = 0.42, front = wall, base = 1.2, top = 0.45, inner = 0.6, liquid = '#f2e2b0', depth = d - front * 2, tint = '#eef6f3', coat, frost, relief, tube, core, outline, profile, melt, neck, y = 0, centre = h / 2, hollow, full, empty }, left, hero) {
  let g, q = [0, 0, 0], ro = Math.min(corner, 0.7);
  const side = profile ?? straight(0, h, edge, edge, hero ? 7 : 4);
  if (outline) g = loft(outline, side, { melt, neck });
  else if (shape === 'round') { g = loft(oval(w, d, hero ? 96 : 52), side, { melt, neck }); q = [1, 0, 1]; ro = edge; }
  else if (shape === 'disc') {
    g = loft(oval(w, w, hero ? 112 : 64), profile ?? straight(-d / 2, d / 2, edge, edge, hero ? 8 : 5)).rotateX(Math.PI / 2).translate(0, w / 2, 0); q = [1, 1, 0]; ro = edge;
    const p = g.attributes.position, n = g.attributes.normal, cut = w * 0.045; // a flat foot, so it stands
    for (let i = 0; i < p.count; i++) if (p.getY(i) < cut) { p.setY(i, cut); if (n.getY(i) < -0.75) n.setXYZ(i, 0, -1, 0); }
    g.translate(0, -cut, 0); h = w - cut;
  } else g = loft(roundRect(w, d, corner, hero ? 10 : 5, melt ? 6 : 0), side, { melt, neck });
  if (shape === 'egg') q = [1, 1, 1];
  const inH = [w / 2 - wall, (h - base - top) / 2, d / 2 - front]; let inY = base + inH[1];
  if (hollow) { inH.splice(0, 3, ...hollow.slice(0, 3)); inY = hollow[3]; }
  const level = full ? 1e3 : empty ? -1e3 : inY - inH[1] + inH[1] * 2 * 0.95 * left;
  const m = glassMaterial({ out: [w / 2, h / 2, d / 2], outY: centre, in: inH, inY, q, ro, ri: Math.min(inner, inH[0] * 0.95, inH[1] * 0.95, inH[2] * 0.95), level, liquid: lost(liquid, depth), glass: lost(tint, 7), coat, frost, relief, tube, core }, { hero });
  const mesh = lit(new THREE.Mesh(g, m)); mesh.name = 'glass'; mesh.position.y = y; mesh.userData = { floor: inY - inH[1], tall: full || empty ? 0 : inH[1] * 1.9 }; return mesh;
}
// Print or a label on the front. bend: radius of the wall it follows; without it, flat.
function label({ w, h, y, x = 0, z, bend = 0, draw, ink = [0, 0.4, 0], flips, turn = 0 }, dense) {
  const g = new THREE.PlaneGeometry(w, h, bend ? 20 : 1, 1), p = g.attributes.position, n = g.attributes.normal;
  if (bend) for (let i = 0; i < p.count; i++) { const a = p.getX(i) / bend; p.setXYZ(i, Math.sin(a) * bend, p.getY(i), Math.cos(a) * bend - bend); n.setXYZ(i, Math.sin(a), 0, Math.cos(a)); }
  g.translate(x, y, z + 0.012); if (turn) g.rotateY(turn);
  const mesh = lit(new THREE.Mesh(paint(g, { color: '#fff', shade: 0 }), solidMaterial({ map: canvasTexture(w, h, dense, draw), ink, flips }))); mesh.name = 'label'; return mesh;
}

// Pressed or engraved patterns: draw heights in grey (white is up); it becomes the way the surface leans.
const reliefs = new Map();
function relief(key, w, h, k, draw, dense = 44) {
  if (reliefs.has(key)) return reliefs.get(key);
  const t = canvasTexture(w, h, dense, (ctx) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = ctx.fillStyle = '#fff'; ctx.lineCap = 'butt'; draw(ctx, w, h); }, true);
  const c = t.image, W = c.width, H = c.height, ctx = c.getContext('2d'), im = ctx.getImageData(0, 0, W, H), d = im.data;
  let a = new Float32Array(W * H), b = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
  for (let pass = 0; pass < 2; pass++) { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; b[i] = (a[i] * 2 + a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) / 6; } [a, b] = [b, a]; } // soft shoulders
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, l = x ? i - 1 : i, r = x < W - 1 ? i + 1 : i, u = y ? i - W : i, v = y < H - 1 ? i + W : i; d[i * 4] = 127.5 + (a[l] - a[r]) * 127; d[i * 4 + 1] = 127.5 + (a[v] - a[u]) * 127; d[i * 4 + 2] = a[i] * 255; d[i * 4 + 3] = 255; }
  ctx.putImageData(im, 0, 0); t.premultiplyAlpha = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  const out = { map: t, w, h, k }; reliefs.set(key, out); return out;
}
const strokes = (c, w, list) => { c.lineWidth = w; for (const pts of list) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } };
const ring = (c, x, y, r, w) => { c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };

// ---------------------------------------------------------------- the famous ones
// Shapes, colours and proportions from the real bottles; the words are set in our own letters and no logo is drawn.
const cutCorners = (w, d, c) => [[w / 2, d / 2 - c], [w / 2, -d / 2 + c], [w / 2 - c, -d / 2], [-w / 2 + c, -d / 2], [-w / 2, -d / 2 + c], [-w / 2, d / 2 - c], [-w / 2 + c, d / 2], [w / 2 - c, d / 2]];
// Which colognes get them is said in data.ts.
const KNOWN = {
  sauvage: () => ({
    glass: [{ shape: 'round', w: 6.1, h: 9.9, d: 6.1, edge: 0.34, wall: 0.36, base: 1.55, top: 0.3, liquid: '#a8cdea', depth: 5, coat: { low: '#5f9fd0', high: '#03060f', a: 0, b: 0.992, from: 1.7, to: 7.6, body: 0.5 } }],
    solids: [cyl(3.3, 0.45, 9.85, METAL.chrome), cyl(4.05, 0.75, 10.2, METAL.black, 0.12), cyl(3.92, 0.12, 10.9, METAL.black, 0.02), cyl(4.05, 2.9, 11.0, METAL.black, 0.16)],
    labels: [{ w: 5.2, h: 1.1, y: 7.1, z: 3.05, bend: 3.05, draw: (c, w, h) => line(c, 'SAUVAGE', w / 2, h / 2, 0.66, { font: 'didone', color: '#fff', track: 0.05 }) },
      { w: 3, h: 1, y: 2.85, z: 3.05, bend: 3.05, draw: (c, w, h) => line(c, 'Dior', w / 2, h / 2, 0.62, { font: 'didone', color: '#fff', track: 0.02 }) }], height: 13.9,
  }),
  gio: () => ({
    glass: [{ w: 7, h: 9.6, d: 3.5, corner: 1.15, profile: straight(0, 9.6, 0.4, 0.95, 6), wall: 0.55, base: 1.0, top: 0.9, inner: 1.1, liquid: '#e7ead2', depth: 4, tint: '#e4f0ea', frost: 0.86, tube: { a: 0.12 } }],
    solids: [cyl(3.15, 0.62, 9.55, { ...METAL.brushed, color: '#a39c93' }, 0.05), cyl(2.95, 0.1, 10.15, METAL.gunmetal, 0.02), cyl(3.15, 2.85, 10.24, { ...METAL.brushed, color: '#aaa39a' }, 0.09)],
    labels: [{ w: 5.4, h: 3.8, y: 6, z: 1.75, draw: (c, w) => { const o = { font: 'didone', color: '#3c3d3d', weight: 500 }; line(c, 'ACQUA DI', w / 2, 0.5, 0.62, { ...o, fit: 4 }); line(c, 'GIÒ', w / 2, 2.0, 1.2, { ...o, weight: 700, fit: 4.1, squeeze: 1.2 }); line(c, 'GIORGIO ARMANI', w / 2, 3.15, 0.42, { ...o, fit: 4 }); } },
      { w: 4, h: 0.6, y: 1.05, z: 1.75, draw: (c, w, h) => line(c, 'POUR HOMME', w / 2, h / 2, 0.34, { font: 'didone', color: '#3c3d3d', fit: 3.2 }) }], height: 13.1,
  }),
  khamrah: () => {
    const cut = (c, w, h) => { c.lineWidth = 0.16; for (let i = -12; i < 14; i++) { const x = i * 0.62; strokes(c, 0.17, [[[x, h], [x + h * 0.55, h * 0.45]]]); if (i % 2) strokes(c, 0.12, [[[x + h * 0.7, h * 0.52], [x + h * 0.2, 0]]]); } };
    const cap = { outline: poly(cutCorners(5.9, 5.9, 0.55), 0.16), w: 5.9, d: 5.9, corner: 0.5, wall: 0.55, front: 0.55, base: 0.15, top: 0.75, inner: 0.5, liquid: '#ffffff', tint: '#f3f0e6', tube: { a: 0 }, empty: true };
    return {
      glass: [{ ...cap, w: 6.6, d: 6.6, outline: poly(cutCorners(6.6, 6.6, 0.5), 0.16), h: 6.5, edge: 0.16, wall: 0.5, front: 0.5, base: 1.1, top: 0.35, empty: false, liquid: '#d08430', depth: 5.6, tint: '#f1ede2', relief: relief('khamrah', 6.6, 6.5, 0.85, cut), tube: { a: 0.3 } },
        { ...cap, h: 4.1, y: 6.6, edge: 0.3, relief: relief('khamrah-cap', 5.9, 4.1, 0.85, cut) }],
      solids: [cyl(2.4, 0.5, 6.4, METAL.gold), cyl(1.5, 2.2, 6.8, METAL.gold)],
      labels: [{ w: 2.6, h: 2.8, x: 1.25, y: 2.95, z: 3.32, ink: [1, 0.3, 0.2], draw: (c, w, h) => { plate(c, w, h, '#f0c268'); line(c, 'KHAMRAH', w / 2, 1.1, 0.34, { font: 'future', weight: 600, color: '#3a2205', track: 0.06, fit: 2.1 }); line(c, 'LATTAFA', w / 2, 1.95, 0.22, { font: 'future', color: '#3a2205', track: 0.12 }); } }], height: 10.7,
    };
  },
  eros: () => ({
    glass: [{ w: 7.7, h: 9.3, d: 3.7, corner: 0.35, edge: 0.18, wall: 0.4, base: 0.75, top: 0.4, liquid: '#1d8d99', depth: 3, tint: '#5cc3c8', coat: { low: '#0a8fa0', high: '#066a7c', a: 0.66, b: 0.8, from: 0, to: 9, body: 0.4 }, tube: { a: 0.1 },
      relief: relief('eros', 7.7, 9.3, 1.5, (c, w, h) => {
        const key = (x, y, n, dx, dy) => { const t = 0.46; for (let i = 0; i < n; i++) { const ox = x + i * dx * 4 * t, oy = y + i * dy * 4 * t, q = (a, b) => (dx ? [ox + a * t, oy + b * t] : [ox + b * t, oy + a * t]); strokes(c, 0.17, [[q(0, 3), q(0, 0), q(3.1, 0), q(3.1, 2.2), q(1.2, 2.2), q(1.2, 1.1), q(2, 1.1)], [q(0, 3), q(4, 3)]]); } };
        for (const y of [0.32, h - 1.72]) key(0.3, y, 4, 1, 0); for (const x of [0.32, w - 1.72]) key(x, 2, 3, 0, 1);
        for (const [r, l] of [[1.9, 0.13], [1.62, 0.07]]) ring(c, w / 2, h / 2 - 0.75, r, l);
        for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; for (const [r, t] of [[1.32, 0.5], [1.05, -0.5]]) { c.save(); c.translate(w / 2 + Math.cos(a) * r, h / 2 - 0.75 + Math.sin(a) * r); c.rotate(a + 1.57 + t); c.beginPath(); c.ellipse(0, 0, 0.2, 0.075, 0, 0, 7); c.fill(); c.restore(); } } // a laurel wreath
        c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 0.28 : 0.72; c.lineTo(w / 2 + Math.cos(a) * r, h / 2 - 0.75 + Math.sin(a) * r); } c.fill();
      }) }],
    solids: [cyl(2.7, 0.42, 9.28, METAL.gold), cyl(2.9, 2.5, 9.72, { color: '#0b6f86', metal: 1, rough: 0.2, brush: 0.25 }, 0.05), cyl(3.0, 0.3, 12.2, METAL.gold, 0.08), turned(2.6, [[-0.02, 12.48], [-0.2, 12.72], [-0.75, 12.9], [-1.28, 12.94]], METAL.gold)],
    labels: [{ w: 4.2, h: 1.9, y: 2.62, z: 1.85, ink: [1, 0.25, 0], draw: (c, w) => { const o = { font: 'future', weight: 600, color: '#f0cf62', track: 0.06 }; line(c, 'VERSACE', w / 2, 0.42, 0.5, { ...o, fit: 3.3 }); line(c, 'EROS', w / 2, 1.1, 0.46, { ...o, fit: 2.6 }); line(c, 'EAU DE TOILETTE', w / 2, 1.65, 0.18, { ...o, weight: 400 }); } }], height: 12.95,
  }),
  million: () => ({
    glass: [], size: [5.3, 3.1], ground: '#d8b05a',
    solids: [block(5.3, 13.4, 1.7, 0, { color: '#e6ad48', metal: 1, rough: 0.14, brush: 0.1 }, 0.42, 0.34).translate(0, 0, 0.7), block(4.9, 13.0, 1.6, 0.12, { color: '#0d0a08', rough: 0.08 }, 0.4, 0.3).translate(0, 0, -0.75)],
    relief: relief('million', 5.3, 13.4, 1.6, (c, w, h) => {
      const o = { font: 'didone', weight: 700, color: '#fff' };
      strokes(c, 0.12, [[[w / 2 - 0.62, 4.45], [w / 2 - 0.12, 3.95], [w / 2 + 0.3, 3.95], [w / 2 + 0.3, 5.5], [w / 2 + 0.75, 5.5], [w / 2 + 0.75, 5.9], [w / 2 - 0.75, 5.9], [w / 2 - 0.75, 5.5], [w / 2 - 0.3, 5.5], [w / 2 - 0.3, 4.6], [w / 2 - 0.62, 4.75], [w / 2 - 0.62, 4.4]], [[w / 2, 4.3], [w / 2, 5.6]]]); line(c, 'MILLION', w / 2, 6.65, 0.66, { ...o, track: 0.03, fit: 3.7 });
      for (const m of [-1, 1]) { c.lineWidth = 0.1; c.beginPath(); c.arc(w / 2 + m * 0.62, 7.95, 0.34, m > 0 ? 2.2 : 0.94, m > 0 ? 7.4 : -4.26, m < 0); c.stroke(); strokes(c, 0.08, [[[w / 2 + m * 1.15, 7.95], [w / 2 + m * 1.85, 7.95]]]); }
      strokes(c, 0.09, [[[w / 2, 7.5], [w / 2 + 0.2, 7.95], [w / 2, 8.4], [w / 2 - 0.2, 7.95], [w / 2, 7.5]]]);
      line(c, 'rabanne', w / 2, 12.2, 0.5, { font: 'grotesk', weight: 700, color: '#fff', track: 0.08, fit: 3.2 });
    }, 60),
    labels: [{ w: 0.6, h: 1.1, y: 11.6, z: 1.56, draw: (c, w, h) => { c.fillStyle = '#120c04'; c.beginPath(); c.roundRect(0.16, 0.1, 0.28, 0.9, 0.14); c.fill(); } }], height: 13.4,
  }),
  tobacco: () => ({
    glass: [{ w: 4.9, h: 7.4, d: 3.3, corner: 0.42, profile: chamfer([[-0.3, 0], [0, 0.12], [0, 6.35], [-0.55, 6.72], [-0.62, 7.4]], 0.14, 3), wall: 0.36, base: 0.85, top: 1.1, inner: 0.5, liquid: '#5a2c0d', depth: 3, tint: '#8a5a34', coat: { low: '#3a1d0c', high: '#1c0d06', a: 0.72, b: 0.92, from: 0.4, to: 6.5, body: 0.35 } }],
    solids: [paint(loft(roundRect(3.3, 2.1, 0.22), chamfer([[-0.1, 7.38], [0, 7.44], [-0.06, 8.6], [0.62, 9.15], [0.66, 9.75], [0.5, 9.82]], 0.09, 3)), { color: '#22130c', rough: 0.09 })],
    labels: [{ w: 3.7, h: 3.7, y: 3.95, z: 1.65, ink: [1, 0.3, 0.15], draw: (c, w, h) => { plate(c, w, h, '#f0c66e'); const o = { font: 'future', weight: 600, color: '#160d06', track: 0.02 }; line(c, 'TOM FORD', w / 2, 0.72, 0.36, { ...o, fit: 2.8 }); line(c, 'TOBACCO', w / 2, 1.55, 0.36, { ...o, fit: 2.6 }); line(c, 'VANILLE', w / 2, 2.05, 0.36, { ...o, fit: 2.6 }); line(c, 'EAU DE PARFUM', w / 2, 2.75, 0.19, { ...o, weight: 400 }); line(c, '50 ML', w / 2, 3.08, 0.19, { ...o, weight: 400 }); } }], height: 9.85,
  }),
  cdni: () => {
    const satin = { color: '#45464a', metal: 0, rough: 0.4 }, z = 1.78, steel = { ...METAL.steel, shade: 0 };
    const links = Array.from({ length: 7 }, (_, i) => paint(new THREE.TorusGeometry(0.12, 0.034, 5, 10).scale(1, 1.35, 1).rotateY(i % 2 ? 1.2 : 0.3).translate(0, 8.75 - i * 0.27, z + 0.06), { color: '#85878b', metal: 1, rough: 0.2, shade: 0 }));
    return {
      glass: [], size: [7, 3.5], ground: '#444', relief: relief('cdni', 7, 9, 0.8, (c, w) => line(c, 'ARMAF', w / 2, 3.35, 0.5, { font: 'wide', color: '#fff', fit: 1.9 }), 60),
      solids: [block(7, 9, 3.5, 0, satin, 0.32, 0.18), block(3.4, 0.5, 2.6, 9, { ...METAL.matt, rough: 0.3 }, 0.3, 0.05), block(4.1, 2.5, 3, 9.62, satin, 0.12, 0.07), ...links,
        paint(loft(oval(2.7, 2.7, 40), straight(-0.13, 0.13, 0.05, 0.07, 2)).rotateX(Math.PI / 2).translate(0, 5.6, z + 0.1), { color: '#6d6f73', metal: 1, rough: 0.3, shade: 0 }),
        ...[[1.65, 11.6, 1.5], [-1.5, 10.1, 1.5]].map(([x, y, q]) => paint(new THREE.OctahedronGeometry(0.17, 1).scale(1, 1, 0.6).translate(x, y, q), steel)), paint(new THREE.OctahedronGeometry(0.15, 1).scale(1, 1, 0.6).translate(0.78, 4.85, z + 0.24), steel)].map((g) => (g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]))),
      labels: [{ w: 6.4, h: 0.8, y: 1.05, z: 1.75, draw: (c, w, h) => line(c, 'club de nuit intense man', w / 2, h / 2, 0.36, { weight: 500, color: '#fff', fit: 5.9 }) }], height: 12.1,
    };
  },
  aventus: () => ({
    glass: [{ w: 7.3, h: 9.9, d: 3.5, corner: 0.95, profile: chamfer([[-0.4, 0], [0, 0.22], [0, 7.0], [-0.55, 8.0], [-1.5, 8.6], [-1.55, 9.9]], 0.5, 5), melt: (y) => THREE.MathUtils.smoothstep(y, 7.0, 8.9), neck: 1.05, wall: 0.5, base: 1.15, top: 2.4, inner: 0.7, liquid: '#e9edd8', depth: 4, tint: '#eaf4f0' }],
    solids: [cyl(1.75, 0.55, 9.75, METAL.chrome), paint(loft(roundRect(1.9, 1.7, 0.45), chamfer([[-0.08, 10.25], [0, 10.32], [0.42, 12.7], [0.2, 13.25], [-0.35, 13.5]], 0.16, 4)), { ...METAL.black, rough: 0.06 }),
      paint(loft(roundRect(7.36, 3.56, 0.98), [[0, 1.35, 1, 0], [0, 5.35, 1, 0]], { openTop: true, openBottom: true }), { color: '#101112', metal: 0.2, rough: 0.34, brush: 1, shade: 0 })],
    labels: [{ w: 5, h: 2.7, y: 3.35, z: 1.79, ink: [1, 0.3, 0.3], draw: (c, w, h) => { plate(c, w, h, '#ccd0d4', '#1a1b1c'); for (let i = 0; i < 5; i++) { c.save(); c.translate(w / 2, 0.98); c.rotate((i - 2) * 0.42); c.fillStyle = '#1b1c1d'; c.beginPath(); c.ellipse(0, -0.3, 0.07, 0.24, 0, 0, 7); c.fill(); c.restore(); } line(c, 'AVENTUS', w / 2, 1.72, 0.42, { font: 'wide', color: '#141516', fit: 3.7 }); } },
      { w: 5, h: 1, y: 6.35, z: 1.75, flips: true, draw: (c, w, h) => line(c, 'CREED', w / 2, h / 2, 0.66, { font: 'wide', color: '#17181a', track: 0.06, fit: 4.4 }) }], height: 13.5,
  }),
  terre: () => ({
    glass: [{ w: 6.7, h: 9.7, d: 3.6, corner: 0.42, edge: 0.14, wall: 0.55, front: 0.5, base: 1.75, top: 0.5, inner: 0.95, liquid: '#f2dca0', coat: { low: '#f5921e', high: '#fff', a: 0.6, b: 0, from: 0, to: 1.9, body: 0.06 } }],
    solids: [block(6.72, 0.16, 3.62, 9.62, METAL.chrome, 0.42, 0.06), cyl(1.95, 0.95, 9.75, METAL.chrome), cyl(2.45, 2.5, 10.6, { ...METAL.matt, rough: 0.42 }, 0.08)],
    labels: [{ w: 5, h: 1.9, y: 6.5, z: 1.8, draw: (c, w) => { const o = { font: 'future', weight: 400, color: '#7c3216', track: 0.02 }; line(c, 'TERRE', w / 2 - 0.55, 0.55, 0.5, o); line(c, "D'HERMÈS", w / 2 + 0.3, 1.22, 0.5, o); } }], height: 13.1,
  }),
  homme: () => ({
    glass: [{ w: 6.7, h: 8.9, d: 3.5, corner: 0.3, edge: 0.14, wall: 0.5, front: 0.5, base: 1.0, top: 0.3, inner: 0.8, liquid: '#e08a10', tint: '#d8d2c8', tube: { r: 0.52, a: 1, color: '#040404', y: 2.0 } }],
    solids: [block(6.7, 0.1, 3.5, 8.88, METAL.gunmetal, 0.3, 0.02), block(6.72, 3.9, 3.52, 9.0, { color: '#0c0c0e', rough: 0.09 }, 0.3, 0.12)],
    labels: [{ w: 3.7, h: 3.7, y: 10.92, z: 1.76, ink: [0, 0.5, 0], draw: (c, w, h) => { c.fillStyle = '#030303'; c.fillRect(0, 0, w, h); const o = { font: 'didone', color: '#e9e9ea' }; line(c, 'DIOR', w / 2, 1.45, 0.72, { ...o, fit: 2.6 }); line(c, 'HOMME', w / 2, 2.3, 0.46, { ...o, fit: 2.7 }); } },
      { w: 3.6, h: 0.6, y: 1.72, z: 1.75, ink: [0, 0.4, 0], draw: (c, w, h) => line(c, 'INTENSE', w / 2, h / 2, 0.38, { font: 'didone', color: '#4d2b05', track: 0.06 }) }], height: 12.9,
  }),
  invictus: () => {
    const handle = (m) => { const p = [[2.7, 9.1], [3.2, 10.5], [3.85, 11.0], [4.12, 10.2], [4.0, 8.4], [3.55, 6.7], [2.95, 5.6], [2.58, 5.0]].map(([x, y]) => new THREE.Vector3(m * x, y, 0)); return paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 30, 0.27, 9).scale(1, 1, 1.5), { ...METAL.steel, rough: 0.14, shade: 0 }); };
    const r = (y) => 2.75 * Math.sqrt(Math.max(1 - ((y - 7.3) / 5.75) ** 2, 0)), cup = Array.from({ length: 11 }, (_, i) => { const y = 1.95 + i * 0.56, e = 0.02, k = (r(y + e) - r(y - e)) / (2 * e), l = Math.hypot(1, k); return [r(y) - 2.75, y, 1 / l, -k / l]; });
    return {
      glass: [{ shape: 'egg', w: 5.5, h: 11.5, d: 5.5, outline: oval(5.5, 5.5, 52), profile: cup, centre: 7.3, hollow: [2.4, 4.55, 2.4, 7.35], liquid: '#dcdcee', depth: 5, tint: '#f1f3f6', top: 0 },
        { shape: 'round', w: 3.9, h: 1.5, d: 3.9, edge: 0.26, wall: 1.9, front: 1.9, base: 0.7, top: 0.7, tint: '#f1f5f4', tube: { a: 0 } }],
      solids: [cyl(2.1, 0.55, 1.45, { ...METAL.chrome, seg: 32 }), turned(5.7, [[-0.2, 7.3], [0, 7.4], [0, 7.7], [-0.08, 7.76], [-0.08, 7.86], [0, 7.92], [0, 8.1], [-0.08, 8.16], [-0.08, 8.26], [0, 8.32], [0.02, 9.55], [-0.12, 9.7], [-0.5, 9.72]], { ...METAL.steel, rough: 0.12, brush: 0.2, seg: 36, steps: 1 }, 0.05), turned(4.4, [[-0.1, 9.7], [-0.5, 10.1], [-0.55, 10.5], [-0.1, 10.95], [-0.2, 11.05], [-0.9, 10.8]], { ...METAL.chrome, seg: 36, steps: 1 }, 0.12), handle(1), handle(-1), ...[1, -1].map((m) => ball(0.56, 5.0, { ...METAL.steel, rough: 0.14, shade: 0, seg: 12 }).scale(1, 1, 1.4).translate(m * 2.58, 0, 0))],
      labels: [{ w: 4.6, h: 0.8, y: 8.95, z: 2.86, bend: 2.86, draw: (c, w, h) => line(c, 'INVICTUS', w / 2, h / 2, 0.44, { font: 'future', weight: 600, color: '#2a2b2e', track: 0.08, fit: 3.1 }) }], height: 11.05, size: [8.4, 5.5], foot: [3.9, 3.9],
    };
  },
  ninepm: () => ({
    glass: [{ w: 6.1, h: 11.2, d: 3.1, corner: 0.95, edge: 0.34, wall: 0.52, front: 0.42, base: 0.55, top: 0.5, inner: 0.6, liquid: '#010101', depth: 0.6, full: true, tube: { a: 0 } }],
    solids: [cyl(2.1, 0.42, 11.15, METAL.brushed, 0.05), ball(3.0, 12.95, { ...METAL.steel, color: '#c4c3c1', rough: 0.22, brush: 0.25 })],
    labels: [{ w: 3.8, h: 5.6, y: 6.6, z: 1.55, draw: (c, w, h) => { const o = { font: 'didone', weight: 700, color: '#f7f7f5' }; line(c, '9', w / 2 + 0.15, h / 2, 4.9, { ...o, squeeze: 0.62 }); c.clearRect(0.4, 2.72, 1.62, 1.0); line(c, 'pm', 1.3, 3.05, 0.98, { ...o, squeeze: 0.55 }); } },
      { w: 3.4, h: 0.9, y: 1.7, z: 1.55, draw: (c, w) => { line(c, 'AFNAN', w / 2, 0.28, 0.3, { font: 'didone', color: '#eee' }); line(c, 'eau de parfum 100 ml', w / 2, 0.68, 0.15, { color: '#ddd', track: 0.04 }); } }], height: 14.45,
  }),
  santal: () => ({
    glass: [{ shape: 'round', w: 5.4, h: 7.9, d: 5.4, profile: straight(0, 7.9, 0.4, 1.35, 7), edge: 0.5, wall: 0.3, base: 0.75, top: 0.7, inner: 1.1, liquid: '#e2dcae', depth: 5, tint: '#eef3ee' }],
    solids: [cyl(2.2, 0.35, 7.85, METAL.gunmetal), cyl(2.85, 3.1, 8.15, { color: '#3a3b3d', metal: 1, rough: 0.34, brush: 0.9 }, 0.07)],
    labels: [{ w: 5.0, h: 3.9, y: 3.7, z: 2.71, bend: 2.71, ink: [0, 0.75, 0], draw: (c, w, h) => { paper(c, w, h, '#ece6d6'); const o = { font: 'type', color: '#22211e', align: 'left' }; line(c, 'SANTAL 33', 0.42, 0.72, 0.5, { ...o, weight: 700, fit: 4.1 }); line(c, 'LE LABO', 0.42, 1.38, 0.27, { ...o, weight: 700 }); ['eau de parfum', '100 ml / 3.4 fl.oz.', 'fresh, made by hand'].forEach((t, i) => line(c, t, 0.42, 2.05 + i * 0.44, 0.19, o)); c.fillStyle = '#22211e'; c.fillRect(0.42, 1.68, 4.1, 0.03); c.fillRect(0.42, 3.36, 4.1, 0.03); } }], height: 11.25,
  }),
  bleu: () => ({
    glass: [{ w: 6.4, h: 9.2, d: 3.5, corner: 0.34, edge: 0.16, wall: 0.4, front: 0.36, base: 0.95, top: 0.35, inner: 0.5, liquid: '#0e2a63', depth: 1.8, tint: '#7f97c4', coat: { low: '#0c1f49', high: '#04091a', a: 0.6, b: 0.93, from: 0, to: 8, body: 0.4 }, tube: { a: 0.08 } }],
    solids: [block(2.55, 0.36, 2.55, 9.18, METAL.steel, 0.3, 0.05), block(2.95, 2.9, 2.95, 9.56, { color: '#07090f', rough: 0.1 }, 0.3, 0.1)],
    labels: [{ w: 4.8, h: 2, y: 3.6, z: 1.75, draw: (c, w) => { const o = { font: 'future', weight: 600, color: '#eef1f6', track: 0.1 }; line(c, 'BLEU', w / 2, 0.55, 0.62, { ...o, fit: 3.6 }); line(c, 'DE CHANEL', w / 2, 1.35, 0.34, { ...o, fit: 3.6 }); } }], height: 12.5,
  }),
  saphir: () => ({
    glass: [{ w: 6.4, h: 8.3, d: 3.4, corner: 0.24, edge: 0.14, wall: 0.36, base: 0.6, top: 0.4, inner: 0.3, liquid: '#0c6a55', depth: 2.6, tint: '#2f9c86', coat: { low: '#0a5a4a', high: '#0a4a3e', a: 0.5, b: 0.6, from: 0, to: 8, body: 0.35 } }],
    solids: [cyl(2.9, 1.0, 8.28, METAL.gold, 0.05), paint(loft(poly(ngon(10, 4.6), 0.05, 1), chamfer([[-0.9, 9.3], [-0.1, 9.75], [0, 10.4], [-0.35, 11.2], [-1.0, 11.6]], 0.08, 2)), { color: '#08080a', rough: 0.07 }), cyl(2.4, 0.1, 11.58, METAL.gold, 0.03)],
    labels: [{ w: 5.7, h: 7.3, y: 4.15, z: 1.71, ink: [1, 0.3, 0.1], draw: (c, w, h) => { plate(c, w, h, '#f6d898', '#a97e34'); c.strokeStyle = '#b98d42'; for (const [x, y] of [[0.75, 0.75], [w - 0.75, 0.75], [0.75, h - 0.75], [w - 0.75, h - 0.75]]) for (let i = 0; i < 2; i++) { c.save(); c.translate(x, y); c.rotate(i * 0.785); c.lineWidth = 0.05; c.strokeRect(-0.36, -0.36, 0.72, 0.72); c.restore(); }
      c.lineWidth = 0.05; c.beginPath(); c.moveTo(0.75, h - 1.6); c.lineTo(0.75, 2.6); c.quadraticCurveTo(0.9, 1.5, w / 2, 0.75); c.quadraticCurveTo(w - 0.9, 1.5, w - 0.75, 2.6); c.lineTo(w - 0.75, h - 1.6); c.stroke();
      const o = { font: 'didone', weight: 700, color: '#5f430f' }; line(c, '766', w / 2, 2.55, 1.0, o); line(c, 'SAPHIR', w / 2, 3.85, 0.6, { ...o, fit: 3.8 }); line(c, 'MARIN', w / 2, 4.65, 0.6, { ...o, fit: 3.8 }); line(c, 'EQUIVALENZA', w / 2, 5.75, 0.2, { font: 'future', color: '#5f430f', track: 0.14 }); } }], height: 11.7,
  }),
};
// Typed by hand as "Sauvage"? It still gets its own bottle.

// ---------------------------------------------------------------- labels
const grain = (c, w, h, a) => { for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '60,40,20'},${a})`; c.fillRect(Math.random() * w, Math.random() * h, 0.03 + Math.random() * 0.12, 0.02); } };
function paper(c, w, h, color = '#f1ece0') { c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 6; c.fillStyle = color; c.beginPath(); c.roundRect(0.08, 0.06, w - 0.16, h - 0.16, 0.06); c.fill(); c.restore(); c.save(); c.clip(); grain(c, w, h, 0.05); c.restore(); }
function plate(c, w, h, color, edge = 'rgba(0,0,0,.45)') { c.fillStyle = edge; c.beginPath(); c.roundRect(0, 0, w, h, 0.08); c.fill(); c.fillStyle = color; c.beginPath(); c.roundRect(0.04, 0.04, w - 0.08, h - 0.08, 0.06); c.fill(); c.strokeStyle = edge; c.lineWidth = 0.025; c.strokeRect(0.17, 0.17, w - 0.34, h - 0.34); }
const light = (color) => { const k = new THREE.Color(color).convertLinearToSRGB(); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11; };
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
// "Bogoss Vibrant Leather Elixir" in two or three short lines
function lines(text, most = 3) {
  const words = text.split(/\s+/), longest = Math.max(9, ...words.map((w) => w.length)), out = ['']; for (const w of words) { if (out.at(-1) && (out.at(-1) + ' ' + w).length > longest && out.length < most) out.push(w); else out[out.length - 1] = (out.at(-1) + ' ' + w).trim(); } return out;
}

const LABELS = {
  // straight on the glass: the name as big as it fits, the maker under it
  print: ({ name, brand, ml }, w, ink) => { const l = lines(name, 2), size = l.length > 1 ? 0.78 : 0.95, h = l.length * size * 1.42 + 0.75; return { w, h, draw: (c) => { l.forEach((t, i) => line(c, t, w / 2, size * 0.75 + i * size * 1.42, size, { weight: 700, color: ink, fit: w - 0.2 })); line(c, brand, w / 2, h - 0.3, 0.25, { color: ink, track: 0.06, fit: w - 0.4 }); } }; },
  serif: ({ name, brand }, w, ink) => { const l = lines(name, 3), size = 0.72, h = l.length * size * 1.4 + 0.8; return { w, h, draw: (c) => { l.forEach((t, i) => line(c, t, w / 2, size * 0.75 + i * size * 1.4, size, { font: 'didone', color: ink, fit: w - 0.2 })); c.fillStyle = ink; c.fillRect(w / 2 - 0.35, h - 0.66, 0.7, 0.03); line(c, brand.toUpperCase(), w / 2, h - 0.28, 0.2, { font: 'future', color: ink, track: 0.16, fit: w - 0.4 }); } }; },
  paper: ({ name, brand, ml }, w, ink) => { const l = lines(name, 3), h = 1.75 + l.length * 0.66; return { w, h, ink: [0, 0.8, 0], draw: (c) => { paper(c, w, h); const o = { font: 'type', color: '#26231f' }; line(c, brand, w / 2, 0.5, 0.24, { ...o, fit: w - 0.8 }); c.fillStyle = '#26231f'; c.fillRect(0.4, 0.78, w - 0.8, 0.03); l.forEach((t, i) => line(c, t, w / 2, 1.24 + i * 0.66, 0.5, { ...o, weight: 700, fit: w - 0.7 })); if (ml) line(c, `${ml} ml`, w / 2, h - 0.42, 0.21, o); } }; },
  plate: ({ name, brand }, w, ink, metal = '#f0c878') => { const l = lines(name, 2), h = 1.35 + l.length * 0.66; return { w, h, ink: [1, 0.28, 0.2], draw: (c) => { plate(c, w, h, metal); const o = { font: 'future', weight: 600, color: '#1d140a' }; l.forEach((t, i) => line(c, t.toUpperCase(), w / 2, 0.68 + i * 0.66, 0.46, { ...o, track: 0.05, fit: w - 0.8 })); line(c, brand.toUpperCase(), w / 2, h - 0.45, 0.19, { ...o, weight: 400, track: 0.14, fit: w - 0.8 }); } }; },
  number: ({ name, brand }, w, ink) => { const n = name.match(/\d[\d.,]*/)?.[0] ?? name[0], rest = name.replace(n, '').replace(/N[º°o.]*\s*$/i, '').trim() || brand; return { w, h: 3.5, draw: (c) => { line(c, n, w / 2, 1.2, 1.9, { font: 'didone', weight: 700, color: ink, fit: w - 0.1 }); line(c, rest, w / 2, 2.72, 0.36, { weight: 700, color: ink, fit: w - 0.2 }); if (rest !== brand) line(c, brand, w / 2, 3.22, 0.24, { color: ink, track: 0.04 }); } }; },
  upright: ({ name, brand }, w, ink, metal, tall = 6.5) => ({ w: 1.7, h: tall, draw: (c) => { c.translate(0.85, tall / 2); c.rotate(-Math.PI / 2); line(c, name, 0, -0.18, 0.86, { weight: 700, color: ink, fit: tall - 0.3 }); line(c, brand, 0, 0.58, 0.22, { color: ink, track: 0.08 }); } }),
};

// ---------------------------------------------------------------- caps: each returns [parts, height added]
const collar = (dia, y, m) => cyl(dia, 0.38, y - 0.04, m, 0.04);
const CAPS = {
  drum: (y, d, m) => [[collar(d * 0.84, y, METAL.steel), cyl(d, d * 0.88, y + 0.36, m, 0.12)], d * 0.88 + 0.36],
  tallcap: (y, d, m) => [[collar(d * 0.8, y, m), cyl(d * 0.92, d * 1.3, y + 0.36, m, 0.08)], d * 1.3 + 0.36],
  cube: (y, d, m) => [[collar(d * 0.8, y, METAL.steel), block(d, d * 0.95, d, y + 0.36, m, 0.22, 0.12)], d * 0.95 + 0.36],
  ball: (y, d, m) => [[collar(d * 0.72, y, METAL.steel), ball(d * 1.08, y + 0.28 + d * 0.5, m)], d * 1.04 + 0.28],
  flat: (y, d, m) => [[collar(d * 0.8, y, METAL.steel), cyl(d * 1.25, d * 0.5, y + 0.36, m, 0.16)], d * 0.5 + 0.36],
  dome: (y, d, m) => [[collar(d * 0.84, y, METAL.steel), turned(d, [[-0.06, y + 0.36], [0, y + 0.5], [0, y + d * 0.55], [-d * 0.1, y + d * 0.83], [-d * 0.26, y + d * 0.97], [-d * 0.5, y + d * 1.02]], m)], d * 1.02],
  gem: (y, d, m) => [[collar(d * 0.72, y, METAL.gold), paint(loft(poly(ngon(8, d * 1.12), 0.05, 1), chamfer([[-0.5, y + 0.34], [-0.04, y + 0.7], [0, y + 1.3], [-0.42, y + 2.25], [-0.6, y + 2.3]], 0.07, 2)), m)], 2.3],
  flute: (y, d, m) => { const n = 22, o = Array.from({ length: n * 4 }, (_, i) => { const a = -(i / (n * 4)) * Math.PI * 2, k = i % 4 / 4 * Math.PI * 2, r = d / 2 - 0.05 + Math.cos(k) * 0.05, t = Math.sin(k) * 0.75, l = Math.hypot(1, t); return { x: Math.cos(a) * r, z: Math.sin(a) * r, nx: (Math.cos(a) - Math.sin(a) * -t) / l, nz: (Math.sin(a) + Math.cos(a) * -t) / l }; }); return [[collar(d * 0.84, y, m), paint(loft(o, straight(y + 0.36, y + 0.3 + d * 0.9, 0.05, 0.1, 2)), m), cyl(d * 0.8, 0.1, y + 0.28 + d * 0.9, m, 0.04)], d * 0.9 + 0.36]; },
  pebble: (y, d, m) => { const g = new THREE.SphereGeometry(d * 0.62, 36, 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), Y = p.getY(i), z = p.getZ(i), k = 1 + 0.05 * Math.sin(x * 2.1 + 1) + 0.04 * Math.sin(z * 2.7 + Y); p.setXYZ(i, x * k, Math.max(Y * 0.62 * k, -d * 0.25), z * k); } g.computeVertexNormals(); return [[collar(d * 0.72, y, METAL.gunmetal), paint(g.translate(0, y + 0.3 + d * 0.25, 0), m)], d * 0.25 + 0.3 + d * 0.4]; },
};

// ---------------------------------------------------------------- everything else: 8 families x finish x cap x label
// Sizes for 100 ml.
const FAMILIES = {
  slab: { w: 6.3, h: 9.4, d: 3.3, corner: 0.5, edge: 0.18, cap: 2.7 },
  square: { w: 6.6, h: 7.5, d: 4.2, corner: 1.45, profile: straight(0, 7.5, 0.5, 0.8, 5), top: 0.7, inner: 1.1, cap: 3.0 },
  tall: { shape: 'round', w: 5.1, h: 10.6, d: 5.1, edge: 0.4, profile: straight(0, 10.6, 0.36, 1.0, 6), top: 0.7, inner: 0.8, cap: 3.0 },
  round: { shape: 'disc', w: 8.6, h: 8.6, d: 3.5, edge: 0.75, wall: 0.75, front: 0.45, base: 0.95, top: 0.75, inner: 0.7, cap: 2.5 },
  small: { w: 4.9, h: 6.2, d: 2.5, corner: 0.42, edge: 0.14, base: 0.9, cap: 2.5, ml: 50 },
};
// How the glass is made, given the colour of the bottle.
const FINISHES = {
  clear: (c) => ({ liquid: juice(c), depth: 3.2 }),
  tinted: (c) => ({ liquid: juice(c), depth: 3, tint: mix(c, '#fff', 0.35), coat: { low: c, high: mix(c, '#000', 0.35), a: 0.45, b: 0.6, from: 0, to: 8, body: 0.35 } }),
  fade: (c) => ({ liquid: mix(juice(c), '#fff', 0.45), depth: 3, coat: { low: mix(c, '#fff', 0.3), high: mix(c, '#000', 0.4), a: 0, b: 0.985, from: 1.2, to: 7.2, body: 0.55 } }),
  frost: (c) => ({ liquid: mix(c, '#fff', 0.35), depth: 4, tint: mix(c, '#fff', 0.7), frost: 0.8, tube: { a: 0.1 } }),
  lacquer: (c) => ({ liquid: '#010101', depth: 0.5, full: true, tube: { a: 0 }, core: c, wall: 0.3, front: 0.28, base: 0.85, top: 0.32 }), // painted on the inside, under thick clear glass
  smoke: (c) => ({ liquid: mix(c, '#fff', 0.15), depth: 2.4, tint: '#9a938c', coat: { low: '#6b655f', high: '#2b2826', a: 0.35, b: 0.72, from: 0, to: 9, body: 0.2 } }),
};
const m = (base, color, more) => ({ ...METAL[base], ...(color ? { color } : {}), ...more });
// How one without a likeness is made, picked by its name: always the same one.
const ANY = [['fade', 'cube', m('black'), 'print'], ['clear', 'drum', m('black'), 'print'], ['tinted', 'dome', m('gold'), 'serif'], ['clear', 'flute', m('steel'), 'paper'], ['lacquer', 'drum', m('gold'), 'serif'], ['frost', 'drum', m('brushed'), 'print'], ['smoke', 'cube', m('gunmetal'), 'print'], ['clear', 'ball', m('chrome'), 'serif'], ['tinted', 'tallcap', m('wood'), 'paper'], ['fade', 'drum', m('steel'), 'serif']];
// Perfume is clearer and warmer than the plain colour of its bottle. Greens are kept quiet, or they look like mouthwash.
const juice = (color) => { const k = new THREE.Color(color), h = k.getHSL({}); return '#' + k.setHSL(h.h < 0.09 && h.h > 0.02 ? h.h + 0.022 : h.h, h.s < 0.08 ? h.s : Math.min(Math.max(h.s * 1.25, 0.3), h.h > 0.14 && h.h < 0.47 ? 0.34 : 0.74), Math.min(Math.max(h.l * 1.1, 0.44), 0.7)).getHexString(); };
const hash = (t) => [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

function generic(b) {
  const n = hash(`${b.id}${b.name}`), [shape, color] = b.draw;
  const [any, cap, capM, style] = ANY[(n >>> 5) % ANY.length], finish = b.plain && (any === 'clear' || any === 'frost') ? 'lacquer' : any, /* those two turn the colour the owner chose into a much lighter one */ f = FAMILIES[shape], ml = b.ml > 0 ? b.ml : 100;
  const k = Math.cbrt(Math.min(Math.max(ml, 30), 200) / (f.ml ?? 100)), fin = FINISHES[finish](color);
  const g = { wall: 0.42, base: 1.25, top: 0.4, ...f, ...fin }; if (shape === 'round' && fin.core) Object.assign(g, { wall: 0.6, base: 0.6, top: 0.6, front: 0.35 });
  const topY = shape === 'round' ? f.w * 0.955 - 0.12 : f.h, [parts, up] = CAPS[cap](topY - 0.02, f.cap, capM);
  // Dark letters on see-through glass, white ones on dark glass: they must be readable above and below the liquid.
  const onLight = finish === 'clear' || finish === 'frost' || (finish === 'lacquer' && light(color) > 0.55), ink = onLight ? mix(color, '#0a0808', 0.86) : '#fff';
  const wide = f.shape === 'round' ? f.w * 0.8 : shape === 'round' ? 5.6 : f.w - 1.45;
  const brand = b.brand ?? '', full = b.name?.trim() || brand || '?', words = { name: brand && full.toLowerCase().startsWith(brand.toLowerCase() + ' ') ? full.slice(brand.length).trim() : full, brand, ml: b.ml };
  const made = LABELS[style](words, style === 'paper' || style === 'plate' ? Math.min(wide, 4.4) : wide, ink, undefined, f.h * 0.62), bend = f.shape === 'round' ? f.w / 2 : 0;
  const y = shape === 'round' ? f.w * 0.47 : finish === 'fade' ? f.h * 0.6 : style === 'number' || style === 'print' ? f.h * 0.53 : f.h * 0.5;
  const lb = { ink: [0, 0.4, 0], ...made, y, z: f.d / 2, bend }; lb.flips = finish === 'clear' && ['print', 'serif', 'number', 'upright'].includes(style);
  return { glass: [g], solids: parts, labels: [lb], height: topY + up, scale: k, foot: shape === 'round' ? [f.w * 0.42, f.d * 0.8] : undefined };
}

// ---------------------------------------------------------------- the bottle
/** makeBottle(b, { quality: 'shelf' | 'hero', left: 0..1 }) -> THREE.Group with its foot at y = 0, facing +z, in centimetres.
 *  b: a ShelfBottle of data.ts. userData: { id, width, height, depth }. */
export function makeBottle(b, { quality = 'shelf', left = 0.8 } = {}) {
  const hero = quality === 'hero', dense = hero ? 170 : 72, known = KNOWN[b.like], r = known ? known(b) : generic(b), g = new THREE.Group();
  for (const o of r.glass) g.add(glassBody(o, left, hero));
  const solids = lit(new THREE.Mesh(join(r.solids), solidMaterial({ relief: r.relief }))); solids.name = 'solid'; g.add(solids);
  for (const l of r.labels) g.add(label(l, dense));
  const k = r.scale ?? 1, o = r.glass[0], [w, d] = r.size ?? [o.w, o.d], foot = r.foot ?? [w, d];
  for (const c of g.children) { c.scale.multiplyScalar(k); c.position.multiplyScalar(k); if (c.name !== 'label') c.castShadow = true; }
  g.userData = { isBottle: true, id: b.id, width: w * k, depth: d * k, height: r.height * k, baseWidth: foot[0] * k, baseDepth: foot[1] * k, corner: r.foot || o?.q || ['round', 'egg'].includes(o?.shape) ? 99 : o?.corner ?? 0.4, glow: new THREE.Color(r.ground ?? (o.full ? '#000' : o.liquid)), dim: 1, quality };
  return g;
}
/** How much is left, 0 to 1. Cheap: call it every frame if you like. */
export function setLeft(bottle, left) { for (const c of bottle.children) if (c.userData.tall) c.material.uniforms.uLevel.value = c.userData.floor + c.userData.tall * left; }
/** 1: normal, 0: black. To send the other bottles back when one is chosen. */
export function setDim(bottle, dim) { bottle.userData.dim = dim; }
/** Lets go of the patterns all bottles share, or they would keep the graphics of a closed shelf alive. */
export function forgetReliefs() { for (const r of reliefs.values()) r.map.dispose(); reliefs.clear(); }
export function disposeBottle(bottle) {
  for (const c of bottle.children) if (c.isMesh) { if (['glass', 'solid', 'label'].includes(c.name)) c.geometry.dispose(); const u = c.material.uniforms; u?.uMap?.value.dispose(); if (c.name === 'glass' || c.name === 'label') c.material.dispose(); }
}
