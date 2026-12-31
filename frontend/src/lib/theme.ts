import type { TextStyle } from 'react-native';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];

/** A white page all year; colour comes from the bottles and their smells. The accents are only for screens not rebuilt yet, the browser's bar and the app icon. */
export const NEUTRAL = { bg: '#FFFFFF', surface: '#FFFFFF', ink: '#15181A', muted: '#5A6166', line: '#DCDFE1', control: '#858C91' };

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

/** The quiet block: what is not chosen, still loading or has nothing to show. */
export const QUIET = '#ECEEEF';
/** The season's own ground, for its tree and for the landscape. */
export const SEASON_TONES: Record<Season, string> = { winter: '#28473C', spring: '#A3B58F', summer: '#E6B852', autumn: '#7D2A2B' };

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

const bold = (fontSize: number, lineHeight: number, letterSpacing = 0): TextStyle => ({ fontFamily: fonts.bold, fontSize, lineHeight, letterSpacing });
const regular = (fontSize: number, lineHeight: number): TextStyle => ({ fontFamily: fonts.regular, fontSize, lineHeight });
// One family, two weights. Nothing under 14.
export const type = {
  /** The day of a release, as big as its bottle. */
  day: bold(112, 96, -4),
  /** A number that is the answer: days in a wall, times worn. */
  count: bold(44, 44, -0.9),
  title: bold(30, 36, -0.3),
  /** The name of the cologne you look at; `longName` over 26 letters. */
  name: bold(24, 28, -0.2),
  longName: bold(20, 24),
  section: bold(20, 24),
  block: bold(18, 22),
  label: bold(15, 18),
  body: regular(16, 24),
  second: regular(15, 20),
  caption: regular(14, 18),
  // Of the screens not rebuilt yet.
  heading: bold(20, 26),
  small: regular(14, 20),
} satisfies Record<string, TextStyle>;

/**
 * Six plain smells that every accord belongs to. `sign` is the one that stands for the family in the look;
 * the colors are only used in the old family drawings.
 */
export const FAMILIES = {
  fresh: { color: '#62D0D3', sign: 'citrus', accords: ['citrus', 'fresh', 'aquatic', 'green', 'aromatic', 'lavender', 'fresh spicy', 'salty', 'mineral', 'metallic', 'fougere', 'musky'] },
  floral: { color: '#F8A5C6', sign: 'floral', accords: ['floral', 'iris', 'violet', 'powdery'] },
  fruity: { color: '#C6A4F5', sign: 'fruity', accords: ['fruity', 'coconut'] },
  sweet: { color: '#FFD152', sign: 'vanilla', accords: ['vanilla', 'sweet', 'almond', 'honey', 'coffee', 'chestnut', 'boozy', 'rum'] },
  warm: { color: '#FF9350', sign: 'cinnamon', accords: ['warm spicy', 'amber', 'cinnamon', 'cumin', 'incense', 'tobacco'] },
  woody: { color: '#93CC6E', sign: 'woody', accords: ['woody', 'oud', 'vetiver', 'patchouli', 'mossy', 'earthy', 'leather', 'smoky', 'animalic'] },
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
