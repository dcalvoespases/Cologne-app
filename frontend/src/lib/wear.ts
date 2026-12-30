import type { Entry } from './store';
import { suits, type Season } from './theme';

export type Part = 'day' | 'evening';
export const partNow = (d = new Date()): Part => (d.getHours() >= 18 || d.getHours() < 5 ? 'evening' : 'day');

const local = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** Same calendar day where the phone is, not in universal time. */
export const sameDay = (iso?: string, d = new Date()) => !!iso && local(new Date(iso)) === local(d);

/**
 * What I own, best to wear first. `best` is the server's order; without it (offline) the ones made for the season come first.
 * Wearing one never changes the order, so nothing moves under the finger.
 */
export function wearOrder(entries: Entry[], best: string[] | undefined, season: Season): string[] {
  const place = (e: Entry) => {
    const server = best?.indexOf(e.id) ?? -1;
    if (server >= 0) return server;
    return (best?.length ?? 0) + (suits(e.snapshot.seasons, season) ? 0 : 2) + (e.snapshot.seasons[0] === season ? 0 : 1);
  };
  return [...entries].sort((a, b) => place(a) - place(b)).map((e) => e.id);
}
