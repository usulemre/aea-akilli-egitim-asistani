// Yapay zekâ dosyalarını public/modeller/ altına koyar: modeller resmî kaynaktan, sabit sürüm ve SHA-256 kontrolüyle;
// WASM çalışma zamanları node_modules'tan kopyalanır. Dosyalar git'e girmez; yayında kendi sunucumuzdan/CDN'den sunulur.
// Kullanım: npm run yz-hazirla   (dosya zaten doğruysa indirmez)
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');
const HEDEF = join(KOK, 'public', 'modeller');

export const MODELLER = [
  {
    ad: 'efficientdet_lite0.tflite',
    // MediaPipe Object Detector, COCO, int8. Lisans: Apache-2.0 (MediaPipe model kartı).
    url: 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite',
    sha256: '0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb',
  },
  {
    ad: 'dinov2_small_q8.onnx',
    // facebook/dinov2-small (Apache-2.0) → onnx-community ONNX dönüşümü, 8 bit; revizyon sabit.
    url: 'https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/onnx/model_quantized.onnx',
    sha256: 'c179f8f7f592449c4c1bca4cd124a7538021428c5ffb89afde9503935b197efb',
  },
  {
    ad: 'hand_landmarker.task',
    // MediaPipe Hand Landmarker (21 eklem), float16, sürüm 1. Lisans: Apache-2.0 (MediaPipe model kartı).
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  },
];

const WASM = [
  ['@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', 'mediapipe/vision_wasm_internal.js'],
  ['@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm', 'mediapipe/vision_wasm_internal.wasm'],
  // ONNX Runtime iş parçacıklarını bu .mjs dosyasından başlatır; Vite paketine karışırsa işçi uygulama kodunu yükleyip takılır.
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort/ort-wasm-simd-threaded.wasm'],
];

const ozet = (b) => createHash('sha256').update(b).digest('hex');

mkdirSync(join(HEDEF, 'mediapipe'), { recursive: true });
mkdirSync(join(HEDEF, 'ort'), { recursive: true });
rmSync(join(HEDEF, 'mediapipe', 'vision_wasm_module_internal.wasm'), { force: true });
rmSync(join(HEDEF, 'mediapipe', 'vision_wasm_module_internal.js'), { force: true });

for (const m of MODELLER) {
  const yol = join(HEDEF, m.ad);
  if (existsSync(yol) && ozet(readFileSync(yol)) === m.sha256) {
    console.log('hazır   ', m.ad);
    continue;
  }
  console.log('indir   ', m.ad);
  const y = await fetch(m.url, { headers: { 'User-Agent': 'AEA-EgitimAsistani/0.1' } });
  if (!y.ok) throw new Error(`${m.ad}: HTTP ${y.status}`);
  const b = Buffer.from(await y.arrayBuffer());
  if (ozet(b) !== m.sha256) throw new Error(`${m.ad}: SHA-256 uyuşmuyor, dosya reddedildi`);
  writeFileSync(yol, b);
}
for (const [kaynak, hedef] of WASM) {
  copyFileSync(join(KOK, 'node_modules', kaynak), join(HEDEF, hedef));
}
console.log('WASM dosyaları kopyalandı');
