// What is printed on the five boxes of the bottom bar, on a 56 x 27 field. Written like the pictures in drawings.ts.
import type { Season } from '../lib/theme.ts';
import type { Shape } from './drawings.ts';

export type Place = 'today' | 'browse' | 'identify' | 'collection' | 'news';

const CREAM = '#FFF3DC', GOLD = '#F0CF8E', NAVY = '#1F2F4D', SUN = '#E0662D';
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const flake = (x: number, y: number, r: number) => [0, 60, 120].map((a) => { const c = r * Math.cos((a + 90) * Math.PI / 180), s = r * Math.sin((a + 90) * Math.PI / 180); return `M${(x - c).toFixed(2)} ${(y - s).toFixed(2)}L${(x + c).toFixed(2)} ${(y + s).toFixed(2)}`; }).join('');
const petals = (x: number, y: number, r: number) => [0, 1, 2, 3, 4].map((i) => dot(+(x + r * Math.sin(i * 1.2566)).toFixed(2), +(y - r * Math.cos(i * 1.2566)).toFixed(2), +(r * 0.72).toFixed(2))).join('');

const RISING: Shape = [SUN, 'M17.5 21.8a10.5 10.5 0 0 1 21 0z'], GROUND: Shape = [`s1.8${NAVY}`, 'M6 23.6h44'];

/** The sun coming up, with a little of the season around it. */
export const TODAY: Record<Season, readonly Shape[]> = {
  winter: [RISING, GROUND, ['s1.5#2A6CA8', flake(9, 9.5, 5) + flake(46.5, 7, 5)], ['#2A6CA8', dot(13.5, 18, 1.2) + dot(43, 16, 1.2) + dot(17, 3.5, 1.2)]],
  spring: [RISING, ['s1.8#3E7D3A', 'M9 11v12M47 14v9'], ['#3E7D3A', 'M9 21c0-3 2-5 5.5-5 0 3-2 5-5.5 5zM47 22c0-2.5-2-4.5-5-4.5 0 2.5 2 4.5 5 4.5z'], GROUND, ['#D9447C', petals(9, 9, 3.2) + petals(47, 12, 2.7)], ['#FFD24A', dot(9, 9, 1.7) + dot(47, 12, 1.4)]],
  summer: [RISING, [`s2.2${SUN}`, 'M28 7.5V3.5M19.5 10.3L16.9 7M36.5 10.3L39.1 7M14.3 16.5L10.5 14.7M41.7 16.5L45.5 14.7'], ['s1.8#1F7FA3', 'M6 23.4q2.75-2.4 5.5 0t5.5 0t5.5 0t5.5 0t5.5 0t5.5 0t5.5 0t5.5 0']],
  autumn: [RISING, GROUND, ['#A8321F', 'M5 14.5C3.5 8 7 4 14 4C14.5 11 11.5 15 5 14.5z'], ['#B06E08', 'M50.5 18C52 11.5 48.5 7.5 42 7.5C41.5 14.5 44 18.5 50.5 18z'], ['s1.1#FBE7C6', 'M6.5 13L11.5 6.8M49 16.4L44.3 10.2'], ['s1.4#A8321F', 'M5.5 14L3.5 16.5'], ['s1.4#B06E08', 'M50 17.5L52 20']],
};

/** `at`: its column in the picture. Paper and ink are those of the printed box. */
export const BOXES: Record<Place, { at: number; paper: string; ink: string; tilt?: string; shapes: readonly Shape[] }> = {
  today: { at: 0, paper: '#EDE2CC', ink: NAVY, shapes: [] },
  // A lens over a bottle
  browse: { at: 1, paper: '#22565B', ink: '#F3DBA6', shapes: [
    ['#3C8A90', dot(25, 11, 9)], [`s4.4${GOLD}`, 'M33 19L37.8 23.8'], [`s2.6${GOLD}`, dot(25, 11, 9)],
    [CREAM, 'M23.4 4.8h3.2v2.6h-3.2zM22 8.4h6a1.2 1.2 0 0 1 1.2 1.2v5.8a1.2 1.2 0 0 1-1.2 1.2h-6a1.2 1.2 0 0 1-1.2-1.2V9.6a1.2 1.2 0 0 1 1.2-1.2z'],
  ] },
  // A camera with a bottle in its lens
  identify: { at: 2, paper: '#BE3A2C', ink: '#FFFAF0', shapes: [
    [CREAM, 'M16.5 6.5h5l2-3.5h9l2 3.5h5A2.5 2.5 0 0 1 42 9v12.5a2.5 2.5 0 0 1-2.5 2.5h-23a2.5 2.5 0 0 1-2.5-2.5V9a2.5 2.5 0 0 1 2.5-2.5z'], ['#BE3A2C', dot(28, 14.8, 7)],
    [CREAM, 'M26.6 9.5h2.8v2h-2.8zM25 12.4h6a1 1 0 0 1 1 1v4.6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-4.6a1 1 0 0 1 1-1z'],
  ] },
  // Your bottles on their shelf
  collection: { at: 3, paper: '#303135', ink: '#F0D8A8', shapes: [
    [GOLD, 'M12 8.5h3v2.2h-3zM11.8 11.5h3.4a2 2 0 0 1 2 2V21.5H9.8v-8a2 2 0 0 1 2-2zM21.3 2.5h3v2.6h-3zM20.1 5.9h5.4a.8.8 0 0 1 .8.8V21.5h-7V6.7a.8.8 0 0 1 .8-.8zM31.2 10h3v2.2h-3zM31.7 13h2a3.5 3.5 0 0 1 3.5 3.5v5h-9v-5a3.5 3.5 0 0 1 3.5-3.5zM41.5 5h3v2.4h-3zM40.5 8.2h5a.8.8 0 0 1 .8.8V21.5h-6.6V9a.8.8 0 0 1 .8-.8z'],
    [`s2${GOLD}`, 'M6.5 24h43'],
  ] },
  // The folded paper
  news: { at: 4, paper: '#A5CFE0', ink: '#12304C', tilt: '-5deg', shapes: [
    ['#C9C1AE', 'M37 5.5h4.5V22a2.5 2.5 0 0 1-2.5 2.5h-3z'], ['#FFFBF2', 'M15.5 1.5h22.5V24.5H17.5a2 2 0 0 1-2-2z'],
    [NAVY, 'M18 4h17.5v4.2H18zM18 10.7h7.8v7H18z'], [`s1.5${NAVY}`, 'M28.7 11.5h6.3M28.7 14.3h6.3M28.7 17.1h6.3M18.7 21.2h16.3'],
  ] },
};
