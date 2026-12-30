import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import es from './locales/es.json';
import ca from './locales/ca.json';

// Adding a language = add a JSON file here and to LANGUAGES.
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'ca', name: 'Català' },
] as const;

const device = getLocales()[0]?.languageCode ?? 'en';

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, es: { translation: es }, ca: { translation: ca } },
  lng: 'en', // English by default; Settings can switch to another language or follow the phone
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function setLanguage(code: string | null) {
  const target = code ?? (LANGUAGES.some((l) => l.code === device) ? device : 'en');
  if (i18n.language !== target) i18n.changeLanguage(target);
  // So screen readers on the web speak with the right voice.
  if (typeof document !== 'undefined') document.documentElement.lang = target;
}

export const money = (n: number, lang = i18n.language) =>
  new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

/** What a cologne smells of in everyday words: "warm spicy" reads "cinnamon and cloves". */
export const smells = (accords: string[], max = 3) =>
  accords.slice(0, max).map((a) => i18n.t(`accord.${a.toLowerCase()}`, { defaultValue: a.toLowerCase() })).join(', ');

/**
 * A sentence about what it smells of. Languages that change "de" before a vowel (Catalan "d'encens") say so
 * in the `…Vowel` version of the text; in the others both versions are the same.
 */
export const smellsLike = (accords: string[], max = 3, key = 'cologne.smells') => {
  const s = smells(accords, max);
  return s ? i18n.t(/^[aeiouhàáèéíïòóúü]/i.test(s) ? `${key}Vowel` : key, { smells: s }) : '';
};

export const shortDate = (iso: string, lang = i18n.language) =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

export default i18n;
