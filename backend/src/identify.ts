import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { Store } from './db.ts';
import { matchScore, tokens } from './text.ts';

let worker: Promise<import('tesseract.js').Worker> | null = null;

/** OCR runs on our own server with Tesseract (free, open source). The language model downloads once and is cached. */
export async function readText(image: Uint8Array, dataDir: string): Promise<string> {
  if (!worker) {
    const cachePath = join(dataDir, 'tessdata');
    mkdirSync(cachePath, { recursive: true });
    const { createWorker } = await import('tesseract.js');
    worker = createWorker('eng', 1, { cachePath });
    worker.catch(() => { worker = null; });
  }
  const { data } = await (await worker).recognize(Buffer.from(image));
  return data.text;
}

// Words on almost every bottle: they help tell EDT from EDP apart but must not make a match on their own.
// Short forms people and bottles use for houses.
const ALIASES: Record<string, string> = { ysl: 'yves saint laurent', jpg: 'jean paul gaultier', mfk: 'maison francis kurkdjian', pdm: 'parfums de marly', ck: 'calvin klein', dg: 'dolce gabbana', ea: 'emporio armani' };
const GENERIC = new Set(['eau', 'de', 'du', 'parfum', 'toilette', 'pour', 'homme', 'for', 'men', 'him', 'the', 'le', 'la', 'edp', 'edt', 'extrait', 'cologne', 'spray', 'ml', 'paris']);

/** Match words read from a bottle against the catalog. Brand and name both count; typos are tolerated. */
export function matchText(store: Store, text: string) {
  const raw = tokens(text);
  const words = [...new Set(raw.flatMap((w) => (ALIASES[w] ? [w, ...ALIASES[w].split(' ')] : [w])))];
  if (!words.length) return { words, candidates: [], confident: false };
  const candidates = store.all()
    .map((c) => {
      const brand = matchScore(tokens(c.brand), words);
      const nameT = tokens(c.name);
      const core = nameT.filter((t) => !GENERIC.has(t));
      const name = matchScore(nameT, words);
      const coreScore = core.length ? matchScore(core, words) : name;
      // A longer name fully read ("Sauvage Elixir") beats the shorter one it contains ("Sauvage").
      const extra = coreScore === 1 ? 0.08 * (core.length - 1) : 0;
      return { cologne: c, score: Math.round((0.35 * brand + 0.65 * name + extra) * 100) / 100, name: coreScore };
    })
    .filter((x) => x.name >= 0.5 && x.score >= 0.45)
    .sort((a, b) => b.score - a.score || b.cologne.name.length - a.cologne.name.length)
    .slice(0, 5)
    .map(({ cologne, score }) => ({ cologne, score }));
  const [a, b] = candidates;
  const confident = !!a && a.score >= 0.75 && (!b || a.score - b.score >= 0.08);
  return { words, candidates, confident };
}
