import i18n, { money } from '@/i18n';
import type { Card } from '@/lib/api';
import type { Season } from '@/lib/theme';

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Autumn and winter": joined the way the language does it. */
export const listOf = (words: string[]) => (typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(i18n.language).format(words) : words.join(', '));
/** A smell in everyday words, with a capital: "warm spicy" is "Cinnamon and cloves". */
export const smellName = (word: string) => capital(i18n.t(`accord.${word.toLowerCase()}`));
export const percent = (n: number) => new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(n);

/** The order of the year, for the trees. */
export const YEAR: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const seasonsText = (on: Season[]) =>
  on.length === 4 ? i18n.t('panel.allYear') : capital(listOf(YEAR.filter((s) => on.includes(s)).map((s) => i18n.t(`season.${s}`).toLowerCase())));

/** The line under a name in walls and rows: "Lattafa, €30". Empty when neither is known. */
export const lineOf = (item: Pick<Card, 'brand' | 'price'>) => [item.brand, item.price != null && money(item.price)].filter(Boolean).join(', ');
