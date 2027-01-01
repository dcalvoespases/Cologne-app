// @ts-nocheck
// makeBox(b) prints and folds one carton for a cologne: its size, its design, its geometry and its paper, foil and varnish.
// Sizes are centimetres. dressOf(b) picks the design: by hand for the ones in DRESS, otherwise from the name, always the same one.
import * as THREE from 'three';

// ---------------------------------------------------------------- letters
const FONTS = {
  roman: ['Oranienbaum', 400], didone: ['Bodoni Moda', 500], poster: ['League Gothic', 400], narrow: ['Sofia Sans Extra Condensed', 700], future: ['Jost', 500], type: ['Courier Prime', 700], fat: ['Abril Fatface', 400], stone: ['Marcellus', 400],
};
const FALLBACK = { roman: 'Didot, "Times New Roman", serif', didone: 'Didot, serif', poster: '"Roboto Condensed", Impact, sans-serif', narrow: '"Roboto Condensed", sans-serif', future: 'Futura, sans-serif', type: 'monospace', fat: 'serif', stone: 'serif' };
const fontOf = (k) => `${FONTS[k][1]} 100px "${FONTS[k][0]}", ${FALLBACK[k]}`;
const ruler = document.createElement('canvas').getContext('2d'), caps = {};
const measure = (font, text, track = 0) => { ruler.font = fontOf(font); return ruler.measureText(text).width / 100 + track * (text.length - 1); }; // for a font size of 1
const capOf = (font) => { if (caps[font]) return caps[font]; ruler.font = fontOf(font); const c = ruler.measureText('H').actualBoundingBoxAscent / 100; if (document.fonts.check(fontOf(font))) caps[font] = c; return c; };

// ---------------------------------------------------------------- colour (OKLCH: same steps of light look like the same steps to the eye)
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const hash = (t) => [...String(t)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
function lch(color) {
  const { r, g, b } = new THREE.Color(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
function fromLch(L, C, H) {
  for (;; C *= 0.93) {
    const a = C * Math.cos(H), b = C * Math.sin(H), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (C < 0.004 || v.every((x) => x > -0.002 && x < 1.002)) return '#' + new THREE.Color(...v.map((x) => clamp(x))).getHexString();
  }
}
/** The same colour, at another lightness (0 to 1). most: how strong it may be. */
export const shade = (color, L, most = 0.2, least = 0) => { let [, c, h] = lch(color); if (L < 0.5 && h > 0.95 && h < 2.1) h = mixHue(h, L); return fromLch(L, c < 0.012 ? c : clamp(c, least, most), h); };
const mixHue = (h, L) => h + (0.85 - h) * clamp((0.56 - L) / 0.16) * clamp((2.1 - h) / 0.2); // dark yellow is mud: it turns to brown leather instead
export const lightness = (color) => lch(color)[0], strength = (color) => lch(color)[1];
/** A ground for a bottle: its hue in steps of 15 degrees, so many bottles share the same few grounds. */
export const groundTone = (color, L) => { const [, c, h] = lch(color), g = Math.PI / 12; if (L > 0.6 && h > -0.15 && h < 0.8) return fromLch(L, 0.052, 0.98); return c < 0.012 ? fromLch(L, 0.018, 1.2) : shade(fromLch(0.6, 0.08, Math.round(h / g) * g), L, (L > 0.7 ? 0.066 : 0.085) * (h < -0.15 && h > -1.45 ? 0.45 : 1)); }; // purples stay dusty, pale reds turn to clay instead of pink
const lum = (color) => { const c = new THREE.Color(color); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------------------------------------------------------------- inks. r: rough, m: metal, h: height of the paper (0.5 is flat)
const paper = (c, r = 0.86) => ({ c, r, m: 0, h: 0.5 });
const ink = (c, h = 0.5) => ({ c, r: 0.7, m: 0, h });
const foil = (c, h = 0.34) => ({ c, r: 0.2, m: 1, h });
const varnish = (c, h = 0.6) => ({ c, r: 0.16, m: 0, h });
const GOLD = '#e3bd6d', CHAMPAGNE = '#eed7a8', SILVER = '#d9dcdf', COPPER = '#e39a72', CREAM = '#f4ecdc', WHITE = '#f7f4ee', BLACK = '#17171a', KRAFT = '#b98f61';
const mixes = (i) => `rgb(${Math.round(i.h * 255)},${Math.round(i.r * 255)},${Math.round(i.m * 255)})`;

// ---------------------------------------------------------------- the printing press: every ink goes on two pictures at once, the colour and the finish
class Press {
  constructor(w, h, d, dens, deep, least) {
    Object.assign(this, { w, h, d, dens, least, sq: deep, gap: 0.3 }); // sq: how much the narrow sides are squeezed in the picture (they are hardly seen on the shelf)
    this.T = d * deep + this.gap; this.W = w + this.gap + d * deep; this.H = this.T + h;
    [this.a, this.b] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = Math.ceil(this.W * dens); c.height = Math.ceil(this.H * dens); const x = c.getContext('2d', { willReadFrequently: true }); x.scale(c.width / this.W, c.height / this.H); return x; });
    this.both = [this.a, this.b]; this.words = [];
  }
  all(i) { this.stock = i; this.face((p) => p.rect(-1, -1, 99, 99, i), 'front side top'); }
  /** Draw on one or more faces, in centimetres from the top left corner of each. 'wrap': the drawing goes on round the corner. */
  face(fn, where = 'front') {
    const g = this.gap / 2, { w, h, d, T, sq } = this;
    for (const f of where.split(' ')) {
      for (const x of this.both) {
        x.save(); x.beginPath();
        if (f === 'front') { x.rect(0, T - g, w + g, h + g); x.clip(); x.translate(0, T); }
        else if (f === 'top') { x.rect(0, 0, w + g, d * sq + g); x.clip(); x.scale(1, sq); }
        else { x.rect(w + g, T - g, d * sq + g, h + g); x.clip(); x.translate(w + this.gap, T); x.scale(sq, 1); if (f === 'wrap') x.translate(-w, 0); }
      }
      fn(this, f === 'side' ? d : w, f === 'top' ? d : h); for (const x of this.both) x.restore();
    }
  }
  put(i, draw) { if (i.c) { this.a.fillStyle = this.a.strokeStyle = i.c; draw(this.a); } if (i.h !== undefined) { this.b.fillStyle = this.b.strokeStyle = mixes(i); draw(this.b); } }
  rect(x, y, w, h, i) { this.put(i, (c) => c.fillRect(x, y, w, h)); }
  frame(x, y, w, h, t, i) { this.put(i, (c) => { c.lineWidth = t; c.strokeRect(x + t / 2, y + t / 2, w - t, h - t); }); }
  disc(x, y, r, i, t = 0) { this.put(i, (c) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (t) { c.lineWidth = t; c.stroke(); } else c.fill(); }); }
  path(fn, i, t = 0) { this.put(i, (c) => { c.beginPath(); fn(c); if (t) { c.lineWidth = t; c.stroke(); } else c.fill(); }); }
  fade(stops, w, h, i) { this.put(i, (c) => { if (c === this.a) { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach(([s, k]) => g.addColorStop(s, k)); c.fillStyle = g; } c.fillRect(-1, -1, w + 2, h + 2); }); }
  /** One line. y: top of the capitals. size: font size. align: 0 left, 0.5 centre, 1 right. wide: stretch of the letters. */
  line(text, x, y, size, font, i, { align = 0, track = 0, wide = 1 } = {}) {
    const width = measure(font, text, track) * size * wide; if (font !== 'fat') this.words.push([x - width * align, y, width, capOf(font) * size]); // so the seal can find a free place
    this.put(i, (c) => { c.save(); c.translate(x - width * align, y + capOf(font) * size); c.scale(size / 100 * wide, size / 100); c.font = fontOf(font); c.letterSpacing = `${track * 100}px`; c.fillText(text, 0, 0); c.restore(); });
    return width;
  }
  /** Small line that shrinks to fit. */
  small(text, x, y, size, i, { font = 'future', align = 0, track = 0.08, fit = this.w - 1 } = {}) { const over = () => fit / (measure(font, text, track) * size); if (over() < 0.85) track = Math.min(track, 0.03); while (text.includes(' ') && over() < 0.62) text = text.replace(/\s+\S+$/, ''); const k = Math.min(1, fit / (measure(font, text, track) * size)); this.line(text, x, y + capOf(font) * size * (1 - k) / 2, size * k, font, i, { align, track }); return size * k; }
  /** The name, as large as it goes in this rectangle, in stacked words. Only when it would be too small to read does it run along the box. Returns [top, bottom] of the letters. */
  name(...a) { const n = this.words.length, z = this.put_(...a); this.nameAt = this.words.slice(n); return z; }
  put_(text, x, y, w, h, font, i, { lead = 1.0, max = 3.4, align = 0, up = 0, track = 0 } = {}) {
    const flat = arrange(text, font, w, h, lead, max, track);
    if (flat.size < this.least) {
      const along = arrange(text, font, h, w, lead * 0.94, max, track);
      if (along.size > flat.size * 1.08) {
        const cap = capOf(font) * along.size, tall = cap + (along.lines.length - 1) * along.size * lead * 0.94, len = Math.max(...along.lines.map((l) => measure(font, l, track))) * along.size;
        for (const c of this.both) { c.save(); c.translate(x + (align ? (w + tall) / 2 : tall), y + (h - len) * up); c.rotate(Math.PI / 2); }
        along.lines.forEach((l, n) => this.line(l, 0, n * along.size * lead * 0.94, along.size, font, i, { track }));
        for (const c of this.both) c.restore();
        this.seen = along.size; return [y + (h - len) * up, y + (h - len) * up + len];
      }
    }
    const cap = capOf(font) * flat.size, tall = cap + (flat.lines.length - 1) * flat.size * lead, top = y + (h - tall) * up;
    flat.lines.forEach((l, n) => this.line(l, x + w * align, top + n * flat.size * lead, flat.size, font, i, { align, track }));
    this.seen = flat.size; return [top, top + tall];
  }
}

const accent = (t) => /[À-ÖØ-Ý]/.test(t.toUpperCase());
// Every way of breaking the words into lines, the one with the largest letters wins.
const breaks = new Map();
function ways(words) {
  const n = Math.min(words.length - 1, 9), out = [];
  for (let k = 0; k < 1 << n; k++) { const lines = [words[0]]; for (let j = 1; j < words.length; j++) if (j > n ? j % 2 : k >> (j - 1) & 1) lines.push(words[j]); else lines[lines.length - 1] += ' ' + words[j]; out.push(lines); }
  return out;
}
function arrange(text, font, w, h, lead, max, track) {
  const key = [text, font, w.toFixed(2), h.toFixed(2), lead, max, track].join(); if (breaks.has(key)) return breaks.get(key);
  let best = { size: 0 }; const cap = capOf(font), space = measure(font, 'n n') - measure(font, 'nn') , sizes = {};
  const words = text.split(/\s+/); for (const x of words) sizes[x] = measure(font, x, track);
  for (const lines of ways(words)) {
    const long = Math.max(...lines.map((l) => l.split(' ').reduce((s, x) => s + sizes[x] + space + track, -space - track)));
    const size = Math.min(w / long, h / (cap + 0.12 + (lines.length - 1) * lead), max); if (size > best.size + 0.001 || (size > best.size - 0.001 && lines.length < best.lines.length)) best = { size, lines };
  }
  if (document.fonts.check(fontOf(font))) breaks.set(key, best); return best;
}

// ---------------------------------------------------------------- patterns pressed into the paper
const PATTERNS = {
  ribs: (p, w, h, i) => { for (let x = -h; x < w; x += 0.62) p.path((c) => { c.moveTo(x, h); c.lineTo(x + h, 0); }, i, 0.2); },
  key(p, w, h, i) { const s = 1.06, u = s / 6; for (let y = -0.1; y < h; y += s) for (let x = (w % s) / 2 - s; x < w; x += s) p.path((c) => { c.moveTo(x, y + s - u); c.lineTo(x, y); c.lineTo(x + s - u, y); c.lineTo(x + s - u, y + s - 2 * u); c.lineTo(x + 2 * u, y + s - 2 * u); c.lineTo(x + 2 * u, y + 2 * u); c.lineTo(x + 3.1 * u, y + 2 * u); }, i, 0.11); },
  waves(p, w, h, i) { for (let y = -1; y < h + 1; y += 0.62) p.path((c) => { for (let x = -0.2; x <= w + 0.3; x += 0.1) c.lineTo(x, y + Math.sin(x * 1.35 + y * 0.32) * 0.34); }, i, 0.17); },
  scales(p, w, h, i) { const r = 0.82; for (let n = 0, y = 0; y < h + r; y += r * 0.5, n++) for (let x = (n % 2) * r - r; x < w + r; x += r * 2) { p.path((c) => c.arc(x, y, r * 0.93, 0, Math.PI), i, 0.09); p.path((c) => c.arc(x, y, r * 0.55, 0, Math.PI), i, 0.07); } },
  grid(p, w, h, i) { const s = 0.78; for (let y = 0.2; y < h; y += s) for (let x = (w % s) / 2; x < w; x += s) p.path((c) => { c.moveTo(x, y - 0.27); c.lineTo(x + 0.27, y); c.lineTo(x, y + 0.27); c.lineTo(x - 0.27, y); }, i); },
  rays(p, w, h, i) { for (let a = 0; a < 48; a++) if (a % 2) p.path((c) => { const cx = w / 2, cy = h * 0.34, t = a / 48 * Math.PI * 2, e = Math.PI / 48; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(t - e) * 30, cy + Math.sin(t - e) * 30); c.lineTo(cx + Math.cos(t + e) * 30, cy + Math.sin(t + e) * 30); }, i); },
};

// ---------------------------------------------------------------- the designs. k: { color, dark, metal, name, brand, ml, giant, ...options }
const press = (stock, up = 0.72) => ({ ...stock, c: null, h: up }); // blind embossing: same paper, higher
const readable = (on, ...tries) => tries.find((t) => contrast(on, t) >= 4.6) ?? (lightness(on) > 0.62 ? '#141214' : '#ffffff');
const leaf = (on, metal) => foil([metal, GOLD, CHAMPAGNE, '#fbf3e2', shade(metal, 0.3)].find((m) => m && contrast(on, m) >= 5.8) ?? '#ffffff');
const micro = (p, k, x, y, i, align = 0) => k.says && p.small(`${k.ml} ml  ${(k.ml / 29.57).toFixed(1)} fl. oz.`, x, y, 0.46, i, { align, track: 0.03 });

const DESIGNS = {
  // One deep colour, a double foil frame, the name in the middle.
  frame(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.29, 0.08)), f = leaf(s.c, k.metal ?? GOLD); p.all(s);
    p.face((q, w, h) => { q.frame(0.36, 0.36, w - 0.72, h - 0.72, 0.1, f); q.frame(0.58, 0.58, w - 1.16, h - 1.16, 0.045, f); }, 'front side top');
    p.face((q, w, h) => { const mid = p.seam + (h - p.seam) * 0.43, room = (h - p.seam) * 0.62;
      q.name(k.name, 0.85, mid - room / 2, w - 1.7, room, k.font ?? 'roman', f, { align: 0.5, up: 0.5, max: 2.5, lead: 0.98 });
      q.small(k.brand.toUpperCase(), w / 2, h - 1.62, 0.72, f, { align: 0.5, track: 0.14, fit: w - 1.7 });
      const y = p.seam / 2 + 0.1; p.words.push([w / 2 - 0.3, y - 0.42, 0.6, 0.84]); q.path((c) => { c.moveTo(w / 2, y - 0.42); c.lineTo(w / 2 + 0.3, y); c.lineTo(w / 2, y + 0.42); c.lineTo(w / 2 - 0.3, y); }, f); });
    return { neck: k.neck ?? f };
  },
  // A number or the first letter, far too big for the box, going round the corner.
  giant(p, k) {
    const s = k.leaf ? { c: k.leaf, r: 0.34, m: 1, h: 0.5 } : paper(k.stock ?? shade(k.color, 0.6, 0.15, 0.07)), big = varnish(k.big ?? (lightness(s.c) > 0.55 ? shade(k.color, 0.3, 0.1) : CREAM), 0.66), t = ink(readable(s.c, k.ink ?? CREAM, BLACK)); p.all(s);
    const wide = measure('fat', k.giant, -0.03), size = Math.min(p.w * [1.12, 1.42, 1.9, 2.3][Math.min(k.giant.length, 4) - 1] / wide, p.h * 0.62 / capOf('fat')), top = p.h - capOf('fat') * size * 0.86, draw = (q) => q.line(k.giant, 0.42, top, size, 'fat', big, { track: -0.03 });
    p.face(draw); p.face(draw, 'wrap');
    p.face((q, w) => { const [, y] = q.name(k.name, 0.55, 0.62, w - 1.1, top - 2.3, 'narrow', t, { max: 2.3, lead: 0.92 }); q.small(k.brand, 0.57, y + 0.45, 0.72, t, { track: 0.02 }); p.seam = y + 1.4; });
    return { neck: k.neck ?? ink(big.c) };
  },
  // Wood type: each line fills the box from edge to edge.
  poster(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.36, 0.1)), t = ink(readable(s.c, k.ink ?? CREAM, shade(k.color, 0.95, 0.03)), 0.42); p.all(s);
    p.face((q, w, h) => {
      const m = 0.5, W = w - 2 * m, H = h - 2.35, gap = 0.27, cap = capOf('poster'), words = k.name.toUpperCase().split(/\s+/); let best = null;
      for (const lines of ways(words)) { const tall = lines.map((l) => W / measure('poster', l) * cap), sum = tall.reduce((x, y, n) => x + y * (n && accent(lines[n]) ? 1.2 : 1), 0), squash = Math.min(1, (H - gap * (lines.length - 1)) / sum), low = Math.min(...tall) * squash, score = low * squash ** 0.6; if (!best || score > best.score) best = { lines, tall, squash, score, low }; }
      if (best.low / cap < p.least || best.squash < 0.55) q.name(k.name.toUpperCase(), m, m + 0.1, W, H, 'poster', t, { max: 4, lead: 0.9 });
      else { let y = m; p.seen = best.low / cap; best.lines.forEach((l, n) => { const sz = Math.min(best.tall[n] * best.squash, 5.4) / cap; if (n && accent(l)) y += sz * cap * 0.2; q.line(l, m, y, sz, 'poster', t, { wide: W / (measure('poster', l) * sz) }); y += sz * cap + gap; p.nameAt = p.words.slice(); if (!n) p.seam = best.lines.length > 1 ? y - gap / 2 : y + 0.5; }); }
      q.rect(m, h - 1.42, W, 0.07, t); q.small(k.brand, m, h - 1.1, 0.72, t, { track: 0.01 });
    });
    return { neck: k.neck ?? ink(k.accent ?? '#d3442e') };
  },
  // A coloured lid over a pale box.
  lid(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.94, 0.02)), lid = paper(k.lid ?? shade(k.color, 0.42, 0.13)), t = ink(readable(s.c, k.ink ?? lid.c, shade(k.color, 0.3, 0.1))), f = foil(k.metal ?? GOLD); p.all(s);
    p.face((q, w) => q.rect(-1, -1, w + 2, p.seam + 1.03, lid), 'front side'); p.face((q) => q.rect(-1, -1, 99, 99, lid), 'top');
    p.face((q, w, h) => {
      const [, z] = q.name(k.name, 0.55, p.seam + 0.75, w - 1.1, h - p.seam - 2.4, k.font ?? 'roman', t, { align: 0.5, max: 2.3, up: 0.42, lead: 0.98 });
      q.rect(w / 2 - 0.45, Math.min(z + 0.5, h - 1.75), 0.9, 0.06, t); q.small(k.brand.toUpperCase(), w / 2, h - 1.15, 0.7, t, { align: 0.5, track: 0.12 });
      const y = p.seam / 2; q.disc(w / 2, y, 0.62, f, 0.07); q.small([...(k.brand || k.name)][0].toUpperCase(), w / 2, y - 0.27, 0.8, f, { align: 0.5, font: 'didone', track: 0 }); });
    return { neck: k.neck ?? foil(k.metal ?? GOLD) };
  },
  // Pinstripes all round, and a plate for the name.
  stripes(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.34, 0.08)), line = k.metal ? foil(k.metal, 0.5) : varnish(k.line ?? shade(k.color, lightness(k.stock ?? shade(k.color, 0.34)) + 0.13, 0.12)), plate = k.plate ? paper(k.plate, 0.7) : s, t = k.ink ? ink(readable(plate.c, k.ink)) : leaf(plate.c, k.metal ?? GOLD); p.all(s);
    p.face((q, w, h) => { const n = Math.round(w / 0.42), g = w / n; for (let j = 0; j < n; j++) q.rect((j + 0.5) * g - 0.05, -1, 0.1, h + 2, line); }, 'front side');
    p.face((q, w, h) => { const y = p.seam + 0.6, H = Math.min(h - p.seam - 2.2, 7.4), tilt = { ...plate, h: 0.8 };
      q.rect(0.5, y, w - 1, H, tilt); q.frame(0.64, y + 0.14, w - 1.28, H - 0.28, 0.06, { ...t, h: 0.8 });
      const [, z] = q.name(k.name, 0.86, y + 0.5, w - 1.72, H - 1.85, k.font ?? 'roman', { ...t, h: 0.7 }, { align: 0.5, up: 0.5, max: 2.1, lead: 0.96 });
      q.small(k.brand.toUpperCase(), w / 2, y + H - 1.0, 0.66, { ...t, h: 0.75 }, { align: 0.5, track: 0.1, fit: w - 1.8 }); });
    return { neck: k.neck ?? foil(k.metal ?? GOLD) };
  },
  // A pattern pressed into the paper without ink, and a calm band with the name in foil.
  emboss(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.33, 0.09), 0.6), f = k.metal === null ? ink(readable(s.c, CREAM, BLACK)) : leaf(s.c, k.metal ?? GOLD), up = press(s, 0.86); p.all(s);
    p.face((q, w, h) => PATTERNS[k.pattern ?? 'waves'](q, w, h, up), 'front side top');
    p.face((q, w, h) => { const top = p.seam + 0.1, H = (h - p.seam) * 0.7; q.rect(-1, top, w + 2, H, s); q.rect(-1, top + H, w + 2, 0.07, f); q.rect(-1, top, w + 2, 0.07, f);
      q.name(k.name, 0.5, top + 0.7, w - 1, H - 2.25, k.font ?? 'roman', f, { align: 0.5, up: 0.5, max: 2.5, lead: 0.97 }); q.small(k.brand.toUpperCase(), w / 2, top + H - 1.12, 0.7, f, { align: 0.5, track: 0.12 }); });
    p.face((q, w, h) => { const top = p.seam + 0.1, H = (h - p.seam) * 0.7; q.rect(-1, top, w + 2, H, s); q.rect(-1, top + H, w + 2, 0.07, f); q.rect(-1, top, w + 2, 0.07, f); }, 'side');
    return { neck: k.neck ?? f };
  },
  // Brown board and a pasted paper label with typewriter letters.
  kraft(p, k) {
    const s = paper(k.stock ?? KRAFT, 0.95), l = { ...paper('#f3eee2', 0.8), h: 0.85 }, t = { ...ink(BLACK), h: 0.78 }; p.all(s);
    p.face((q, w, h) => { for (let n = 0; n < w * h * 5; n++) { const r = (j) => (hash(n * 7 + j + w) % 1000) / 1000; q.put({ c: r(4) > 0.5 ? 'rgba(92,60,30,.16)' : 'rgba(240,214,176,.2)' }, (c) => c.fillRect(r(1) * w, r(2) * h, 0.07 + r(3) * 0.3, 0.035)); } }, 'front side top');
    p.face((q, w, h) => { const y = p.seam + 0.7, H = Math.min(h - p.seam - 1.7, 7.6); q.put({ c: 'rgba(50,28,8,.28)' }, (c) => c.fillRect(0.43, y + 0.08, w - 0.78, H)); q.rect(0.4, y, w - 0.8, H, l);
      q.small(k.brand.toUpperCase(), 0.68, y + 0.42, 0.74, t, { font: 'type', track: -0.02, fit: w - 1.36 }); q.rect(0.68, y + 1.22, w - 1.36, 0.06, t);
      q.name(k.name, 0.66, y + 1.6, w - 1.32, H - 3.1, k.font ?? 'type', t, { max: 1.95, lead: 0.98, track: -0.045 });
      q.rect(0.68, y + H - 1.12, w - 1.36, 0.06, t); if (k.says) q.small(`${k.ml} ml`, 0.68, y + H - 0.8, 0.68, t, { font: 'type', track: -0.02 }); });
    return { neck: k.neck ?? ink('#f3eee2') };
  },
  // Quiet board, one line of foil from top to bottom, the name hanging from it. The sides carry the colour.
  line(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.95, 0.014)), side = paper(k.side ?? shade(k.color, 0.5, 0.12)), f = foil(k.metal ?? COPPER), t = k.foilName ? leaf(s.c, k.metal) : ink(readable(s.c, k.ink ?? shade(k.color, 0.27, 0.07))); p.all(s);
    p.face((q) => q.rect(-1, -1, 99, 99, side), 'side top');
    p.face((q, w, h) => { q.rect(0.55, -1, 0.13, h + 2, f);
      q.name(k.name, 1.0, p.seam + 0.62, w - 1.4, h - p.seam - 2.2, k.font ?? 'roman', t, { max: 2.3, lead: 0.98 }); q.small(k.brand, 1.02, h - 1.2, 0.74, t, { track: 0.03, fit: w - 1.4 }); });
    return { neck: k.neck ?? side };
  },
  // A disc like a low sun, half on the lid and half on the box.
  sun(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.87, 0.055)), sun = k.metal ? foil(k.metal, 0.62) : varnish(k.big ?? shade(k.color, 0.6, 0.16, 0.08), 0.7), t = ink(readable(s.c, k.ink ?? shade(k.color, 0.3, 0.09))); p.all(s);
    const r = p.w * 0.39; p.face((q, w) => q.disc(w / 2, p.seam, r, sun)); p.face((q, w) => q.disc(w / 2, p.d * 0.5, r * 0.4, sun), 'top');
    p.face((q, w, h) => { const y = p.seam + r + 0.55; q.name(k.name, 0.5, y, w - 1, h - y - 1.75, k.font ?? 'narrow', t, { align: 0.5, max: 2.0, lead: 0.94 }); q.small(k.brand, w / 2, h - 1.15, 0.74, t, { align: 0.5, track: 0.04 }); });
    return { neck: k.neck ?? sun };
  },
  // The colour drains down the box like ink in water.
  dip(p, k) {
    const a = k.from ?? shade(k.color, 0.2, 0.06), z = k.to ?? shade(k.color, 0.55, 0.12), s = paper(a, 0.5), t = ink(readable(shade(a, (lightness(a) + lightness(z)) / 2), k.ink ?? WHITE)); p.all(s);
    p.face((q, w, h) => q.fade([[0, a], [0.42, a], [1, z]], w, h, s), 'front side');
    p.face((q, w, h) => { q.name(k.name, 0.55, p.seam + 0.7, w - 1.1, h - p.seam - 2.5, k.font ?? 'future', t, { max: 1.95, lead: 1.0, align: 0.5, up: 0.3, track: 0.01 }); q.small(k.brand.toUpperCase(), w / 2, 0.75, 0.7, t, { align: 0.5, track: 0.14 }); micro(p, k, w / 2, h - 0.95, t, 0.5); });
    return { neck: k.neck ?? foil(SILVER) };
  },
  // A box all in metal paper, the name pressed deep.
  metal(p, k) {
    const s = { c: k.metal ?? GOLD, r: 0.34, m: 1, h: 0.5 }, t = { c: lightness(s.c) > 0.6 ? shade(s.c, 0.22, 0.05) : '#ffffff', r: 0.5, m: 0, h: 0.2 }; p.all(s);
    p.face((q, w, h) => { q.frame(0.4, 0.4, w - 0.8, h - 0.8, 0.12, { ...s, c: null, h: 0.2 }); }, 'front side top');
    p.face((q, w, h) => { q.name(k.name, 0.75, p.seam + 0.65, w - 1.5, h - p.seam - 2.7, k.font ?? 'didone', t, { align: 0.5, up: 0.4, max: 2.6, lead: 0.98 }); q.small(k.brand.toUpperCase(), w / 2, h - 1.55, 0.7, t, { align: 0.5, track: 0.1, fit: w - 1.5 }); });
    return { neck: k.neck ?? ink(BLACK) };
  },
  // Two or three flat fields of colour that meet exactly at the corner.
  block(p, k) {
    const s = paper(k.stock ?? shade(k.color, 0.93, 0.03)), a = paper(k.big ?? shade(k.color, 0.55, 0.14, 0.07)), b = paper(k.accent ?? shade(k.color, 0.33, 0.1)), t = ink(readable(s.c, k.ink ?? b.c)); p.all(s);
    const cut = p.h * 0.6, draw = (q) => { q.rect(-1, cut, 99, 99, a); q.path((c) => { c.arc(p.w, p.h, p.h - cut, Math.PI, Math.PI * 1.5); c.lineTo(p.w, p.h); }, b); q.path((c) => { c.arc(p.w, p.h, p.h - cut, Math.PI * 1.5, Math.PI * 2); c.lineTo(p.w, p.h); }, b); };
    p.face(draw); p.face(draw, 'wrap');
    p.face((q, w) => { const [, z] = q.name(k.name, 0.5, 0.65, w - 1, cut - 2.0, k.font ?? 'narrow', t, { max: 2.1, lead: 0.92 }); q.small(k.brand, 0.52, z + 0.45, 0.74, t, { track: 0.02 }); p.seam = z + 1.4; });
    return { neck: k.neck ?? ink(b.c) };
  },
};

// The boxes of the bottles modelled by hand.
// on: colour of the ground when it is open, only where the rule gives a dull one. shine: what a metal bottle sees around it.
const DRESS = {
  gio: ['sun', { stock: '#dfe3d8', metal: '#9fc6c0', ink: '#21464a' }],
  khamrah: ['emboss', { pattern: 'ribs', stock: '#5c2a12' }],
  eros: ['emboss', { pattern: 'key', stock: '#0a4c57' }],
  million: ['giant', { leaf: '#e6b95c', big: '#17161a', ink: '#17161a', on: '#742b27', shine: '#e6d3a8' }],
  santal: ['kraft', {}],
  tobacco: ['frame', { stock: '#3a2115' }],
  cdni: ['line', { stock: '#1d1e21', side: '#1d1e21', metal: SILVER, foilName: true, neck: foil(SILVER) }],
  aventus: ['stripes', { stock: '#e9e6df', line: '#dcd8cf', plate: '#1b1c1e', metal: null }],
  terre: ['lid', { stock: '#f3ead8', lid: '#d0622a', ink: '#3b2415', metal: CHAMPAGNE, on: '#b9572b' }],
  bleu: ['frame', { stock: '#1b2440', metal: SILVER }],
  homme: ['stripes', { stock: '#8d8795', line: '#a39eab', plate: '#f1ede6', ink: '#2c2733', on: '#6d6478' }],
  sauvage: ['dip', { from: '#101a2b', to: '#3d6d92' }],
  invictus: ['metal', { metal: '#d3d4da', font: 'stone' }],
  ninepm: ['dip', { from: '#141218', to: '#5b2f6b' }],
  saphir: ['giant', { stock: '#efd998', big: '#0d5f4d', ink: '#0d4336' }],
};
const ORDER = ['frame', 'poster', 'lid', 'sun', 'emboss', 'giant', 'line', 'stripes', 'block', 'dip', 'kraft', 'metal']; // the last two would hide the colour the owner chose
export const colorOf = (b) => b.color;

/** What to print: design, options and the words. */
export function dressOf(b) {
  const name = (b.name?.trim() || b.brand || '?').normalize('NFC'), brand = b.brand.trim(), n = hash(b.id), color = colorOf(b), number = name.match(/\d+(?:[.,]\d+)?/)?.[0];
  let [design, options] = DRESS[b.like] ?? [], short = brand && name.toLowerCase().startsWith(brand.toLowerCase() + ' ') ? name.slice(brand.length).trim() : name;
  if (!design) { design = number && number.length < 4 && n % 3 ? 'giant' : ORDER[n % (b.plain ? 10 : 12)]; options = { pattern: Object.keys(PATTERNS)[(n >>> 8) % 6], metal: design === 'metal' ? ((lch(color)[1] < 0.04 || Math.abs(lch(color)[2]) > 2) ? '#cfd1d6' : GOLD) : design === 'sun' ? null : lch(color)[2] > 1.9 || lch(color)[2] < -1.2 ? SILVER : [GOLD, CHAMPAGNE, COPPER][(n >>> 12) % 3] }; }
  if (design === 'giant' && !number && short.length > 14) design = 'frame'; // a long name needs the room
  return { design, color, ml: b.ml > 0 ? b.ml : 100, says: b.ml > 0, brand, name: short, giant: (number ?? [...short][0].toUpperCase()).replace(',', '.'), ...options };
}


// ---------------------------------------------------------------- size: from what is inside, and wide enough for its longest word
const BODY = { slab: [6.0, 14.8], square: [6.6, 13.2], tall: [5.3, 17.2], round: [6.9, 13.4], small: [5.1, 11.4] };
const LID = { frame: 0.24, giant: 0.2, poster: 0.28, lid: 0.36, stripes: 0.2, emboss: 0.22, kraft: 0.27, line: 0.3, sun: 0.34, dip: 0.25, metal: 0.24, block: 0.3 };
const MARGIN = { frame: 1.7, giant: 1.1, poster: 1, lid: 1.1, stripes: 1.72, emboss: 1, kraft: 1.32, line: 1.4, sun: 1, dip: 1.1, metal: 1.5, block: 1 }, FACE = { frame: 'roman', giant: 'narrow', poster: 'poster', lid: 'roman', stripes: 'roman', emboss: 'roman', kraft: 'type', line: 'roman', sun: 'narrow', dip: 'future', metal: 'didone', block: 'narrow' };
export function sizeOf(b, k = dressOf(b), least = 1.12) {
  const n = hash(b.id + b.name), r = (j) => ((n >>> j) % 64) / 63 - 0.5, known = !b.like && BODY[b.draw[0]];
  let [w, h] = known || [6.3, 15]; const v = Math.cbrt(clamp(k.ml, 30, 200) / 100);
  if (!known || b.draw[0] !== 'small') { h *= clamp(v, 0.86, 1.05); w *= clamp(v, 0.9, 1.04); }
  h += r(3) * 1.5; w += r(9) * 0.7;
  const font = k.font ?? FACE[k.design], words = k.name.split(/\s+/), up = ['poster'].includes(k.design), long = Math.max(...words.map((x) => measure(font, up ? x.toUpperCase() : x, k.design === 'kraft' ? -0.045 : 0)));
  w = clamp(Math.max(w, long * least * 1.12 + MARGIN[k.design]), 4.8, 8.8);
  return { w, h: clamp(h, 10.6, 17.8), d: clamp(4.6 + r(15) * 1.2, 4, 5.4) };
}

// ---------------------------------------------------------------- folding
// A block with a tiny round on every edge. uv(face, x, y, z) says where in the picture each point is. skip: faces left open ('t' top, 'b' bottom).
const AXES = [['r', 0, 1, 2, 1], ['l', 0, 1, 2, -1], ['t', 1, 0, 2, 1], ['b', 1, 0, 2, -1], ['f', 2, 0, 1, 1], ['k', 2, 0, 1, -1]];
function block(w, h, d, y0, r, uv, skip = '', inward = false) {
  const half = [w / 2, h / 2, d / 2], pos = [], nor = [], uvs = [], idx = [], p = [0, 0, 0], q = [0, 0, 0];
  const stops = (a) => (r ? [-a, -a + r * 0.42, -a + r, a - r, a - r * 0.42, a] : [-a, a]);
  for (const [name, n, u, v, s] of AXES) {
    if (skip.includes(name)) continue; const U = stops(half[u]), V = stops(half[v]), at = pos.length / 3;
    for (const b of V) for (const a of U) {
      p[n] = s * half[n]; p[u] = a; p[v] = b; let len = 0;
      for (let i = 0; i < 3; i++) { const c = r ? clamp(p[i], -half[i] + r, half[i] - r) : i === n ? 0 : p[i]; q[i] = p[i] - c; len += q[i] ** 2; if (r) p[i] = c; } len = Math.sqrt(len);
      if (r) for (let i = 0; i < 3; i++) p[i] += q[i] / len * r;
      pos.push(p[0], p[1] + h / 2 + y0, p[2]); nor.push(...q.map((x) => (inward ? -1 : 1) * x / len)); uvs.push(...uv(name, clamp(a, -half[u], half[u]), p[1] + h / 2 + y0, p[2], p[0]));
    }
    const flip = (n === 1 ? s > 0 : s < 0) !== inward, N = U.length;
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < N - 1; i++) { const a = at + j * N + i, b = a + 1, c = a + N, e = c + 1; idx.push(...(flip ? [a, c, b, b, c, e] : [a, b, c, b, e, c])); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); return g;
}
// A flat ring: the thickness of the board seen from above (or from below).
function rim(w, d, t, y, uv, down = false) {
  const o = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], n = o.map(([x, z]) => [x - Math.sign(x) * t, z - Math.sign(z) * t]), pos = [], idx = [], uvs = [];
  for (const [x, z] of [...o, ...n]) { pos.push(x, y, z); uvs.push(...uv('n', x, y, z, x)); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = [i, j, j + 4, i, j + 4, i + 4]; idx.push(...(down ? q.reverse() : q)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? (down ? -1 : 1) : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); return g;
}
export function weld(list) {
  const out = new THREE.BufferGeometry(), idx = []; let at = 0;
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { const all = new Float32Array(list.reduce((s, g) => s + g.attributes[name].array.length, 0)); let o = 0; for (const g of list) { all.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(all, n)); }
  for (const g of list) { for (const i of g.index.array) idx.push(i + at); at += g.attributes.position.count; g.dispose(); } out.setIndex(idx); return out;
}
export const EDGE = 0.07, BOARD = 0.16, GAP = 0.09, NECK = 0.8; // round of the folds, thickness of the board, shadow gap under the lid, height of the inner sleeve

/** Prints a box. quality 'shelf': closed, one mesh. 'hero': { base, lid, tray } that open, printed finer.
 *  parts(): the base and the lid of a closed one, with the same print, for when several open at once.
 *  size: from sizeOf (the shelf may widen it). least: smallest font size in cm that can still be read. note: text of the honest sticker, if any. */
export function makeBox(b, { size, dens = 30, least = 1.12, quality = 'shelf', note = null, dress = dressOf(b) } = {}) {
  const { w, h, d } = size, hero = quality === 'hero', p = new Press(w, h, d, dens, hero ? 1 : 0.34, least); p.seam = Math.round(h * LID[dress.design] * 20) / 20;
  const { neck } = DESIGNS[dress.design](p, dress);
  if (note) sticker(p, note, dress);
  const sw = { x: w + p.gap * 0.6, y: 0, w: p.W, h: d * p.sq }; p.rect(sw.x, sw.y, sw.w, sw.h, neck); // the corner of the picture nobody uses holds the colour of the sleeve
  const maps = p.both.map((x, n) => { const t = new THREE.CanvasTexture(x.canvas); t.colorSpace = n ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; t.onUpdate = () => { t.onUpdate = null; }; return t; });
  const uv = (face, a, y, z, x) => { let u, v = p.T + h - y;
    if (face === 'n') { u = w + p.gap + 0.4 * d * p.sq; v = d * p.sq * 0.5; } else if (face === 'r') u = w + p.gap + (d / 2 - z) * p.sq; else if (face === 'l') u = w + p.gap + (z + d / 2) * p.sq; else if (face === 't' || face === 'b') { u = x + w / 2; v = (z + d / 2) * p.sq; } else u = x + w / 2;
    return [u / p.W, v / p.H]; }, plain = (_, a, y, z, x) => uv('n');
  const cut = h - p.seam, low = cut - GAP / 2, top = cut + GAP / 2, geo = {}, i = BOARD;
  const parts = () => ({
    base: weld([block(w, low, d, 0, EDGE, uv, 't'), rim(w - 0.02, d - 0.02, i, low, uv), block(w - i * 2, NECK + 0.1, d - i * 2, low - 0.1, 0, plain, 'tb'), rim(w - i * 2, d - i * 2, 0.12, low + NECK, uv), block(w - i * 2 - 0.24, low + NECK - 0.2, d - i * 2 - 0.24, 0.2, 0, plain, 't', true)]),
    lid: weld([block(w, h - top, d, 0, EDGE, (f, a, y, z, x) => uv(f, a, y + top, z, x), 'b'), rim(w - 0.02, d - 0.02, i, 0, uv, true), block(w - i * 2, h - top - i, d - i * 2, 0, 0, plain, 'b', true)]),
  });
  if (!hero) geo.box = weld([block(w, low, d, 0, EDGE, uv), block(w, h - top, d, top, EDGE, uv), block(w - i * 2, GAP + 0.2, d - i * 2, low - 0.1, 0, plain, 'tb')]);
  else {
    Object.assign(geo, parts());
    geo.tray = block(w - i * 2 - 0.26, 0.5, d - i * 2 - 0.26, -0.5, 0.05, plain, 'b');
  }
  return { geo, parts, maps, size, dress, neck: neck.c, cut: low, lidFrom: top, seen: p.seen, nameAt: p.nameAt, texel: [1 / p.a.canvas.width, 1 / p.a.canvas.height], pxPerCm: dens, stock: p.stock.c };
}
// A small paper seal over the lid: the box says itself that it is a copy.
function sticker(p, text, k) {
  p.face((q, w) => {
    const size = Math.min(0.92, (w - 1.0) / measure('narrow', text, 0.02)), tw = measure('narrow', text, 0.02) * size + 0.5, th = 1.12, x = w - tw - 0.28, free = [p.seam - th - 0.3, p.seam + 0.3, p.h - th - 0.5, 0.4, p.seam + 1.6], y = free.find((y) => y > 0.2 && !p.words.some(([a, b, c, d]) => b < y + th + 0.1 && b + d > y - 0.1 && a + c > x)) ?? free[2], l = { ...paper('#f6f1e6', 0.8), h: 0.9 };
    q.put({ c: 'rgba(0,0,0,.25)' }, (c) => c.fillRect(x + 0.03, y + 0.06, tw, th)); q.rect(x, y, tw, th, l); q.line(text, x + tw / 2, y + (th - capOf('narrow') * size) / 2, size, 'narrow', { ...ink('#8f1d1d'), h: 0.86 }, { align: 0.5, track: 0.02 });
  });
}

// ---------------------------------------------------------------- paper, foil and varnish under one lamp
// All light is worked out here, so boxes and shelf agree and nothing else in the scene can change them. SHELF: the furniture, one colour and a picture of soft shadows.
export const LIGHT = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
const vec3 KEY = vec3(-.4575, .6691, .5856);
vec3 soft(vec3 c) { vec3 x = max(c - .8, 0.); return min(c, .8) + .2 * (1. - exp(-x / .2)); } // colours stay exact, only glare is held back
vec3 lamp(vec3 N, float shadow, vec3 bounce) { // front of a box in the light = 1
  float up = .5 + .5 * N.y;
  vec3 fill = mix(bounce * .34, vec3(.47), up) + .14 * max(N.z, 0.) * vec3(1., .985, .96) + .05 * max(-N.x, 0.);
  return fill * vec3(.985, .995, 1.02) + max(dot(N, KEY), 0.) * shadow * .97 * vec3(1.015, 1., .975);
}`;
const BOX_VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vUv; varying vec3 vN, vG, vL, vW, vT, vB;
void main() {
  vUv = uv; vL = position; vG = normal;
  mat3 m = mat3(modelMatrix); vN = m * normal;
  vec3 t = abs(normal.x) > .7 ? vec3(0., 0., -sign(normal.x)) : vec3(1., 0., 0.); vT = m * t; vB = m * (abs(normal.y) > .7 ? vec3(0., 0., 1.) : vec3(0., -1., 0.));
  vec4 worldPosition = modelMatrix * vec4(position, 1.); vW = worldPosition.xyz; vec3 transformedNormal = normalize(mat3(viewMatrix) * vN);
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`;
const BOX_FRAG = LIGHT + /* glsl */ `
varying vec2 vUv; varying vec3 vN, vG, vL, vW, vT, vB;
uniform sampler2D uMap, uData, uGrain; uniform vec2 uTexel; uniform vec3 uSize, uGround; uniform vec4 uNext; uniform float uIn, uClay, uSeed, uGrainy, uRelief, uCalm, uSoft;
void main() {
  vec4 ink = texture2D(uMap, vUv, -.6); vec3 d = texture2D(uData, vUv, -.6).rgb;
  vec2 e = uTexel;
  float hx = texture2D(uData, vUv + vec2(e.x, 0.)).r - texture2D(uData, vUv - vec2(e.x, 0.)).r, hy = texture2D(uData, vUv + vec2(0., e.y)).r - texture2D(uData, vUv - vec2(0., e.y)).r;
  vec3 g = texture2D(uGrain, vec2(vL.x + vL.z, vL.y + vL.z * .3) * .47).rgb - .5;
  float rough = d.g, metal = smoothstep(.3, .7, d.b);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), F = N;
  N = normalize(N - (vT * hx + vB * hy) * uRelief + (vT * g.x + vB * g.y) * uGrainy * rough * .16 * (1. - .85 * metal));
  vec3 R = reflect(-V, N);
  float shadow = mix(mix(getShadowMask(), 1., uSoft), .8, uCalm);
  // between two boxes it is dark; the foot of a box is a little darker than its head
  float side = smoothstep(.5, .9, abs(vG.x)), h = vG.x < 0. ? uNext.x : uNext.z, z = vG.x < 0. ? uNext.y : uNext.w;
  float hid = side * smoothstep(h + .5, h - .6, vL.y) * smoothstep(z + .35, z - .5, vL.z) * uIn;
  float ao = (1. - .78 * hid) * mix(1., .8 + .2 * smoothstep(0., 1.6, vL.y), uIn * max(vG.z, 0.));
  vec3 light = lamp(N, shadow, uGround) * ao * (1. + max(vG.z, 0.) * (.05 - .12 * (vL.x / uSize.x + .5) * (1.2 - vL.y / uSize.y)));
  vec3 c = ink.rgb * (1. + (g.z * .1 + g.x * .05) * uGrainy * (1. - metal));
  // varnish and coated paper: a soft sheet of light that slides as the box moves
  float t = R.y * 1. + R.x * .55 + uSeed, sheet = .5 + .5 * sin(t * 46.), smoothness = (1. - rough) * (1. - rough), fres = .04 + .96 * pow(1. - max(dot(N, V), 0.), 5.);
  vec3 H = normalize(KEY + V); float dots = pow(max(dot(N, H), 0.), mix(220., 14., rough));
  vec3 plain = c * light + vec3(1., .98, .95) * ((fres * .9 + .05) * smoothness * (.25 + 1.3 * sheet * sheet) * (.35 + .65 * shadow) + dots * shadow * mix(1.1, .05, rough)) * ao;
  // foil: mostly mirror. What it sees is a room of soft lamps, light above and dim below, with the same sliding sheet
  float room = .74 + .5 * pow(sheet, 1.6 + 3. * (1. - rough)) + .35 * smoothstep(.0, .9, R.y) - .3 * smoothstep(-.35, -.95, R.y) + .25 * smoothstep(.3, .9, -R.x) - .22 * smoothstep(.45, .95, R.x);
  vec3 shine = c * room * mix(.72, 1., shadow) * mix(1., ao, .8) + (c * .5 + .5) * dots * shadow * .6;
  vec3 o = mix(plain, shine, metal);
  vec3 blank = uGround * mix(vec3(1.), lamp(F, shadow, uGround) * ao, mix(.8, .42, uCalm)); // the box without its print: the colour of the shelf
  o = mix(o, blank, uClay);
  gl_FragColor = vec4(soft(o), 1.);
  #include <colorspace_fragment>
}`;
let grain = null;
export function forgetGrain() { grain?.dispose(); grain = null; }
function grainMap() { // paper fibres, one small picture for all
  if (grain) return grain; const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); let s = 7; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return (t ^ (t >>> 14)) & 255; };
  for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : 64 + r() / 2; x.putImageData(d, 0, 0);
  grain = new THREE.CanvasTexture(c); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.generateMipmaps = true; grain.minFilter = THREE.LinearMipmapLinearFilter; return grain;
}
export function boxMaterial(box, ground, hero = false, calm = { value: 0 }) {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uTexel: { value: new THREE.Vector2(...box.texel) }, uSize: { value: new THREE.Vector3(box.size.w, box.size.h, box.size.d) }, uNext: { value: new THREE.Vector4(0, 0, 0, 0) }, uIn: { value: 1 }, uClay: { value: 0 }, uSeed: { value: (hash(box.dress.name) % 97) / 97 * 0.18 }, uGrainy: { value: hero ? 0.55 : 0.5 }, uRelief: { value: hero ? 1.1 : 0.9 }, uSoft: { value: hero ? 0.4 : 0 } }]);
  Object.assign(u, { uMap: { value: box.maps[0] }, uData: { value: box.maps[1] }, uGrain: { value: grainMap() }, uGround: ground, uCalm: calm }); // ground is shared: one change colours everything
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: BOX_VERT, fragmentShader: BOX_FRAG, lights: true });
}
export function furnitureMaterial(map, ground, calm = { value: 0 }) {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {}]); Object.assign(u, { uMap: { value: map }, uGround: ground, uCalm: calm });
  return new THREE.ShaderMaterial({ uniforms: u, lights: true, vertexShader: BOX_VERT, fragmentShader: LIGHT + /* glsl */ `
varying vec2 vUv; varying vec3 vN, vG, vL, vW, vT, vB; uniform sampler2D uMap; uniform vec3 uGround; uniform float uCalm;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), H = normalize(KEY + V); vec2 p = texture2D(uMap, vUv).rg; float ao = mix(1., p.r, 1. - .35 * uCalm), shadow = mix(p.g, .8, uCalm); // both painted beforehand: always soft, and free
  vec3 o = uGround * mix(vec3(1.), lamp(N, shadow, uGround), 1. - .5 * uCalm) * ao + pow(max(dot(N, H), 0.), 26.) * .16 * shadow * ao * mix(uGround, vec3(1.), .5);
  gl_FragColor = vec4(soft(o), 1.);
  #include <colorspace_fragment>
}` });
}
