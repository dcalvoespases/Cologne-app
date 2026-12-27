import type { ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/lib/store';
import { accordColor, type Family } from '@/lib/theme';

export type TabIconName = 'today' | 'browse' | 'identify' | 'collection' | 'news';

// Body of the bottle: width, height, corner. A cologne always gets the same one.
const BOTTLES = [[26, 32, 4], [32, 28, 9], [20, 34, 3], [30, 30, 15]] as const;

/** A drawn bottle for colognes without a picture: the liquid shows its accords, the strongest one on top. */
export function BottleIcon({ id, accords, size, bare }: { id: string; accords: string[]; size: number; bare?: boolean }) {
  const { c } = useTheme();
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [w, h, r] = BOTTLES[hash % BOTTLES.length];
  const x = (56 - w) / 2, y = 50 - h;
  const bands = accords.slice(0, 4);
  // Bands of 5, 4, 3, 2 parts, like the accords bar on the cologne page: how many parts come before band i.
  const before = (i: number) => i * (bands.length + 1) - (i * (i - 1)) / 2;
  const part = h / Math.max(1, before(bands.length));
  const clip = `bottle-${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs><ClipPath id={clip}><Rect x={x} y={y} width={w} height={h} rx={r} /></ClipPath></Defs>
      {bare ? null : <Rect width={56} height={56} fill={c.surface} />}
      <G clipPath={`url(#${clip})`}>
        <Rect x={x} y={y} width={w} height={h} fill={bare ? c.surface : c.accentSoft} />
        {bands.map((a, i) => <Rect key={a} x={x} y={y + before(i) * part} width={w} height={h} fill={accordColor(a)} />)}
      </G>
      <Rect x={x} y={y} width={w} height={h} rx={r} fill="none" stroke={c.ink} strokeWidth={1.6} />
      <Rect x={25} y={y - 4} width={6} height={4} fill={c.ink} />
      <Rect x={22} y={y - 11} width={12} height={7} rx={1.5} fill={c.ink} />
    </Svg>
  );
}

/** One flat object per smell family, for people who don't know the words yet. */
export function FamilyIcon({ name, size = 72 }: { name: Family; size?: number }) {
  const shapes: Record<Family, ReactNode> = {
    // A slice of lemon.
    fresh: (
      <>
        <Circle cx={32} cy={32} r={26} fill="#FFD93B" />
        <Circle cx={32} cy={32} r={22} fill="#FFFBE6" />
        {[0, 60, 120, 180, 240, 300].map((a) => <Path key={a} d="M32 29.5L24.5 14.5a18.5 18.5 0 0 1 15 0z" fill="#FFE568" rotation={a} origin="32, 32" />)}
      </>
    ),
    floral: (
      <>
        {[0, 72, 144, 216, 288].map((a) => <Ellipse key={a} cx={32} cy={17} rx={10} ry={13} fill="#FFF6FA" rotation={a} origin="32, 32" />)}
        <Circle cx={32} cy={32} r={7.5} fill="#FFC21F" />
      </>
    ),
    // Two cherries.
    fruity: (
      <>
        <Path d="M20 42C22 26 32 14 44 9M44 44C46 30 46 18 44 9" stroke="#3C6B2F" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M44 9c6-4 13-3 16 1-5 4-11 4-16-1z" fill="#4E8A3C" />
        <Circle cx={19} cy={46} r={12} fill="#C4203F" />
        <Circle cx={45} cy={48} r={12} fill="#DB2C4D" />
      </>
    ),
    // A wrapped sweet.
    sweet: (
      <>
        <Path d="M20 32L4 21v22zM44 32l16-11v22z" fill="#F0587E" />
        <Circle cx={32} cy={32} r={16} fill="#FF7E9D" />
        <Path d="M24 18.2c5 8 5 19.6 0 27.600M32 16c5 9 5 23 0 32M40 18.200c4 8 4 19.6 0 27.6" stroke="#FFF1F4" strokeWidth={3.5} fill="none" />
      </>
    ),
    warm: (
      <>
        <Path d="M34 4c3 12 18 18 18 35a20 20 0 0 1-40 0c0-9 5-14 9-20 1 5 3 7 6 8 0-9 1-16 7-23z" fill="#C62A12" />
        <Path d="M33 30c2 6 9 9 9 17a10 10 0 0 1-20 0c0-7 8-9 11-17z" fill="#FFC93D" />
      </>
    ),
    // The end of a log.
    woody: (
      <>
        <Circle cx={32} cy={32} r={26} fill="#6A4128" />
        <Circle cx={32} cy={32} r={21.5} fill="#DDAF7C" />
        <Circle cx={32} cy={32} r={14.5} fill="none" stroke="#A8744A" strokeWidth={2.5} />
        <Circle cx={32} cy={32} r={7.5} fill="none" stroke="#A8744A" strokeWidth={2.5} />
      </>
    ),
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shapes[name]}
    </Svg>
  );
}

/**
 * Line icons for the bottom bar, drawn on a 24 grid with one stroke weight.
 * `fill` is the accent detail shown only on the active tab; pass null for the outline alone.
 */
export function TabIcon({ name, color, fill, size = 26 }: { name: TabIconName; color: string; fill: string | null; size?: number }) {
  const s = { stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const f = fill ? { fill, stroke: 'none' } : null;
  const shapes: Record<TabIconName, ReactNode> = {
    // A sun on the horizon: today.
    today: (
      <>
        {f && <Path d="M6.5 17.5a5.5 5.5 0 0 1 11 0z" {...f} />}
        <Path d="M6.5 17.5a5.5 5.5 0 0 1 11 0" {...s} />
        <Path d="M3 17.5h18M12 5.5v2.5M5.6 8.6l1.7 1.7M18.4 8.6l-1.7 1.7M8 20.5h8" {...s} />
      </>
    ),
    // A shelf of four: browse the catalog.
    browse: (
      <>
        {f && <Rect x={4} y={4} width={7} height={7} rx={1.6} {...f} />}
        <Rect x={4} y={4} width={7} height={7} rx={1.6} {...s} />
        <Rect x={13} y={4} width={7} height={7} rx={1.6} {...s} />
        <Rect x={4} y={13} width={7} height={7} rx={1.6} {...s} />
        <Rect x={13} y={13} width={7} height={7} rx={1.6} {...s} />
      </>
    ),
    // A viewfinder: point the camera at a bottle.
    identify: (
      <>
        {f && <Circle cx={12} cy={12} r={3.2} {...f} />}
        <Path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3" {...s} />
        <Circle cx={12} cy={12} r={3.2} {...s} />
      </>
    ),
    // A bottle that fills when it's yours.
    collection: (
      <>
        {f && <Path d="M6.5 13.5h11v5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" {...f} />}
        <Rect x={9.5} y={2.75} width={5} height={3.25} rx={0.8} {...s} />
        <Path d="M10.5 6v2.5M13.5 6v2.5" {...s} />
        <Rect x={6.5} y={8.5} width={11} height={12.5} rx={2.5} {...s} />
      </>
    ),
    // A page with a headline: news.
    news: (
      <>
        {f && <Rect x={7.5} y={7.5} width={9} height={3.5} rx={0.8} {...f} />}
        <Rect x={4} y={4} width={16} height={16} rx={2.2} {...s} />
        <Rect x={7.5} y={7.5} width={9} height={3.5} rx={0.8} {...s} />
        <Path d="M7.5 14.5h9M7.5 17h5" {...s} />
      </>
    ),
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shapes[name]}
    </Svg>
  );
}
