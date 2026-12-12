#!/usr/bin/env node
/**
 * VR arayüzü (uikit) için Türkçe harfli MSDF yazı tipi üretir. Bir kez çalıştırılır, çıktı depoya girer.
 * uikit'in hazır yazı tiplerinde ğ, ş, ı, İ, ç yok; bu yüzden Roboto 2.138 (Apache-2.0) TTF'inden üretiyoruz.
 *
 *   node scripts/yazitipi-uret.mjs <Roboto-Medium.ttf> <Roboto-Bold.ttf>
 *
 * Çıktı: public/yazitipi/roboto-tr-<agirlik>.json (doku PNG olarak içine gömülü). Üretici: @zappar/msdf-generator
 * (MIT) içindeki msdfgen WASM çekirdeği; tarayıcı işçisi (comlink) kısmı atlanır.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const kok = join(dirname(fileURLToPath(import.meta.url)), '..');
const [orta, kalin] = process.argv.slice(2);
if (!orta || !kalin) {
  console.error('Kullanım: node scripts/yazitipi-uret.mjs <Roboto-Medium.ttf> <Roboto-Bold.ttf>');
  process.exit(1);
}

// Türkçe arayüzde gereken harfler: ASCII + Türkçe + sık noktalama.
const KARAKTERLER =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  'çÇğĞıİöÖşŞüÜâÂîÎûÛ' +
  '…‘’“”–—•·°₺€«»';

// İşçi dosyasından üretici sınıfını al (comlink'e bağlı satırlar çıkarılır).
const uretKlasoru = join(kok, 'node_modules/@zappar/msdf-generator');
let kaynak = readFileSync(join(uretKlasoru, 'dist/worker.js'), 'utf8');
kaynak = kaynak.replace(/^import \{ expose, transfer \} from "comlink";$/m, '').replace(/^expose\(.*\);$/m, '');
kaynak += '\nexport { MSDFGenerator, msdfgen_wasm_default };\n';
const gecici = join(tmpdir(), `aea-msdf-${process.pid}.mjs`);
writeFileSync(gecici, kaynak);
globalThis.ImageData = class {
  constructor(data, width, height) {
    Object.assign(this, { data, width, height });
  }
};
const { MSDFGenerator, msdfgen_wasm_default } = await import(pathToFileURL(gecici).href);
const modul = await msdfgen_wasm_default({ wasmBinary: readFileSync(join(uretKlasoru, 'dist/msdfgen_wasm.wasm')) });

/** En küçük PNG kodlayıcı (RGBA, 8 bit). */
function png(rgba, g, y) {
  const crcTablo = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTablo[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const parca = (tur, veri) => {
    const b = Buffer.alloc(12 + veri.length);
    b.writeUInt32BE(veri.length, 0);
    b.write(tur, 4, 'ascii');
    veri.copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, 8 + veri.length)), 8 + veri.length);
    return b;
  };
  const ham = Buffer.alloc((g * 4 + 1) * y);
  for (let s = 0; s < y; s++) Buffer.from(rgba.buffer, rgba.byteOffset + s * g * 4, g * 4).copy(ham, s * (g * 4 + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(g, 0);
  ihdr.writeUInt32BE(y, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    parca('IHDR', ihdr),
    parca('IDAT', deflateSync(ham, { level: 9 })),
    parca('IEND', Buffer.alloc(0)),
  ]);
}

const hedef = join(kok, 'public/yazitipi');
mkdirSync(hedef, { recursive: true });
for (const [agirlik, dosya] of [
  ['medium', orta],
  ['bold', kalin],
]) {
  const uretici = new MSDFGenerator(modul);
  await uretici.loadFont(new Uint8Array(readFileSync(dosya)));
  const atlas = uretici.generateAtlas({ charset: KARAKTERLER, fontSize: 48, textureSize: [512, 512], fieldRange: 4, padding: 4 });
  const json = uretici.exportJSON({ atlas, fontSize: 48 });
  const eksik = [...KARAKTERLER].filter((c) => !json.chars.some((k) => k.id === c.codePointAt(0)));
  if (eksik.length) throw new Error(`${agirlik}: atlasta eksik karakter: ${eksik.join('')}`);
  json.pages = [`data:image/png;base64,${png(atlas.texture.data, 512, 512).toString('base64')}`];
  const cikti = join(hedef, `roboto-tr-${agirlik}.json`);
  writeFileSync(cikti, JSON.stringify(json));
  console.log(`${cikti}: ${json.chars.length} karakter, ${(readFileSync(cikti).length / 1024).toFixed(0)} KB`);
  uretici.dispose?.();
}
