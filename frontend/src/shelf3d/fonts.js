// @ts-nocheck
// The letters printed on bottles and boxes (all under the SIL Open Font License 1.1, by their own authors; the licence of each is in its @fontsource package).
import abril from '@fontsource/abril-fatface/files/abril-fatface-latin-400-normal.woff2';
import bodoni500 from '@fontsource/bodoni-moda/files/bodoni-moda-latin-500-normal.woff2';
import bodoni700 from '@fontsource/bodoni-moda/files/bodoni-moda-latin-700-normal.woff2';
import courier400 from '@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff2';
import courier700 from '@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff2';
import familjen500 from '@fontsource/familjen-grotesk/files/familjen-grotesk-latin-500-normal.woff2';
import familjen700 from '@fontsource/familjen-grotesk/files/familjen-grotesk-latin-700-normal.woff2';
import jost400 from '@fontsource/jost/files/jost-latin-400-normal.woff2';
import jost500 from '@fontsource/jost/files/jost-latin-500-normal.woff2';
import jost600 from '@fontsource/jost/files/jost-latin-600-normal.woff2';
import league from '@fontsource/league-gothic/files/league-gothic-latin-400-normal.woff2';
import marcellus from '@fontsource/marcellus/files/marcellus-latin-400-normal.woff2';
import michroma from '@fontsource/michroma/files/michroma-latin-400-normal.woff2';
import oranienbaum from '@fontsource/oranienbaum/files/oranienbaum-latin-400-normal.woff2';
import sofia from '@fontsource/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-700-normal.woff2';

const FILES = [
  ['Abril Fatface', 400, abril], ['Bodoni Moda', 500, bodoni500], ['Bodoni Moda', 700, bodoni700], ['Courier Prime', 400, courier400], ['Courier Prime', 700, courier700],
  ['Familjen Grotesk', 500, familjen500], ['Familjen Grotesk', 700, familjen700], ['Jost', 400, jost400], ['Jost', 500, jost500], ['Jost', 600, jost600], ['League Gothic', 400, league],
  ['Marcellus', 400, marcellus], ['Michroma', 400, michroma], ['Oranienbaum', 400, oranienbaum], ['Sofia Sans Extra Condensed', 700, sofia],
];
const here = new Set();
/** Load the letters before making bottles or boxes. If one doesn't arrive, a similar one from the phone is used, and it is asked for again next time. */
export const fontsReady = () => Promise.allSettled(FILES.filter(([, , url]) => !here.has(url)).map(async ([family, weight, url]) => {
  const f = await new FontFace(family, `url("${url}")`, { weight: String(weight) }).load(); if (!here.has(url)) { here.add(url); document.fonts.add(f); }
}));
