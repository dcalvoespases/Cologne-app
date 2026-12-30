import type { TextStyle } from 'react-native';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];

/** One neutral page all year; the season only colors what you can press or have chosen, and the top of Home. */
const NEUTRAL = { bg: '#F3F4F5', surface: '#FFFFFF', ink: '#15181A', muted: '#5A6166', line: '#DCDFE1', control: '#858C91' };

export interface Palette extends Record<keyof typeof NEUTRAL, string> {
  accent: string; button: string; buttonInk: string; accentText: string; accentSoft: string;
}

// Winter and autumn buttons are one step deeper than the accent so their label can be white; every text pair is above 4.5:1.
export const PALETTES: Record<Season, Palette> = {
  winter: { ...NEUTRAL, accent: '#0288D1', button: '#0277BD', buttonInk: '#FFFFFF', accentText: '#02629A', accentSoft: '#CFE8F7' },
  spring: { ...NEUTRAL, accent: '#2ECC71', button: '#2ECC71', buttonInk: '#15181A', accentText: '#12703A', accentSoft: '#CDF2DB' },
  summer: { ...NEUTRAL, accent: '#FFB300', button: '#FFB300', buttonInk: '#15181A', accentText: '#855600', accentSoft: '#FFE7AE' },
  autumn: { ...NEUTRAL, accent: '#E65100', button: '#C74600', buttonInk: '#FFFFFF', accentText: '#A83A00', accentSoft: '#FBD9C6' },
};

export function seasonFor(d = new Date(), hemisphere: 'north' | 'south' = 'north'): Season {
  const m = d.getMonth();
  const north: Season = m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  if (hemisphere === 'north') return north;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[north];
}

/** Made for a season: one of its first two. The server's gaps use the same rule, so Home and Collection agree. */
export const suits = (seasons: Season[], s: Season) => seasons.slice(0, 2).includes(s);

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { s: 8, m: 12 } as const;

export const fonts = { regular: 'FamiljenGrotesk_400Regular', bold: 'FamiljenGrotesk_700Bold' } as const;

// One family, two weights, four sizes.
export const type: Record<'title' | 'heading' | 'body' | 'small', TextStyle> = {
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36 },
  heading: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
};

/**
 * Six plain smells that every accord belongs to. Their color is only used in the family drawings
 * and in the bottle drawn for colognes without a picture.
 */
export const FAMILIES = {
  fresh: { color: '#62D0D3', accords: ['citrus', 'fresh', 'aquatic', 'green', 'aromatic', 'lavender', 'fresh spicy', 'salty', 'mineral', 'metallic', 'fougere', 'musky'] },
  floral: { color: '#F8A5C6', accords: ['floral', 'iris', 'violet', 'powdery'] },
  fruity: { color: '#C6A4F5', accords: ['fruity', 'coconut'] },
  sweet: { color: '#FFD152', accords: ['vanilla', 'sweet', 'almond', 'honey', 'coffee', 'chestnut', 'boozy', 'rum'] },
  warm: { color: '#FF9350', accords: ['warm spicy', 'amber', 'cinnamon', 'cumin', 'incense', 'tobacco'] },
  woody: { color: '#93CC6E', accords: ['woody', 'oud', 'vetiver', 'patchouli', 'mossy', 'earthy', 'leather', 'smoky', 'animalic'] },
} as const;
export type Family = keyof typeof FAMILIES;
export const FAMILY_NAMES = Object.keys(FAMILIES) as Family[];

/** The family of the strongest accord we know. */
export function familyOf(accords: string[]): Family | null {
  for (const a of accords) {
    const k = a.toLowerCase();
    const f = FAMILY_NAMES.find((n) => (FAMILIES[n].accords as readonly string[]).includes(k));
    if (f) return f;
  }
  return null;
}

export const ease = [0.22, 1, 0.36, 1] as const; // expo out
