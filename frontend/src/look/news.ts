import type { Season } from '../lib/theme';
import { SIGNS } from './drawings.ts';

/** The day of an arrival in big and its month by the language; null without a whole date: a day is never invented. */
export function dayOf(date: string | undefined, lang: string, month: 'long' | 'short' = 'short') {
  const at = date && /^\d{4}-\d{2}-\d{2}/.test(date) ? new Date(`${date.slice(0, 10)}T12:00:00Z`) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const say = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' }).format(at);
  return { day: say({ day: 'numeric' }), month: say({ month }), full: say({ day: 'numeric', month: 'long' }) };
}

const SEASON_WORDS: Record<string, Season> = { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn', fall: 'autumn' };
const first = (words: string[]) => { const re = new RegExp(`\\b(${words.join('|')})s?\\b`, 'i'); return (text: string) => re.exec(text)?.[1].toLowerCase(); };
// Longest first, so "warm spicy" goes before a shorter word at the same place.
const smell = first(Object.keys(SIGNS).sort((a, b) => b.length - a.length)), season = first(Object.keys(SEASON_WORDS));

/** What an article is about: the first smell it names, else a season, else null. The journal is in English. */
export function topicOf(text: string): { smell: string } | { season: Season } | null {
  const word = smell(text), time = season(text);
  return word ? { smell: word } : time ? { season: SEASON_WORDS[time] } : null;
}
