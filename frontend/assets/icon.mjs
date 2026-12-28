// Draws the app icon in every size it needs: `node assets/icon.mjs`. One bottle, one band per season (colors from src/lib/theme.ts).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { createCanvas, loadImage } = createRequire(join(import.meta.dirname, '../../backend/package.json'))('@napi-rs/canvas');
const BLUE = '#0288D1', INK = '#0A1620';

const bands = ['#E65100', '#FFB300', '#2ECC71', BLUE]; // autumn, summer, spring, winter
const bottle = `<clipPath id="in"><rect x="292" y="402" width="440" height="456" rx="64"/></clipPath>
<rect x="444" y="280" width="136" height="100" fill="${INK}"/><rect x="380" y="126" width="264" height="180" rx="34" fill="${INK}"/>
<rect x="250" y="360" width="524" height="540" rx="104" fill="#fff"/>
<g clip-path="url(#in)">${bands.map((c, i) => `<rect x="292" y="${402 + i * 114}" width="440" height="${456 - i * 114}" fill="${c}"/>`).join('')}</g>`;
const mono = `<path fill="#fff" fill-rule="evenodd" d="M414 126h196a34 34 0 0 1 34 34v112a34 34 0 0 1-34 34h-30v54h90a104 104 0 0 1 104 104v332a104 104 0 0 1-104 104H354a104 104 0 0 1-104-104V464a104 104 0 0 1 104-104h90v-54h-30a34 34 0 0 1-34-34V160a34 34 0 0 1 34-34zM356 402a64 64 0 0 0-64 64v164h440V466a64 64 0 0 0-64-64z"/>`;

async function draw(file, size, { art = bottle, scale = 1, bg } = {}) {
  const at = 512 - 512 * scale;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}<g transform="translate(${at} ${at}) scale(${scale})">${art}</g></svg>`;
  const c = createCanvas(size, size), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(await loadImage(Buffer.from(svg)), 0, 0, size, size);
  writeFileSync(join(import.meta.dirname, file), c.toBuffer('image/png'));
}

await Promise.all([
  draw('images/icon.png', 1024, { bg: BLUE }),
  draw('images/favicon.png', 48, { bg: BLUE, scale: 1.15 }),
  draw('images/splash-icon.png', 304),
  // Android cuts these into the phone's own shape, so the bottle stays inside the middle 60 %.
  draw('images/android-icon-foreground.png', 512, { scale: 0.68 }),
  draw('images/android-icon-monochrome.png', 432, { scale: 0.68, art: mono }),
  // The browser version (public/manifest.webmanifest).
  draw('../public/icon.png', 512, { bg: BLUE }),
  draw('../public/icon-192.png', 192, { bg: BLUE }),
  draw('../public/icon-maskable.png', 512, { bg: BLUE, scale: 0.84 }),
  draw('../public/apple-touch-icon.png', 180, { bg: BLUE }),
]);
