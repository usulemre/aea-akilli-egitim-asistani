/** Yapay zekâ dosyalarının adresi (site köküne göre; yayında kendi CDN'imiz). */
export const yzAdresi = (yol: string) => new URL(`modeller/${yol}`, document.baseURI).href;

export const MODEL_BOYUTLARI = {
  k0: 4_602_795 + 4_200_000, // EfficientDet-Lite0 + MediaPipe WASM (gzip)
  k2: 24_446_700 + 3_800_000, // DINOv2-small q8 + ONNX Runtime WASM (gzip)
};
