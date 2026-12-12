// Kullanım: node dogrula.mjs <dosya.gltf|glb>  → JSON rapor (stdout). Harici URI'ler okunmaz.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';

const dosya = process.argv[2];
const kok = path.dirname(path.resolve(dosya));
const veri = new Uint8Array(await readFile(dosya));
const rapor = await validator.validateBytes(veri, {
  uri: path.basename(dosya),
  maxIssues: 50,
  externalResourceFunction: async (uri) => {
    const hedef = path.resolve(kok, decodeURIComponent(uri));
    if (!hedef.startsWith(kok + path.sep) || /^[a-z]+:/i.test(uri)) throw new Error('Harici URI reddedildi: ' + uri);
    return new Uint8Array(await readFile(hedef));
  },
});
const { numErrors, numWarnings, messages } = rapor.issues;
process.stdout.write(JSON.stringify({
  hata: numErrors,
  uyari: numWarnings,
  mesajlar: messages.filter((m) => m.severity === 0).slice(0, 10).map((m) => `${m.code}: ${m.message}`),
  uzantilar: rapor.info?.extensionsUsed ?? [],
  ucgen: rapor.info?.totalTriangleCount ?? null,
}));
