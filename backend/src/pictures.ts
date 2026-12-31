// Cologne pictures: fetched once from where the brand publishes them, cut down to a small square and kept in DATA_DIR.
// The app asks our server for them, so brand sites never see the phone.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CATALOG_FILE, HOUSES_FILE, MARKET_FILE, type Cologne } from './db.ts';

const SIZE = 480;
const MAX_BYTES = 15 * 1024 * 1024;
const RETRY_MS = 10 * 60 * 1000;
const pending = new Map<string, Promise<Buffer | null>>();
const failed = new Map<string, number>();

/** The small picture, or null when there is none or it can't be fetched right now. */
export function picture(c: Pick<Cologne, 'imageUrl'>, dataDir: string): Promise<Buffer | null> {
  const url = c.imageUrl;
  if (!url || Date.now() - (failed.get(url) ?? 0) < RETRY_MS) return Promise.resolve(null);
  let job = pending.get(url);
  if (!job) {
    job = load(url, dataDir)
      .catch(() => { failed.set(url, Date.now()); return null; })
      .finally(() => pending.delete(url));
    pending.set(url, job);
  }
  return job;
}

// The number goes up when squarePicture changes, so pictures kept from before are made again.
const fileOf = (url: string, dataDir: string) => join(dataDir, 'pictures', createHash('sha256').update(`2|${url}`).digest('hex').slice(0, 24));

/** Keep the owner's own photo, only in DATA_DIR: drawn again small, so nothing hidden in the file (place, phone, date) stays. Returns its address. */
export async function keepOwnPicture(bytes: Uint8Array, dataDir: string): Promise<string> {
  const url = `own:${randomUUID()}`; // a new one each time, so no old copy of a changed photo is shown
  const small = await squarePicture(Buffer.from(bytes));
  await mkdir(join(dataDir, 'pictures'), { recursive: true });
  await writeFile(`${fileOf(url, dataDir)}.webp`, small);
  return url;
}

export async function dropOwnPicture(url: string | null, dataDir: string) {
  if (!url?.startsWith('own:')) return;
  for (const end of ['.webp', '-stand.webp']) await rm(`${fileOf(url, dataDir)}${end}`, { force: true });
}

/** The picture to stand on the shelf, kept next to the square one; an empty file means it can't stand. */
export async function standingPicture(c: Pick<Cologne, 'imageUrl'>, dataDir: string): Promise<Buffer | null> {
  const square = await picture(c, dataDir);
  if (!square || !c.imageUrl) return null;
  const file = `${fileOf(c.imageUrl, dataDir)}-stand.webp`;
  const kept = await readFile(file).catch(() => null) ?? await standing(square).then(async (made) => {
    await writeFile(file, made ?? '').catch(() => undefined);
    return made;
  });
  return kept?.length ? kept : null;
}

async function load(url: string, dataDir: string): Promise<Buffer> {
  const dir = join(dataDir, 'pictures');
  const file = `${fileOf(url, dataDir)}.webp`;
  const kept = await readFile(file).catch(() => null);
  if (kept) return kept;
  const small = await squarePicture(await download(url));
  await mkdir(dir, { recursive: true });
  await writeFile(file, small);
  return small;
}

// Only the hosts the catalog takes its pictures from, over https, redirects included: nothing else is ever fetched.
let hosts: Set<string> | null = null;
const pictureHost = (u: URL) => u.protocol === 'https:' && (hosts ??= new Set([CATALOG_FILE, HOUSES_FILE, MARKET_FILE]
  .flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Partial<Cologne>[]).flatMap((c) => (c.imageUrl ? [new URL(c.imageUrl).hostname] : [])))).has(u.hostname);

async function download(url: string): Promise<Buffer> {
  let at = new URL(url);
  for (let hops = 0; ; hops++) {
    if (!pictureHost(at) || hops > 3) throw new Error(`picture host ${at.hostname}`);
    const res = await fetch(at, { redirect: 'manual', headers: { 'user-agent': 'CologneApp/1.0 (personal, non-commercial)', accept: 'image/*' }, signal: AbortSignal.timeout(15000) });
    const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (next) { at = new URL(next, at); continue; }
    if (!res.ok || !res.body || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error(`picture ${res.status}`);
    // Counted as it arrives: not every host says the size first.
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of res.body) {
      size += part.length;
      if (size > MAX_BYTES) throw new Error('picture too large');
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
}

/** Which pixels are the bottle: everything the background can't reach from the edge through pixels fainter than `limit`. */
function inside(d: Uint8ClampedArray, limit: number): { mask: Uint8Array; area: number } {
  const mask = new Uint8Array(SIZE * SIZE).fill(1);
  const todo: number[] = [];
  const visit = (p: number) => { if (mask[p] && d[p * 4 + 3] < limit) { mask[p] = 0; todo.push(p); } };
  for (let i = 0; i < SIZE; i++) for (const p of [i, i * SIZE, (SIZE - 1) * SIZE + i, i * SIZE + SIZE - 1]) visit(p);
  let area = mask.length;
  for (let p = todo.pop(); p !== undefined; p = todo.pop()) {
    area--;
    const x = p % SIZE;
    if (x > 0) visit(p - 1);
    if (x < SIZE - 1) visit(p + 1);
    if (p >= SIZE) visit(p - SIZE);
    if (p < mask.length - SIZE) visit(p + SIZE);
  }
  return { mask, area };
}

/** The same picture cut right to the bottle, so its base touches whatever it stands on. Null when it still has its background: a photo can't stand on a shelf. */
export async function standing(square: Buffer): Promise<Buffer | null> {
  const img = await loadImage(square);
  const src = createCanvas(img.width, img.height);
  const s = src.getContext('2d');
  s.drawImage(img, 0, 0);
  const px = s.getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  const corners = [0, img.width - 1, (img.height - 1) * img.width, img.height * img.width - 1];
  if (corners.filter((p) => px[p * 4 + 3] > 200).length > 1) return null;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (px[(y * img.width + x) * 4 + 3] < 110) continue; // soft studio shadows are fainter than this
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const out = createCanvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(src, -x0, -y0);
  return out.encode('webp', 84);
}

/** Trim the empty studio background and center the bottle on a square of the same color.
 * A white or light gray background becomes see-through, so the bottle can stand on any color. */
export async function squarePicture(bytes: Buffer): Promise<Buffer> {
  const img = await loadImage(bytes);
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const src = createCanvas(w, h);
  const s = src.getContext('2d');
  s.fillStyle = '#fff';
  s.fillRect(0, 0, w, h);
  s.drawImage(img, 0, 0, w, h);
  const px = s.getImageData(0, 0, w, h).data;
  const bg = [px[0], px[1], px[2]];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) < 60) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const fit = (SIZE * 0.92) / Math.max(bw, bh);
  const out = createCanvas(SIZE, SIZE);
  const o = out.getContext('2d');
  o.fillStyle = `rgb(${bg.join(',')})`;
  o.fillRect(0, 0, SIZE, SIZE);
  o.drawImage(src, x0, y0, bw, bh, (SIZE - bw * fit) / 2, (SIZE - bh * fit) / 2, bw * fit, bh * fit);
  if (Math.min(...bg) >= 205) {
    // Take the white out of every pixel: on white the picture looks the same as before, elsewhere the color shows through.
    const all = o.getImageData(0, 0, SIZE, SIZE);
    const d = all.data;
    for (let i = 0; i < d.length; i += 4) {
      const rgb = bg.map((b, k) => Math.min(255, (d[i + k] * 255) / (b - 4)));
      const white = Math.min(...rgb);
      const alpha = 255 - white;
      for (let k = 0; k < 3; k++) d[i + k] = alpha ? ((rgb[k] - white) * 255) / alpha : 0;
      d[i + 3] = alpha;
    }
    // Clear glass and white bottles would vanish on a color, so they keep most of their white. Soft shadows stay outside,
    // unless the outline is so faint that most of the bottle would be lost with them.
    const firm = inside(d, 40), faint = inside(d, 8);
    const { mask } = firm.area > faint.area * 0.6 ? firm : faint;
    const body = createCanvas(SIZE, SIZE);
    const b = body.getContext('2d');
    const under = b.createImageData(SIZE, SIZE);
    for (let p = 0; p < mask.length; p++) if (mask[p]) under.data.set([255, 255, 255, 190], p * 4);
    b.putImageData(under, 0, 0);
    o.putImageData(all, 0, 0);
    o.globalCompositeOperation = 'destination-over';
    o.filter = 'blur(1.5px)';
    o.drawImage(body, 0, 0);
  }
  return out.encode('webp', 84);
}
