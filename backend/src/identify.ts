import { createCanvas, loadImage, type Canvas, type Image } from '@napi-rs/canvas';
import { wordsOf, type Cologne, type Store } from './db.ts';
import { modelFile } from './models.ts';
import { keepTint, picture } from './pictures.ts';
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
  // One core for each picture: by default it takes every core, and learning the catalog would slow the whole computer down.
  return { ort, session: await ort.InferenceSession.create(await modelFile('looks', dataDir), { intraOpNumThreads: 1 }) };
});

/** A picture as a list of numbers; similar pictures give similar lists. */
async function fingerprint(img: Image | Canvas, dataDir: string): Promise<Float32Array> {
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
  const v = out.pooler_output.data as Float32Array;
  const len = Math.hypot(...v);
  return v.map((x) => x / len);
}

const YEARS = 10 * 365 * 86400;
const known = new Map<string, Float32Array>(); // picture address -> fingerprint

/** Have everything loaded before the first photo arrives. */
export const prepare = (store: Store, dataDir: string) => Promise.all([reader(dataDir), learnPictures(store, dataDir)]);

let learning: Promise<void> | null = null;
function learnPictures(store: Store, dataDir: string) {
  learning ??= learn(store, dataDir).finally(() => { learning = null; });
  return learning;
}

/**
 * Fingerprint the catalog pictures, best known colognes first. The first run takes a while in the background
 * (see README); after that they are kept.
 */
async function learn(store: Store, dataDir: string) {
  // Houses that copy hundreds of perfumes sell them all in the same bottle: nothing to learn from its looks.
  const urls = store.all().filter((c) => c.kind === 'original' || c.cloneOf).map((c) => c.imageUrl)
    .filter((u): u is string => !!u && !known.has(u));
  const next = urls.values();
  // Mostly waiting for downloads, so two at a time.
  await Promise.all(Array.from({ length: 2 }, async () => {
    for (const imageUrl of next) {
      const key = `looks:${imageUrl}`;
      const kept = store.cacheGet(key, YEARS) as string | number[] | null;
      if (kept) {
        known.set(imageUrl, typeof kept === 'string' ? new Float32Array(arrayBuffer(Buffer.from(kept, 'base64'))) : Float32Array.from(kept));
        // Let requests in between: thousands of these are read at every start.
        if (known.size % 200 === 0) await new Promise((r) => setImmediate(r));
        continue;
      }
      const pic = await picture({ imageUrl }, dataDir);
      if (!pic) continue;
      void keepTint(store, imageUrl, dataDir);
      const v = await fingerprint(await loadImage(pic), dataDir);
      store.cachePut(key, Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64'));
      known.set(imageUrl, v);
    }
  }));
}

async function looksLike(img: Canvas, store: Store, dataDir: string): Promise<Map<string, number>> {
  const v = await fingerprint(img, dataDir);
  // Pictures that could not be fetched before get another chance, without making this photo wait.
  learnPictures(store, dataDir).catch(() => undefined);
  const out = new Map<string, number>();
  for (const c of store.all()) {
    const ref = c.imageUrl && known.get(c.imageUrl);
    // Unrelated bottles score up to about 0.6 and the same one around 0.9: stretch that range to 0..1.
    if (!ref) continue;
    let same = 0;
    for (let i = 0; i < v.length; i++) same += ref[i] * v[i];
    out.set(c.id, Math.min(1, Math.max(0, (same - 0.6) / 0.3)));
  }
  return out;
}

// Short forms people and bottles use for houses.
const ALIASES: Record<string, string> = { ysl: 'yves saint laurent', jpg: 'jean paul gaultier', mfk: 'maison francis kurkdjian', pdm: 'parfums de marly', ck: 'calvin klein', dg: 'dolce gabbana', ea: 'emporio armani', mont: 'montblanc' };
// Words on almost every bottle: they help tell EDT from EDP apart but must not make a match on their own.
const GENERIC = new Set(['eau', 'de', 'du', 'parfum', 'toilette', 'pour', 'homme', 'for', 'men', 'him', 'the', 'le', 'la', 'edp', 'edt', 'extrait', 'cologne', 'spray', 'ml', 'paris']);

/** How well the words on the photo fit a cologne. Brand and name both count; typos and glued words are tolerated. */
function textScore(c: Cologne, words: string[]) {
  const { brand: brandT, name: nameT } = wordsOf(c);
  // What sets this one apart: "Versace Pour Homme" is not proven by reading "VERSACE".
  const core = nameT.filter((t) => !GENERIC.has(t) && !brandT.includes(t));
  const brand = matchScore(brandT, words);
  // "Paris - Paris" has nothing of its own either: any name with a word of its own goes first.
  let name = matchScore(nameT, words) * (core.length ? 1 : 0.9);
  let coreScore = core.length ? matchScore(core, words) : name;
  // "BLEUDECHANEL" or "TrerNuit": compare names of several words without spaces too.
  const short = tokens(normalize(c.name).replace(/ (eau de (parfum|toilette)|extrait)$/, ''));
  const all = words.join('');
  const glued = (parts: string[]) => {
    const s = parts.join(''), typos = Math.floor(s.length / 4);
    if (parts.length < 2 || s.length < 5) return 0;
    // Every wrong letter costs a little, so the closest name comes first.
    const wrong = all.includes(s) ? 0 : Math.min(...words.map((w) => editDistance(s, w, typos)));
    return wrong <= typos ? 0.9 - 0.02 * wrong : 0;
  };
  const joined = Math.max(glued(core), glued(short));
  coreScore = Math.max(coreScore, joined);
  name = Math.max(name, joined);
  // Names like "Y" or "D.S." are only believable next to their brand, and stray letters don't make a brand.
  if ((core.length ? core : nameT).join('').length <= 2 && matchScore(brandT.filter((t) => t.length > 2), words) < 0.5) return { score: 0, named: false, read: 0, house: false };
  if (coreScore < 0.5) return { score: 0.35 * brand, named: false, read: 0, house: false };
  // A longer name fully read ("Sauvage Elixir") beats the shorter one it contains ("Sauvage").
  return { score: 0.35 * brand + 0.65 * name + (coreScore >= 0.9 || joined ? 0.08 * Math.max(0, core.length - 1) : 0), named: coreScore >= 0.65, read: coreScore >= 0.9 ? core.length : 0, house: brand >= 0.5 };
}

/** Rank the catalog by the words and the looks of a photo. */
export function matchPhoto(store: Store, { text, looks }: Reading) {
  const words = [...new Set(tokens(text).flatMap((w) => (ALIASES[w] ? [w, ...ALIASES[w].split(' ')] : [w])))];
  const ranked = store.all()
    .map((cologne) => {
      const look = looks.get(cologne.id) ?? 0;
      const { score, named, read, house } = textScore(cologne, words);
      // Same brand and a similar bottle is a good guess, not a certainty: that takes the name or a near-identical look.
      return { cologne, score: Math.round((score + 0.8 * look) * 100) / 100, said: score, read, house, proven: named || look >= 0.85 };
    })
    .filter((x) => x.score >= 0.3)
    .sort((a, b) => b.score - a.score || b.cologne.name.length - a.cologne.name.length);
  // Between perfumes of one house the one with more of its name read goes first, not the best picture: many have none ("Colonia Pura" next to "Colonia").
  const top = ranked[0];
  const better = ranked.filter((x) => x.read > top.read && x.cologne.brand === top.cologne.brand && x.said > top.said + 0.03).sort((a, b) => b.said - a.said)[0];
  if (better) ranked.unshift(...ranked.splice(ranked.indexOf(better), 1));
  const [a, ...others] = ranked;
  // Having read "Club de Nuit Intense", plain "Club de Nuit" is no longer in the running.
  const b = others.find((x) => !(x.cologne.brand === a.cologne.brand && x.said < a.said && wordsOf(x.cologne).name.every((w) => wordsOf(a.cologne).name.includes(w))));
  // Several houses sell a "Legend": without reading which house, it stays a guess.
  const shared = !!a?.read && !a.house && ranked.some((x) => x.cologne.brand !== a.cologne.brand && x.read && x.said >= a.said);
  const confident = !!a && a.proven && !shared && a.score >= 0.75 && (!b || a.score - b.score >= 0.1 || (a === better && b === top && a.said - b.said >= 0.1));
  return { words, candidates: ranked.slice(0, 5).map(({ cologne, score }) => ({ cologne, score })), confident };
}

// Words on labels that belong to the bottle, not to the name.
const LABEL = /\b(\d+([.,]\d+)?\s*(ml|fl\.?\s*oz|oz|%)|(natural\s+)?(vaporisateur|vaporizador|spray|atomi[sz]er)(\s+natural)?|eau\s+(de\s+)?(parfum|toilette|cologne)|alcohol|alc|vol|e)\b\.?/gi;

/** A name to start from when nothing matched: the first words of the label, each once. Null when there is nothing to read. */
export function proposedName(text: string): string | null {
  const seen = new Set<string>();
  const words = text.normalize('NFC').replace(LABEL, ' ').split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => (/\p{L}{2}|\d/u.test(w)) && !seen.has(normalize(w)) && seen.add(normalize(w))).slice(0, 6);
  if (!words.some((w) => /\p{L}{2}/u.test(w))) return null;
  return words.map((w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)).join(' ').slice(0, 80);
}

/** Width and height from the first bytes of a JPEG, PNG or WebP, without decoding it; null for anything else. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (at: number, s: string) => b.length >= at + s.length && String.fromCharCode(...b.subarray(at, at + s.length)) === s;
  try {
    if (tag(1, 'PNG') && tag(12, 'IHDR')) return { width: v.getUint32(16), height: v.getUint32(20) };
    if (tag(0, 'RIFF') && tag(8, 'WEBP')) {
      if (tag(12, 'VP8X')) return { width: 1 + v.getUint16(24, true) + (b[26] << 16), height: 1 + v.getUint16(27, true) + (b[29] << 16) };
      if (tag(12, 'VP8L')) { const x = v.getUint32(21, true); return { width: 1 + (x & 0x3fff), height: 1 + ((x >> 14) & 0x3fff) }; }
      if (tag(12, 'VP8 ')) return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      // Walk the segments up to the frame header, which holds the size.
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xff) return null;
        const m = b[i + 1];
        if (m === 0xff) { i++; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: v.getUint16(i + 7), height: v.getUint16(i + 5) };
        i += 2 + (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01 ? 0 : v.getUint16(i + 2));
      }
    }
  } catch { /* cut short: let the decoder decide */ }
  return null;
}
