import { createCanvas, loadImage, type Canvas, type Image } from '@napi-rs/canvas';
import type { Cologne, Store } from './db.ts';
import { modelFile } from './models.ts';
import { picture } from './pictures.ts';
import { editDistance, matchScore, normalize, tokens } from './text.ts';

// The recognition engine would otherwise send usage statistics to Microsoft. Read when it loads, further down.
process.env.ORT_DISABLE_TELEMETRY = '1';

/** What a photo tells us: the words on it, and how much it looks like each cologne's picture (0..1). */
export interface Reading { text: string; looks: Map<string, number> }

/**
 * Find the cologne in a photo by its label and its looks, both on our own server.
 * When the first look is not enough, look closer at the middle and then try the photo turned on its side.
 */
export async function identifyPhoto(bytes: Uint8Array, store: Store, dataDir: string) {
  const img = await loadImage(Buffer.from(bytes));
  const seen: Reading = { text: '', looks: new Map() };
  let match = matchPhoto(store, seen);
  for (const view of [{ zoom: 1, turn: 0 }, { zoom: 0.6, turn: 0 }, { zoom: 1, turn: 90 }, { zoom: 1, turn: 270 }]) {
    const r = await readPhoto(viewOf(img, view.zoom, view.turn), store, dataDir);
    seen.text = `${seen.text}\n${r.text}`.trim();
    for (const [id, x] of r.looks) seen.looks.set(id, Math.max(x, seen.looks.get(id) ?? 0));
    match = matchPhoto(store, seen);
    if (match.confident) break;
  }
  return { text: seen.text, ...match };
}

/** The middle part of the photo (zoom 1 = all of it), turned by quarter turns, at most 1600 px. */
function viewOf(img: Image, zoom: number, turn: number): Canvas {
  const w = img.width * zoom, h = img.height * zoom;
  const k = Math.min(1600 / Math.max(w, h), zoom < 1 ? 2 : 1);
  const [cw, ch] = turn % 180 ? [h * k, w * k] : [w * k, h * k];
  const canvas = createCanvas(Math.max(1, Math.round(cw)), Math.max(1, Math.round(ch)));
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  return canvas;
}

/** Words and looks of one view. One of the two is enough. */
async function readPhoto(view: Canvas, store: Store, dataDir: string): Promise<Reading> {
  const [text, looks] = await Promise.allSettled([readText(view, dataDir), looksLike(view, store, dataDir)]);
  for (const r of [text, looks]) if (r.status === 'rejected') console.error('identify:', r.reason instanceof Error ? r.reason.message : r.reason);
  if (text.status === 'rejected' && looks.status === 'rejected') throw new Error('recognition unavailable');
  return { text: text.status === 'fulfilled' ? text.value : '', looks: looks.status === 'fulfilled' ? looks.value : new Map() };
}

/** Load something slow once; forget it if it fails, so the next photo tries again. */
function once<T>(make: (dataDir: string) => Promise<T>) {
  let job: Promise<T> | null = null;
  return (dataDir: string) => {
    job ??= make(dataDir).catch((e) => { job = null; throw e; });
    return job;
  };
}
const arrayBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

const reader = once(async (dataDir) => {
  const [{ PaddleOcrService }, detection, recognition, charactersDictionary] = await Promise.all([
    import('ppu-paddle-ocr'),
    ...(['textFinder', 'textReader', 'letters'] as const).map((m) => modelFile(m, dataDir).then(arrayBuffer)),
  ] as const);
  const service = new PaddleOcrService({ model: { detection, recognition, charactersDictionary }, detection: { maxSideLength: 1600 } });
  await service.initialize();
  return service;
});

async function readText(view: Canvas, dataDir: string): Promise<string> {
  const service = await reader(dataDir);
  return (await service.recognize(arrayBuffer(view.toBuffer('image/png')), { flatten: true, noCache: true, strategy: 'per-box' })).text;
}

const eye = once(async (dataDir) => {
  const ort = await import('onnxruntime-node');
  return { ort, session: await ort.InferenceSession.create(await modelFile('looks', dataDir)) };
});

/** A picture as a list of numbers; similar pictures give similar lists. */
async function fingerprint(img: Image | Canvas, dataDir: string): Promise<number[]> {
  const { ort, session } = await eye(dataDir);
  const N = 224;
  const ctx = createCanvas(N, N).getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, N, N);
  const k = N / Math.max(img.width, img.height);
  ctx.drawImage(img, (N - img.width * k) / 2, (N - img.height * k) / 2, img.width * k, img.height * k);
  const px = ctx.getImageData(0, 0, N, N).data;
  const input = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) for (let ch = 0; ch < 3; ch++) input[ch * N * N + i] = px[i * 4 + ch] / 127.5 - 1;
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, N, N]) });
  const v = Array.from(out.pooler_output.data as Float32Array);
  const len = Math.hypot(...v);
  return v.map((x) => x / len);
}

const YEARS = 10 * 365 * 86400;
const known = new Map<string, number[]>(); // picture address -> fingerprint

/** Prepare the fingerprints of all catalog pictures. The first run takes a minute or two; after that they are kept. */
/** Have everything loaded before the first photo arrives. */
export const prepare = (store: Store, dataDir: string) => Promise.all([reader(dataDir), learnPictures(store, dataDir)]);

let learning: Promise<void> | null = null;
function learnPictures(store: Store, dataDir: string) {
  learning ??= learn(store, dataDir).finally(() => { learning = null; });
  return learning;
}

async function learn(store: Store, dataDir: string) {
  for (const { imageUrl } of [...store.all()]) {
    if (!imageUrl || known.has(imageUrl)) continue;
    const key = `looks:${imageUrl}`;
    let v = store.cacheGet(key, YEARS) as number[] | null;
    if (!v) {
      const pic = await picture({ imageUrl }, dataDir);
      if (!pic) continue;
      v = await fingerprint(await loadImage(pic), dataDir);
      store.cachePut(key, v);
    }
    known.set(imageUrl, v);
  }
}

async function looksLike(img: Canvas, store: Store, dataDir: string): Promise<Map<string, number>> {
  const v = await fingerprint(img, dataDir);
  // Pictures that could not be fetched before get another chance, without making this photo wait.
  learnPictures(store, dataDir).catch(() => undefined);
  const out = new Map<string, number>();
  for (const c of store.all()) {
    const ref = c.imageUrl && known.get(c.imageUrl);
    // Unrelated bottles score up to about 0.6 and the same one around 0.9: stretch that range to 0..1.
    if (ref) out.set(c.id, Math.min(1, Math.max(0, (ref.reduce((sum, x, i) => sum + x * v[i], 0) - 0.6) / 0.3)));
  }
  return out;
}

// Short forms people and bottles use for houses.
const ALIASES: Record<string, string> = { ysl: 'yves saint laurent', jpg: 'jean paul gaultier', mfk: 'maison francis kurkdjian', pdm: 'parfums de marly', ck: 'calvin klein', dg: 'dolce gabbana', ea: 'emporio armani', mont: 'montblanc' };
// Words on almost every bottle: they help tell EDT from EDP apart but must not make a match on their own.
const GENERIC = new Set(['eau', 'de', 'du', 'parfum', 'toilette', 'pour', 'homme', 'for', 'men', 'him', 'the', 'le', 'la', 'edp', 'edt', 'extrait', 'cologne', 'spray', 'ml', 'paris']);

/** How well the words on the photo fit a cologne. Brand and name both count; typos and glued words are tolerated. */
function textScore(c: Cologne, words: string[]) {
  const brandT = tokens(c.brand), nameT = tokens(c.name);
  // What sets this one apart: "Versace Pour Homme" is not proven by reading "VERSACE".
  const core = nameT.filter((t) => !GENERIC.has(t) && !brandT.includes(t));
  const brand = matchScore(brandT, words);
  let name = matchScore(nameT, words);
  let coreScore = core.length ? matchScore(core, words) : name;
  // "BLEUDECHANEL" or "TrerNuit": compare names of several words without spaces too.
  const short = tokens(normalize(c.name).replace(/ (eau de (parfum|toilette)|extrait)$/, ''));
  const all = words.join('');
  const glued = (parts: string[]) => {
    const s = parts.join(''), typos = Math.floor(s.length / 4);
    return parts.length > 1 && s.length >= 5 && (all.includes(s) || words.some((w) => editDistance(s, w, typos) <= typos));
  };
  if (glued(core) || glued(short)) {
    coreScore = Math.max(coreScore, 0.9);
    name = Math.max(name, 0.9);
  }
  // Names like "Y" are only believable next to their brand.
  if (core.join('').length <= 2 && core.length && brand < 0.5) return { score: 0, named: false };
  if (coreScore < 0.5) return { score: 0.35 * brand, named: false };
  // A longer name fully read ("Sauvage Elixir") beats the shorter one it contains ("Sauvage").
  return { score: 0.35 * brand + 0.65 * name + (coreScore >= 0.9 ? 0.08 * Math.max(0, core.length - 1) : 0), named: coreScore >= 0.65 };
}

/** Rank the catalog by the words and the looks of a photo. */
export function matchPhoto(store: Store, { text, looks }: Reading) {
  const words = [...new Set(tokens(text).flatMap((w) => (ALIASES[w] ? [w, ...ALIASES[w].split(' ')] : [w])))];
  const ranked = store.all()
    .map((cologne) => {
      const look = looks.get(cologne.id) ?? 0;
      const { score, named } = textScore(cologne, words);
      // Same brand and a similar bottle is a good guess, not a certainty: that takes the name or a near-identical look.
      return { cologne, score: Math.round((score + 0.8 * look) * 100) / 100, proven: named || look >= 0.85 };
    })
    .filter((x) => x.score >= 0.3)
    .sort((a, b) => b.score - a.score || b.cologne.name.length - a.cologne.name.length)
    .slice(0, 5);
  const [a, b] = ranked;
  const confident = !!a && a.proven && a.score >= 0.75 && (!b || a.score - b.score >= 0.1);
  return { words, candidates: ranked.map(({ cologne, score }) => ({ cologne, score })), confident };
}
