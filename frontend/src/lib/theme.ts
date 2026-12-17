import type { TextStyle } from 'react-native';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];

export interface Palette {
  bg: string; surface: string; ink: string; muted: string; line: string; accent: string; accentInk: string; accentSoft: string;
}

// One accent per season; every neutral leans toward that season's hue.
export const PALETTES: Record<Season, Palette> = {
  winter: { bg: '#F2F4F8', surface: '#FFFFFF', ink: '#0F1522', muted: '#566070', line: '#DCE1EA', accent: '#1E3A6E', accentInk: '#FFFFFF', accentSoft: '#DCE4F2' },
  spring: { bg: '#F2F6F0', surface: '#FFFFFF', ink: '#111A10', muted: '#56644F', line: '#D9E2D4', accent: '#3D6A37', accentInk: '#FFFFFF', accentSoft: '#DAE8D3' },
  summer: { bg: '#F1F6FA', surface: '#FFFFFF', ink: '#0E1A24', muted: '#536573', line: '#D6E2EB', accent: '#22689C', accentInk: '#FFFFFF', accentSoft: '#D5E7F5' },
  autumn: { bg: '#F6F1ED', surface: '#FFFFFF', ink: '#1E140E', muted: '#695A4F', line: '#E5DAD1', accent: '#9C4C1B', accentInk: '#FFFFFF', accentSoft: '#F1DCCB' },
};

export function seasonFor(d = new Date(), hemisphere: 'north' | 'south' = 'north'): Season {
  const m = d.getMonth();
  const north: Season = m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  if (hemisphere === 'north') return north;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[north];
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { s: 6, m: 10 } as const;

export const fonts = { regular: 'FamiljenGrotesk_400Regular', medium: 'FamiljenGrotesk_500Medium' } as const;

// One family, two weights. Tracking only on display sizes.
export const type: Record<'display' | 'title' | 'heading' | 'body' | 'small' | 'number', TextStyle> = {
  display: { fontFamily: fonts.medium, fontSize: 64, lineHeight: 64, letterSpacing: -1.3 },
  title: { fontFamily: fonts.medium, fontSize: 34, lineHeight: 38, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.medium, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  number: { fontFamily: fonts.medium, fontSize: 40, lineHeight: 44, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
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

export const ease = [0.22, 1, 0.36, 1] as const; // expo out
