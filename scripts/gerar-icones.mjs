import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

mkdirSync('public', { recursive: true });

const SOURCE = 'public/logo.png';
const BG_CREAM = { r: 248, g: 242, b: 234, alpha: 1 }; // #F8F2EA
const BG_WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

async function makeIcon(output, size, contentRatio, background) {
  const inner = Math.round(size * contentRatio);
  const logoBuffer = await sharp(SOURCE)
    .resize(inner, inner, { fit: 'contain', background })
    .flatten({ background })
    .toBuffer();

  await sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: logoBuffer, gravity: 'center' }])
    .png()
    .toFile(output);
}

await makeIcon('public/favicon-32.png', 32, 0.9, BG_WHITE);
await makeIcon('public/apple-touch-icon.png', 180, 0.78, BG_CREAM);
await makeIcon('public/icon-192.png', 192, 0.78, BG_CREAM);
await makeIcon('public/icon-512.png', 512, 0.78, BG_CREAM);
// Maskable precisa de área de respiro extra para cortes redondos no Android
await makeIcon('public/icon-maskable-512.png', 512, 0.62, BG_CREAM);

console.log('Ícones gerados com sucesso em public/!');