import { wearDay } from '../lib/wear.ts';

/** Whole wear days between two moments: something worn at 01:00 belongs to the evening before. */
const daysBetween = (iso: string, now: Date) => {
  const day = (d: Date) => { const [y, m, n] = wearDay(d).split('-').map(Number); return Date.UTC(y, m - 1, n); };
  return Math.max(0, Math.round((day(now) - day(new Date(iso))) / 86_400_000));
};
/** "9 days ago", "2 weeks ago", "2 months ago", in the active language. */
export function ago(iso: string, now: Date, lang: string): string {
  const d = daysBetween(iso, now);
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] = d <= 10 ? [d, 'day'] : d < 56 ? [Math.round(d / 7), 'week'] : d < 350 ? [Math.round(d / 30.4), 'month'] : [Math.round(d / 365.25), 'year'];
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-n, unit);
}
