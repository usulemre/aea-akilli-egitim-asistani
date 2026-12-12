/**
 * K1 – Renk analizi (saf JS, model yok). Bölgedeki doygun piksellerin ton (hue) histogramından baskın renk.
 * Kötü ışıkta güvenilmez: düşük doygunluk/parlaklıkta "belirsiz" döner, tahmin uydurmaz.
 */
import type { Renk } from '../etkinlik/sema';


/** RGB (0–255) → HSV (h: 0–360, s/v: 0–1) */
export function hsv(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === R) h = ((G - B) / d) % 6;
    else if (mx === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}

/** Ton aralıkları (derece). Kırmızı 0'ın iki yanında. */
export function tonRengi(h: number): Renk {
  if (h < 14 || h >= 340) return 'kirmizi';
  if (h < 40) return 'turuncu';
  if (h < 70) return 'sari';
  if (h < 170) return 'yesil';
  if (h < 255) return 'mavi';
  return 'mor';
}

export interface RenkSonucu {
  renk: Renk | null;
  /** Kazanan rengin doygun pikseller içindeki payı (0–1). */
  pay: number;
  /** Doygun piksel oranı; düşükse görüntü renksiz/karanlık. */
  doygunOran: number;
  dagilim: Partial<Record<Renk, number>>;
}

/** Bölgenin ortadaki %60'ına bakar (kenardaki arka plan payını azaltmak için). */
export function baskinRenk(veri: ImageData, kutu?: { x: number; y: number; g: number; h: number }): RenkSonucu {
  const k = kutu ?? { x: 0, y: 0, g: veri.width, h: veri.height };
  const x0 = Math.max(0, Math.floor(k.x + k.g * 0.2)), x1 = Math.min(veri.width, Math.ceil(k.x + k.g * 0.8));
  const y0 = Math.max(0, Math.floor(k.y + k.h * 0.2)), y1 = Math.min(veri.height, Math.ceil(k.y + k.h * 0.8));
  const adim = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 6000)));
  const say: Partial<Record<Renk, number>> = {};
  let toplam = 0, doygun = 0;
  for (let y = y0; y < y1; y += adim) {
    for (let x = x0; x < x1; x += adim) {
      const i = (y * veri.width + x) * 4;
      const [h, s, v] = hsv(veri.data[i], veri.data[i + 1], veri.data[i + 2]);
      toplam++;
      if (s < 0.35 || v < 0.22) continue; // gri/beyaz/siyah ve gölge pikselleri sayılmaz
      doygun++;
      const r = tonRengi(h);
      say[r] = (say[r] ?? 0) + 1;
    }
  }
  let renk: Renk | null = null, en = 0;
  for (const [r, n] of Object.entries(say) as [Renk, number][]) if (n > en) [renk, en] = [r, n];
  const doygunOran = toplam ? doygun / toplam : 0;
  const pay = doygun ? en / doygun : 0;
  const dagilim: Partial<Record<Renk, number>> = {};
  for (const [r, n] of Object.entries(say) as [Renk, number][]) dagilim[r] = +(n / Math.max(1, doygun)).toFixed(2);
  // Yeterince renkli piksel yoksa ya da renkler çok karışıksa karar verme.
  if (doygunOran < 0.15 || pay < 0.45) renk = null;
  return { renk, pay, doygunOran, dagilim };
}
