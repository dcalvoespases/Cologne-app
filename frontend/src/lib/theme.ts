import type { TextStyle } from 'react-native';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];

export interface Palette {
  bg: string; surface: string; ink: string; muted: string; line: string; accent: string; accentInk: string; accentText: string; accentSoft: string; wall: string;
}

// `wall` is the painted wall behind the shelf; ink stays readable on it, also in the evening.
// One accent per season; every neutral leans toward that season's hue.
// The accents are bright, so labels on them are dark (accentInk) and colored text uses a deeper shade (accentText): both stay above 4.5:1.
export const PALETTES: Record<Season, Palette> = {
  winter: { bg: '#EFF5FA', surface: '#FFFFFF', ink: '#0A1620', muted: '#51626F', line: '#D5E2EC', accent: '#0288D1', accentInk: '#0A1620', accentText: '#02629A', accentSoft: '#CFE8F7', wall: '#96CFEF' },
  spring: { bg: '#F0F8F2', surface: '#FFFFFF', ink: '#0D1A12', muted: '#4F6455', line: '#D4E6D9', accent: '#2ECC71', accentInk: '#0D1A12', accentText: '#12703A', accentSoft: '#CDF2DB', wall: '#96E0B4' },
  summer: { bg: '#FDF8EC', surface: '#FFFFFF', ink: '#1F1704', muted: '#6B5E42', line: '#EDE2C6', accent: '#FFB300', accentInk: '#1F1704', accentText: '#855600', accentSoft: '#FFE7AE', wall: '#FFD166' },
  autumn: { bg: '#FBF2ED', surface: '#FFFFFF', ink: '#20120A', muted: '#6E594D', line: '#EDDACF', accent: '#E65100', accentInk: '#20120A', accentText: '#A83A00', accentSoft: '#FBD9C6', wall: '#FFB088' },
};

export function seasonFor(d = new Date(), hemisphere: 'north' | 'south' = 'north'): Season {
  const m = d.getMonth();
  const north: Season = m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  if (hemisphere === 'north') return north;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[north];
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { s: 6, m: 10 } as const;

export const fonts = { regular: 'FamiljenGrotesk_400Regular', bold: 'FamiljenGrotesk_700Bold' } as const;

// One family, two weights. Tracking only on display sizes.
export const type: Record<'display' | 'title' | 'heading' | 'body' | 'small' | 'number', TextStyle> = {
  display: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 62, letterSpacing: -1.3 },
  title: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 41 },
  heading: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 27 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  number: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'] },
};

// Flat colors for accords, so a cologne can be "seen" without a photo.
const ACCORD_COLORS: Record<string, string> = {
  citrus: '#E6C140', fresh: '#9CCFC2', aquatic: '#5A9FCC', green: '#78A057', aromatic: '#8BA196', lavender: '#958AC6',
  'fresh spicy': '#C4AE4F', 'warm spicy': '#B0532A', sweet: '#D6879C', vanilla: '#E6D3AA', woody: '#876646', amber: '#C6863A',
  leather: '#573B29', tobacco: '#77502E', powdery: '#DFC9D3', iris: '#A497C4', fruity: '#DD7559', floral: '#E59CB1',
  musky: '#D3C8BC', smoky: '#6B6762', oud: '#483125', earthy: '#79664F', coffee: '#4B322B', honey: '#D69F3B',
  boozy: '#965729', rum: '#965729', almond: '#D4BE9E', coconut: '#EDE5D3', salty: '#A2BBC3', metallic: '#9DA4AB',
  mossy: '#5B6842', incense: '#85796D', animalic: '#674A39', violet: '#7A66A4', cumin: '#A17841', vetiver: '#6C774C',
  mineral: '#96A1A4', patchouli: '#674C37', cinnamon: '#9C4F2B', fougere: '#6C8C67', chestnut: '#764828',
};
export function accordColor(name: string): string {
  const k = name.toLowerCase();
  if (ACCORD_COLORS[k]) return ACCORD_COLORS[k];
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h}, 22%, 62%)`;
}

/**
 * Six plain smells that every accord belongs to. The card color says which one, so color always means smell.
 * All six keep the dark ink above 4.5:1.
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
