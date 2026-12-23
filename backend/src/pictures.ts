// Cologne pictures: fetched once from where the brand publishes them, cut down to a small square and kept in DATA_DIR.
// The app asks our server for them, so brand sites never see the phone.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import type { Cologne } from './db.ts';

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

async function load(url: string, dataDir: string): Promise<Buffer> {
  const dir = join(dataDir, 'pictures');
  const file = join(dir, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.webp`);
  const kept = await readFile(file).catch(() => null);
  if (kept) return kept;
  const res = await fetch(url, { headers: { 'user-agent': 'CologneApp/1.0 (personal, non-commercial)', accept: 'image/*' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error(`picture ${res.status}`);
  const small = await squarePicture(Buffer.from(await res.arrayBuffer()));
  await mkdir(dir, { recursive: true });
  await writeFile(file, small);
  return small;
}

/** Trim the empty studio background and center the bottle on a square of the same color. */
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
  return out.encode('webp', 84);
}
