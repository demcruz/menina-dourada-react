/**
 * Gera as fotos dos cards do Style Match a partir de imagens reais do catálogo.
 * Uso (rodar só quando trocar as fotos): node scripts/build-style-match-images.js
 * Saída: public/img/estilo/{id}.jpg e .webp, 480×600 (4:5).
 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const https = require('https');

const OUT = path.join(__dirname, '..', 'public', 'img', 'estilo');
const CDN = 'https://cdn.meninadourada.shop/produtos';

const IMAGES = {
  // Biquíni Vermelho Red Shell
  biquini: `${CDN}/1b0999a2-a259-42cd-bfe5-95f85993582d/variacoes/6607538c-8aae-40c0-8abf-54f5eb860efc/439b4ce5-ed3b-4419-891a-5e3b01530512.png`,
  // Maiô Aurora Um Ombro Só Preto
  maio: `${CDN}/124837d6-b227-4695-8bf8-737dfce07d44/variacoes/1388f787-8f93-4752-b99b-abddd56896f7/cdbfee67-a357-4c9a-968c-7b134d28bdc4.jpg`,
  // Conjunto Short Bolso
  fitness: `${CDN}/9499f82b-59d5-460b-9b1d-7282b0ba604b/variacoes/1ac129e0-1cc2-4ca5-9e5e-10a09653eccc/bb0f6ac7-2281-438a-bae3-ef18fec57623.png`,
  // Canga Saída de Praia Terracota
  canga: `${CDN}/32d2e87a-b11a-446d-b193-17bf9807542e/variacoes/9259df6b-4330-48b3-b45c-f15838a3004a/e8acee46-b6f2-4337-ad58-aa9bcc29a0b4.png`,
};

const download = (url) =>
  new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`${res.statusCode} ${url}`)); res.resume(); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });

async function run() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [id, url] of Object.entries(IMAGES)) {
    const input = await download(url);
    const base = sharp(input).resize(480, 600, { fit: 'cover', position: 'attention' }).flatten({ background: '#FDF7F0' });
    const [jpg, webp] = await Promise.all([
      base.clone().jpeg({ quality: 78, progressive: true, mozjpeg: true }).toFile(path.join(OUT, `${id}.jpg`)),
      base.clone().webp({ quality: 74 }).toFile(path.join(OUT, `${id}.webp`)),
    ]);
    console.log(`${id}: jpg ${jpg.size}b | webp ${webp.size}b`);
  }
}

run().catch((err) => { console.error(err); process.exit(1); });
