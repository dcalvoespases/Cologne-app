/** Lowercase, strip accents and punctuation: "Égoïste" -> "egoiste". */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokens(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

/** Edit distance where two neighbouring letters swapped ("suavage") count as one edit; stops early once it exceeds `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    before = prev;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * How well query tokens match a haystack of tokens, 0..1.
 * Exact or prefix match counts fully, a typo (1 edit per 4 letters) counts 0.7.
 */
export function matchScore(query: string[], hay: string[]): number {
  if (!query.length) return 0;
  let total = 0;
  for (const q of query) {
    let best = 0;
    for (const h of hay) {
      if (h === q) { best = 1; break; }
      if (h.startsWith(q) && q.length >= 2) best = Math.max(best, 0.9);
      else if (q.length >= 4) {
        const allowed = Math.floor(q.length / 4);
        if (editDistance(q, h.slice(0, Math.max(q.length, h.length)), allowed) <= allowed) best = Math.max(best, 0.7);
      }
    }
    total += best;
  }
  return total / query.length;
}

export function slugify(s: string): string {
  return normalize(s).replace(/ /g, '-');
}
