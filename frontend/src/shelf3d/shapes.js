// @ts-nocheck
// Geometry made in code. Everything is a "loft": one outline seen from above, repeated up a side profile. Edges are always rounded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, cos, sin, hypot, min, max, abs } = Math;

// ---------------------------------------------------------------- outlines: points { x, z, nx, nz } going round once
// Corners also know their centre, radius and which way the corner itself runs (fold), so a body can get narrower than its own rounding.
export function oval(w, d = w, seg = 44) {
  return Array.from({ length: seg }, (_, i) => {
    const a = -(i / seg) * PI * 2, x = cos(a) * w / 2, z = sin(a) * d / 2, n = hypot(x / (w * w), z / (d * d));
    return { x, z, nx: x / (w * w) / n, nz: z / (d * d) / n };
  });
}
/** mid: extra points along the straight sides, needed only when the body turns into a round neck. */
export function roundRect(w, d, r, seg = 5, mid = 0) {
  r = min(r, w / 2 - 0.001, d / 2 - 0.001); const out = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i <= seg + mid; i++) {
    if (i > seg) { // along the straight side, towards the next corner
      const t = (i - seg) / (mid + 1), p = out[c * (seg + 1 + mid) + seg], x = c === 0 ? -p.x : c === 2 ? -p.x : p.x, z = c === 1 || c === 3 ? -p.z : p.z;
      out.push({ x: p.x + (x - p.x) * t, z: p.z + (z - p.z) * t, nx: p.nx, nz: p.nz }); continue;
    }
    const a = -(c * PI / 2 + (i / seg) * PI / 2), sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? -1 : 1;
    const mx = sx * (w / 2 - r), mz = sz * (d / 2 - r); out.push({ x: mx + cos(a) * r, z: mz + sin(a) * r, nx: cos(a), nz: sin(a), fold: [mx, mz, sx, sz, r] });
  }
  return out;
}
// Any convex polygon with slightly rounded corners, for cut-glass bottles and caps. Points go the same way round as the others.
export function poly(points, r, seg = 3) {
  const out = [], n = points.length;
  points.forEach((p, i) => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u), lv = hypot(...v);
    const n1 = [-u[1] / lu, u[0] / lu], n2 = [-v[1] / lv, v[0] / lv], m = [n1[0] + n2[0], n1[1] + n2[1]], k = 2 / (m[0] ** 2 + m[1] ** 2);
    const c = [p[0] - m[0] * k * r, p[1] - m[1] * k * r];
    for (let j = 0; j <= seg; j++) { const t = j / seg, x = n1[0] * (1 - t) + n2[0] * t, z = n1[1] * (1 - t) + n2[1] * t, l = hypot(x, z); out.push({ x: c[0] + x / l * r, z: c[1] + z / l * r, nx: x / l, nz: z / l, fold: [...c, m[0] * k, m[1] * k, r] }); }
  });
  return out;
}
export const ngon = (n, w, d = w, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = -((i + turn) / n) * PI * 2, k = 1 / cos(PI / n); return [cos(a) * w / 2 * k, sin(a) * d / 2 * k]; });

// ---------------------------------------------------------------- side profiles: rings [inset, y, normal outwards, normal up]
const arc = (cx, cy, r, from, to, seg) => Array.from({ length: seg + 1 }, (_, i) => { const a = from + (to - from) * i / seg; return [cx + cos(a) * r, cy + sin(a) * r, cos(a), sin(a)]; });
/** A straight body from y0 to y1 with rounded bottom and top edges. */
export const straight = (y0, y1, rb, rt = rb, seg = 4) => [...arc(-rb, y0 + rb, rb, -PI / 2, 0, seg), ...arc(-rt, y1 - rt, rt, 0, PI / 2, seg)];
/** A freehand side line [inset, y] smoothed between points; hard: true corners stay crisp. */
export function curve(points, seg = 8) {
  const c = new THREE.CatmullRomCurve3(points.map(([i, y]) => new THREE.Vector3(i, y, 0)), false, 'centripetal'), n = (points.length - 1) * seg;
  return Array.from({ length: n + 1 }, (_, i) => { const p = c.getPoint(i / n), t = c.getTangent(i / n); return [p.x, p.y, t.y, -t.x]; });
}
/** Straight pieces between [inset, y] points, each corner rounded by r: for stepped and faceted caps. */
export function chamfer(points, r = 0.08, seg = 2) {
  const out = [], n = points.length;
  const nor = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  points.forEach((p, i) => {
    if (i === 0) return out.push([...p, ...nor(p, points[1])]);
    if (i === n - 1) return out.push([...p, ...nor(points[n - 2], p)]);
    const a = points[i - 1], b = points[i + 1], n1 = nor(a, p), n2 = nor(p, b), la = hypot(p[0] - a[0], p[1] - a[1]), lb = hypot(b[0] - p[0], b[1] - p[1]), k = min(r, la * 0.45, lb * 0.45);
    const s = [p[0] - (p[0] - a[0]) / la * k, p[1] - (p[1] - a[1]) / la * k], e = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
    for (let j = 0; j <= seg; j++) { const t = j / seg, q = (1 - t) ** 2, w = 2 * t * (1 - t), z = t * t, x = n1[0] * (1 - t) + n2[0] * t, y = n1[1] * (1 - t) + n2[1] * t, l = hypot(x, y) || 1; out.push([q * s[0] + w * p[0] + z * e[0], q * s[1] + w * p[1] + z * e[1], x / l, y / l]); }
  });
  return out;
}

/** outline + profile = solid. open: leave the bottom or the top without a lid. melt(y): 0 keeps the outline, 1 turns it into a circle of radius `neck`. */
export function loft(outline, profile, { openTop = false, openBottom = false, melt = null, neck = 1 } = {}) {
  const n = outline.length, wide = max(...outline.map((p) => abs(p.x))), deep = max(...outline.map((p) => abs(p.z))), pos = [], nor = [], uv = [], idx = [];
  let run = [0]; for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; run.push(run[i] + hypot(b.x - a.x, b.z - a.z)); }
  const place = (p, inset, y) => {
    let x = p.x + p.nx * inset, z = p.z + p.nz * inset; const f = p.fold;
    if (f && inset < -f[4]) { x = f[0] + f[2] * (inset + f[4]); z = f[1] + f[3] * (inset + f[4]); }
    if (melt) { const m = melt(y), a = p.x / wide, b = p.z / deep, l = hypot(a, b) || 1; x += (a / l * neck - x) * m; z += (b / l * neck - z) * m; }
    return [x, z];
  };
  for (const [inset, y, no, nu] of profile) for (let i = 0; i <= n; i++) {
    const p = outline[i % n], [x, z] = place(p, inset, y);
    pos.push(x, y, z); nor.push(p.nx * no, nu, p.nz * no); uv.push(run[i] / run[n], y);
  }
  const rows = profile.length, w = n + 1;
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < n; i++) { const a = r * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
  const lid = (ring, up) => {
    const [inset, y] = profile[ring], c = pos.length / 3; pos.push(0, y, 0); nor.push(0, up, 0); uv.push(0.5, y);
    for (let i = 0; i < n; i++) { const [x, z] = place(outline[i], inset, y); pos.push(x, y, z); nor.push(0, up, 0); uv.push(0, y); }
    for (let i = 0; i < n; i++) { const a = c + 1 + i, b = c + 1 + (i + 1) % n; up > 0 ? idx.push(c, a, b) : idx.push(c, b, a); }
  };
  if (!openBottom) lid(0, -1); if (!openTop) lid(rows - 1, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (melt) { g.computeVertexNormals(); weld(g, rows, w, n); }
  return g;
}
// After computing normals, the first and last column of a loft are the same line: give both the same normal so no seam shows.
function weld(g, rows, w, n) {
  const a = g.attributes.normal, u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let r = 0; r < rows; r++) { u.fromBufferAttribute(a, r * w); v.fromBufferAttribute(a, r * w + n); u.add(v).normalize(); a.setXYZ(r * w, u.x, u.y, u.z); a.setXYZ(r * w + n, u.x, u.y, u.z); }
}

// ---------------------------------------------------------------- one mesh out of many parts, each with its own material numbers
const tmp = new THREE.Color();
/** paint(geometry, { color, metal, rough, brush, shade }): shade darkens the lowest part, where it touches what is under it. */
export function paint(g, { color = '#888', metal = 0, rough = 0.3, brush = 0, shade = 0.35 } = {}) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n * 4); g.computeBoundingBox();
  const y0 = g.boundingBox.min.y, p = g.attributes.position; tmp.set(color);
  for (let i = 0; i < n; i++) { const t = min(1, (p.getY(i) - y0) / 0.45); tmp.toArray(c, i * 3); m.set([metal, rough, brush, 1 - shade * (1 - t) ** 2], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mat', new THREE.BufferAttribute(m, 4)); return g;
}
export const join = (parts) => (parts.length === 1 ? parts[0] : mergeGeometries(parts));
