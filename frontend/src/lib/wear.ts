import type { Entry } from './store';
import type { Season } from './theme';

const local = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export const sameDay = (iso?: string, d = new Date()) => !!iso && local(new Date(iso)) === local(d);

/**
 * What to wear, first the one worn today, last the one from yesterday so it isn't the same every day.
 * `best` is the server's order; without it (offline) the seasons of each cologne decide.
 */
export function wearOrder(entries: Entry[], best: string[] | undefined, season: Season, now = new Date()): string[] {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const place = (e: Entry) => {
    const server = best?.indexOf(e.id) ?? -1;
    if (server >= 0) return server;
    const s = e.snapshot.seasons.indexOf(season);
    return (best?.length ?? 0) + (s < 0 ? 9 : s);
  };
  const turn = (e: Entry) => (sameDay(e.lastWorn, now) ? 0 : sameDay(e.lastWorn, yesterday) ? 2 : 1);
  return [...entries].sort((a, b) => turn(a) - turn(b) || place(a) - place(b)).map((e) => e.id);
}
