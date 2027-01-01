import { strip, groundTone } from '@/lib/colour';
import { SEASON_TONES, type Season } from '@/lib/theme';
import type { Part } from '@/lib/wear';

/** `k` of the way from one colour to the other. */
const mix = (from: string, to: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

/**
 * Behind one big bottle outside: its ground, the text that reads on it, and a softer text for what is not chosen (3:1 or more, for big letters).
 * By day always light, whatever the bottle; the night takes half of its strength away.
 */
export function sceneTones(tint: string | null, season: Season, part: Part): { ground: string; ink: string; soft: string } {
  const own = tint ?? SEASON_TONES[season];
  const [ground, ink] = strip(part === 'day' ? groundTone(own, 0.76) : mix(groundTone(own, 0.3), '#2C2D30', 0.5));
  return { ground, ink, soft: mix(ground, ink, 0.66) };
}
