import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type TabIconName = 'today' | 'browse' | 'identify' | 'collection' | 'news';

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
