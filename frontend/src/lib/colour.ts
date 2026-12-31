// Colour rules of the look. The numbers are the ones of the 3D shelf, so a bottle has the same ground everywhere.
// (Oklab, https://bottosson.github.io/posts/oklab/)
export const INK = '#15181A', WHITE = '#FFFFFF';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (rgb: number[]) => `#${rgb.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
const linear = (hex: string) => channels(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const luminance = (hex: string) => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const isHex = (x: unknown): x is string => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Lightness 0 to 1, chroma and hue. */
function lch(hex: string): [number, number, number] {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}

/** The nearest colour a screen can show, giving up strength before lightness or hue. */
function fromLch(L: number, chroma: number, h: number): string {
  for (let c = chroma; ; c *= 0.93) {
    const a = c * Math.cos(h), b = c * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c < 0.004 || rgb.every((x) => x > -0.002 && x < 1.002)) {
      return hexOf(rgb.map((v) => { const x = Math.min(Math.max(v, 0), 1); return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055); }));
    }
  }
}

/** A ground and the text that reads on it, 4.5:1 or more: ink where it does, else white on the ground, darkened a little if it must. */
export function strip(hex: string): [ground: string, text: string] {
  if (contrast(hex, INK) >= 4.5) return [hex, INK];
  let ground = hex;
  while (contrast(ground, WHITE) < 4.5) ground = hexOf(channels(ground).map((v) => v * 0.95));
  return [ground, WHITE];
}

/** A calm ground in the bottle's own hue: purples stay dusty, pale reds turn to clay instead of pink. */
export function groundTone(hex: string, L: number): string {
  const [, c, h] = lch(hex), step = Math.PI / 12;
  if (L > 0.6 && h > -0.15 && h < 0.8) return fromLch(L, 0.052, 0.98);
  if (c < 0.012) return fromLch(L, 0.018, 1.2);
  const [, c2, h2] = lch(fromLch(0.6, 0.08, Math.round(h / step) * step));
  return fromLch(L, Math.min(c2, (L > 0.7 ? 0.066 : 0.085) * (h < -0.15 && h > -1.45 ? 0.45 : 1)), h2);
}

/** Behind the one big bottle of a screen. A light bottle gets a deeper ground, so it stands out. */
export const heroGround = (tint: string, night = false) => groundTone(tint, night ? 0.3 : lch(tint)[0] > 0.62 ? 0.5 : 0.76);
/** Behind a small bottle in a wall or a row; ink reads on all of them. */
export const wallGround = (tint: string) => groundTone(tint, 0.8);
/** A button in the bottle's colour, when it can be told from the white around it. */
export const buttonTone = (tint: string): [ground: string, text: string] => (contrast(tint, WHITE) >= 3 ? strip(tint) : [INK, WHITE]);
