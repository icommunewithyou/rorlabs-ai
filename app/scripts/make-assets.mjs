/* Renders the Orbit logo SVGs into the PNG sources that @capacitor/assets and the pages need:
     resources/icon-only.png, icon-foreground.png, icon-background.png, splash.png, splash-dark.png
     android/app/src/main/res/drawable-<dpi>/ic_stat_ror.png  (white status-bar icon for notifications)
     ../배포/site/icons/icon-192.png, icon-512.png, maskable-512.png (same files the VPS serves) */
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const site = join(root, '..', '배포', 'site');
const res = join(root, 'resources');
mkdirSync(res, { recursive: true });

const mark = (stroke, dot) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <circle cx="32" cy="32" r="24" fill="none" stroke="${stroke}" stroke-width="6" stroke-linecap="round" stroke-dasharray="113 38" transform="rotate(135 32 32)"/>
  <circle cx="32" cy="32" r="7" fill="${stroke}"/>
  <circle cx="51" cy="13" r="5" fill="${dot}"/>
</svg>`;
const tile = (size, bg, stroke, dot, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
  <rect width="64" height="64" fill="${bg}"/>
  <g transform="translate(${32 - 32 * scale},${32 - 32 * scale}) scale(${scale})">${mark(stroke, dot).replace(/<\/?svg[^>]*>/g, '')}</g>
</svg>`;
const splash = (size, bg, stroke, dot) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${bg}"/>
  <g transform="translate(${size / 2 - 256},${size / 2 - 256}) scale(8)">${mark(stroke, dot).replace(/<\/?svg[^>]*>/g, '')}</g>
</svg>`;

const png = (svg, size, out) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(out).then(() => console.log('wrote', out));

await png(tile(1024, '#352C6B', '#A996FF', '#D2C4FF', 0.7), 1024, join(res, 'icon-only.png'));
await png(tile(1024, 'none', '#A996FF', '#D2C4FF', 0.5).replace('fill="none"/>', 'fill="none" opacity="0"/>'), 1024, join(res, 'icon-foreground.png'));
await png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#352C6B"/></svg>`, 1024, join(res, 'icon-background.png'));
await png(splash(2732, '#FBFAFF', '#8A76F7', '#D2C4FF'), 2732, join(res, 'splash.png'));
await png(splash(2732, '#1B1734', '#A996FF', '#D2C4FF'), 2732, join(res, 'splash-dark.png'));

/* Android status-bar icon: white on transparent, 24dp → mdpi 24 / hdpi 36 / xhdpi 48 / xxhdpi 72 / xxxhdpi 96 */
const white = mark('#FFFFFF', '#FFFFFF');
for (const [dpi, s] of [['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]]) {
  const d = join(root, 'android', 'app', 'src', 'main', 'res', 'drawable-' + dpi);
  mkdirSync(d, { recursive: true });
  await png(white, s, join(d, 'ic_stat_ror.png'));
}

/* web icons (PWA + apple-touch-icon), identical to what the VPS serves */
mkdirSync(join(site, 'icons'), { recursive: true });
await png(tile(192, '#352C6B', '#A996FF', '#D2C4FF', 0.7), 192, join(site, 'icons', 'icon-192.png'));
await png(tile(512, '#352C6B', '#A996FF', '#D2C4FF', 0.7), 512, join(site, 'icons', 'icon-512.png'));
await png(tile(512, '#352C6B', '#A996FF', '#D2C4FF', 0.6), 512, join(site, 'icons', 'maskable-512.png'));
