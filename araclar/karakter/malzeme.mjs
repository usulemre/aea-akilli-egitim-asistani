// Kullanım (araclar klasöründen): node malzeme.mjs <girdi.glb> <cikti.glb>
// MakeHuman çıktısında her malzeme BLEND gelir; derinlik sıralaması bozulur.
// Gövde/kıyafet/göz/diş opak; saç, kaş, kirpik kesik saydam (MASK) yapılır.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [girdi, cikti] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const belge = await io.read(girdi);
const kesik = /(hair|bob|ponytail|braid|short|long|afro|eyebrow|eyelash)/i;
for (const m of belge.getRoot().listMaterials()) {
  if (kesik.test(m.getName())) {
    m.setAlphaMode('MASK').setAlphaCutoff(0.5);
  } else {
    m.setAlphaMode('OPAQUE');
    m.setDoubleSided(false);
  }
  console.log(m.getName(), m.getAlphaMode());
}
await io.write(cikti, belge);
