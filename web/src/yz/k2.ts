/**
 * K2 – Az örnekle yeni nesne tanıma: DINOv2-small görüntü gömmesi + prototip (en yakın örnek) karşılaştırması.
 * Eğitim yok: öğretmenin fotoğraflarından gömme çıkarılır, saniyeler içinde tanıma başlar.
 * Fotoğrafın kendisi saklanmaz/gönderilmez; yalnız 768 sayılık gömme vektörü.
 */
import * as ort from 'onnxruntime-web/wasm';
import { yzAdresi } from './varlik';

export const K2_MODEL = 'dinov2-small-q8@8b1f705';
const BOY = 224;
const ORT = [0.485, 0.456, 0.406];
const SS = [0.229, 0.224, 0.225];

let oturum: Promise<ort.InferenceSession> | null = null;

export function k2Hazirla(): Promise<ort.InferenceSession> {
  oturum ??= (async () => {
    // Çok iş parçacığı yalnız cross-origin isolated sayfada mümkün; değilse tek iş parçacığı.
    ort.env.wasm.wasmPaths = yzAdresi('ort/');
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    return ort.InferenceSession.create(yzAdresi('dinov2_small_q8.onnx'), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  })();
  oturum.catch(() => (oturum = null));
  return oturum;
}

type Kaynak = HTMLCanvasElement | ImageBitmap | HTMLVideoElement | HTMLImageElement;
const boyut = (k: Kaynak) =>
  k instanceof HTMLVideoElement ? { g: k.videoWidth, h: k.videoHeight } : { g: k.width as number, h: k.height as number };

/** Kare bölge: verilmezse görüntünün ortasındaki kare (kısa kenarın %70'i) — ekrandaki çerçeveyle aynı. */
export function ortaKare(k: Kaynak, oran = 0.7) {
  const { g, h } = boyut(k);
  const s = Math.min(g, h) * oran;
  return { x: (g - s) / 2, y: (h - s) / 2, g: s, h: s };
}

const tuval = typeof document !== 'undefined' ? document.createElement('canvas') : null;

export async function gomme(k: Kaynak, bolge = ortaKare(k)): Promise<Float32Array> {
  const s = await k2Hazirla();
  const c = tuval!;
  c.width = BOY;
  c.height = BOY;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(k, bolge.x, bolge.y, bolge.g, bolge.h, 0, 0, BOY, BOY);
  const p = ctx.getImageData(0, 0, BOY, BOY).data;
  const x = new Float32Array(3 * BOY * BOY);
  for (let i = 0, n = BOY * BOY; i < n; i++) {
    x[i] = (p[i * 4] / 255 - ORT[0]) / SS[0];
    x[n + i] = (p[i * 4 + 1] / 255 - ORT[1]) / SS[1];
    x[2 * n + i] = (p[i * 4 + 2] / 255 - ORT[2]) / SS[2];
  }
  const o = await s.run({ pixel_values: new ort.Tensor('float32', x, [1, 3, BOY, BOY]) });
  const h = o.last_hidden_state.data as Float32Array; // [1, 257, 384]
  const D = 384, T = 257;
  // CLS + yamaların ortalaması → 768 boyut, birim uzunluk.
  const v = new Float32Array(2 * D);
  for (let d = 0; d < D; d++) v[d] = h[d];
  for (let t = 1; t < T; t++) for (let d = 0; d < D; d++) v[D + d] += h[t * D + d] / (T - 1);
  let nrm = 0;
  for (const a of v) nrm += a * a;
  nrm = Math.sqrt(nrm) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= nrm;
  return v;
}

export interface Prototip {
  ad: string;
  gommeler: Float32Array[];
}

export const benzerlik = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export interface K2Sonuc {
  ad: string | null;
  benzerlik: number;
  /** En iyi iki sınıf arasındaki fark (küçükse kararsız). */
  fark: number;
  siralama: { ad: string; benzerlik: number }[];
}

/** Açık küme sınıflandırma: eşik altında ya da iki sınıf çok yakınsa "bilinmiyor" (ad: null). */
export function siniflandir(g: Float32Array, prototipler: Prototip[], esik = 0.5, enAzFark = 0.02): K2Sonuc {
  const siralama = prototipler
    .map((p) => ({ ad: p.ad, benzerlik: Math.max(-1, ...p.gommeler.map((x) => benzerlik(g, x))) }))
    .sort((a, b) => b.benzerlik - a.benzerlik);
  const [bir, iki] = siralama;
  const fark = bir ? bir.benzerlik - (iki?.benzerlik ?? 0) : 0;
  const ad = bir && bir.benzerlik >= esik && (!iki || fark >= enAzFark) ? bir.ad : null;
  return { ad, benzerlik: bir?.benzerlik ?? 0, fark, siralama };
}
