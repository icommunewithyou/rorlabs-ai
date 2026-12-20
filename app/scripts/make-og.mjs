/* Renders the share preview (og:image, 1200x630) that KakaoTalk, Naver and others show for rorlabs.ai links:
     ../배포/site/icons/og-image.png
   Text is drawn with Malgun Gothic, so run it on Windows: node scripts/make-og.mjs */
import sharp from 'sharp';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, '..', '배포', 'site', 'icons', 'og-image.png');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4F3FF"/><stop offset="1" stop-color="#DCDBFF"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <g transform="translate(90,80) scale(1.6)">
    <circle cx="32" cy="32" r="24" fill="none" stroke="#3F39FC" stroke-width="6" stroke-linecap="round" stroke-dasharray="113 38" transform="rotate(135 32 32)"/>
    <circle cx="32" cy="32" r="7" fill="#3F39FC"/><circle cx="51" cy="13" r="5" fill="#5AB8FF"/>
  </g>
  <text x="210" y="150" font-family="Malgun Gothic" font-weight="700" font-size="44" fill="#14123A">ROR Labs</text>
  <text x="90" y="330" font-family="Malgun Gothic" font-weight="700" font-size="76" fill="#14123A">흩어져 있던 내 위험,</text>
  <text x="90" y="430" font-family="Malgun Gothic" font-weight="700" font-size="76" fill="#3F39FC">1년에 얼마인지 봅니다.</text>
  <text x="90" y="540" font-family="Malgun Gothic" font-size="34" fill="#4A4A66">건강 · 돈 · 운전 · 집 · 마음  |  계산은 내 기기 안에서  |  rorlabs.ai</text>
</svg>`;
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log('wrote', out);
