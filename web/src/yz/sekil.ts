/**
 * K1 – Şekil analizi (saf JS, model ve bağımlılık yok): kameraya gösterilen renkli üçgen / kare / daire.
 *
 * 1. Maske: baskın renkteki doygun pikseller (şekil parçaları renkli; renk analizi renk.ts ile aynı).
 * 2. Temizlik: 3×3 kapama, en büyük bağlı bölge.
 * 3. Dışbükey gövde: parçayı tutan parmak ya da küçük çentik sonucu bozmasın.
 * 4. Karar iki ölçüyle: yuvarlaklık (4πA/P²) ve en küçük çevreleyen dikdörtgeni doldurma oranı
 *    (kare ≈ 1, daire ≈ 0,79, üçgen ≈ 0,5). Ölçüler kararsız bölgedeyse sonuç null: uydurmaz.
 * Görüntünün kenarına değen bölge kesik olabilir → null ("biraz uzaklaştır").
 */
import type { DelikSekli, Renk } from '../etkinlik/sema';
import { hsv, tonRengi } from './renk';

export interface Goruntu {
  width: number;
  height: number;
  data: Uint8ClampedArray | number[];
}

export interface SekilSonucu {
  sekil: DelikSekli | null;
  /** Neden karar verilmedi (ölçüm sayfası ve ipucu için). */
  neden?: 'renk_yok' | 'kucuk' | 'kenarda' | 'daginik' | 'kararsiz' | 'dikdortgen';
  renk: Renk | null;
  yuvarlaklik: number;
  doluluk: number;
  enBoy: number;
  alanOrani: number;
}

type Nokta = [number, number];

/** Renk maskesi: hedef renk verilmezse doygun piksellerin baskın rengi. */
function maske(g: Goruntu, renk?: Renk): { m: Uint8Array; renk: Renk | null } {
  const n = g.width * g.height;
  const ton = new Array<Renk | null>(n);
  const say: Partial<Record<Renk, number>> = {};
  for (let i = 0; i < n; i++) {
    const [h, s, v] = hsv(g.data[i * 4], g.data[i * 4 + 1], g.data[i * 4 + 2]);
    if (s < 0.35 || v < 0.22) {
      ton[i] = null;
      continue;
    }
    const r = tonRengi(h);
    ton[i] = r;
    say[r] = (say[r] ?? 0) + 1;
  }
  let secilen: Renk | null = renk ?? null;
  if (!secilen) {
    let en = 0;
    for (const [r, k] of Object.entries(say) as [Renk, number][]) if (k > en) [secilen, en] = [r, k];
  }
  const m = new Uint8Array(n);
  if (secilen) for (let i = 0; i < n; i++) m[i] = ton[i] === secilen ? 1 : 0;
  return { m, renk: secilen };
}

/** 3×3 aşındırma (asindir=true) ya da genişletme. */
function morfoloji(m: Uint8Array, w: number, h: number, asindir: boolean): Uint8Array {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let hepsi = true, biri = false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          // Görüntü dışı en yakın kenar pikseli sayılır: kenara değen parça kenarda kalır (kesik olduğu anlaşılsın).
          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
          const v = m[yy * w + xx];
          if (v) biri = true;
          else hepsi = false;
        }
      o[y * w + x] = (asindir ? hepsi : biri) ? 1 : 0;
    }
  return o;
}

/**
 * 4-komşulu bölgelerden en büyüğü; ortaya yakın olan öne çıkar (çocuk parçayı kameranın ortasına tutar,
 * arka plandaki renkli eşya seçilmesin). Pikselleri ve görüntü kenarına değip değmediği.
 */
function enBuyukBolge(m: Uint8Array, w: number, h: number): { pikseller: number[]; kenarda: boolean } {
  const etiket = new Int32Array(m.length);
  let en: number[] = [], enKenar = false, enPuan = 0, no = 0;
  const yigin: number[] = [];
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || etiket[i]) continue;
    no++;
    const bolge: number[] = [];
    let kenar = false;
    etiket[i] = no;
    yigin.push(i);
    while (yigin.length) {
      const p = yigin.pop()!;
      bolge.push(p);
      const x = p % w, y = (p - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) kenar = true;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && m[q] && !etiket[q]) {
          etiket[q] = no;
          yigin.push(q);
        }
      }
    }
    let sx = 0, sy = 0;
    for (const p of bolge) {
      sx += p % w;
      sy += Math.floor(p / w);
    }
    const uzaklik = Math.hypot(sx / bolge.length / w - 0.5, sy / bolge.length / h - 0.5) / Math.SQRT1_2; // 0 orta, 1 köşe
    const puan = bolge.length * (1 - 0.8 * uzaklik);
    if (puan > enPuan) [en, enKenar, enPuan] = [bolge, kenar, puan];
  }
  return { pikseller: en, kenarda: enKenar };
}

const capraz = (o: Nokta, a: Nokta, b: Nokta) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Dışbükey gövde (Andrew). Piksel köşeleri kullanılır: tek piksellik şekil de alan taşır. */
export function govde(noktalar: Nokta[]): Nokta[] {
  const p = [...noktalar].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const alt: Nokta[] = [], ust: Nokta[] = [];
  for (const q of p) {
    while (alt.length >= 2 && capraz(alt[alt.length - 2], alt[alt.length - 1], q) <= 0) alt.pop();
    alt.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (ust.length >= 2 && capraz(ust[ust.length - 2], ust[ust.length - 1], q) <= 0) ust.pop();
    ust.push(q);
  }
  return [...alt.slice(0, -1), ...ust.slice(0, -1)];
}

function alanCevre(g: Nokta[]): [number, number] {
  let a = 0, c = 0;
  for (let i = 0; i < g.length; i++) {
    const [x1, y1] = g[i], [x2, y2] = g[(i + 1) % g.length];
    a += x1 * y2 - x2 * y1;
    c += Math.hypot(x2 - x1, y2 - y1);
  }
  return [Math.abs(a) / 2, c];
}

/** En küçük alanlı çevreleyen dikdörtgen (gövdenin her kenarı yönünde dener): [alan, kısa/uzun kenar oranı]. */
function enKucukDikdortgen(g: Nokta[]): [number, number] {
  let enAlan = Infinity, oran = 1;
  for (let i = 0; i < g.length; i++) {
    const [x1, y1] = g[i], [x2, y2] = g[(i + 1) % g.length];
    const u = Math.hypot(x2 - x1, y2 - y1);
    if (!u) continue;
    const ux = (x2 - x1) / u, uy = (y2 - y1) / u;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of g) {
      const a = x * ux + y * uy, b = -x * uy + y * ux;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a);
      b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const alan = (a1 - a0) * (b1 - b0);
    if (alan < enAlan) [enAlan, oran] = [alan, Math.min(a1 - a0, b1 - b0) / Math.max(a1 - a0, b1 - b0, 1e-9)];
  }
  return [enAlan, oran];
}

/** Görüntüdeki (ya da verilen renkteki) en büyük renkli parçanın şekli. Görüntü ~160 px'e küçültülmüş olmalı. */
export function sekilBul(g: Goruntu, renk?: Renk): SekilSonucu {
  const { width: w, height: h } = g;
  const bos = { yuvarlaklik: 0, doluluk: 0, enBoy: 0, alanOrani: 0 };
  const { m: ham, renk: bulunan } = maske(g, renk);
  if (!bulunan) return { sekil: null, neden: 'renk_yok', renk: null, ...bos };
  // Yalnız kapama (küçük delik ve çatlakları doldurur). Açma köşeleri yontup kareyi yuvarlak gösterdiği için
  // yapılmaz; tek tük gürültü pikselleri zaten en büyük bölgeye girmez.
  const m = morfoloji(morfoloji(ham, w, h, false), w, h, true);
  const { pikseller, kenarda } = enBuyukBolge(m, w, h);
  const alanOrani = pikseller.length / (w * h);
  if (alanOrani < 0.02) return { sekil: null, neden: 'kucuk', renk: bulunan, ...bos, alanOrani };

  // Gövde için yalnız satır uçları yeter (iç pikseller gövdeyi değiştirmez).
  const uclar = new Map<number, [number, number]>();
  for (const p of pikseller) {
    const x = p % w, y = (p - x) / w;
    const u = uclar.get(y);
    if (!u) uclar.set(y, [x, x]);
    else [u[0], u[1]] = [Math.min(u[0], x), Math.max(u[1], x)];
  }
  const noktalar: Nokta[] = [];
  for (const [y, [x0, x1]] of uclar) noktalar.push([x0, y], [x1 + 1, y], [x0, y + 1], [x1 + 1, y + 1]);
  const gv = govde(noktalar);
  const [alan, cevre] = alanCevre(gv);
  const [dAlan, enBoy] = enKucukDikdortgen(gv);
  const yuvarlaklik = (4 * Math.PI * alan) / (cevre * cevre);
  const doluluk = alan / dAlan;
  const sonuc = { renk: bulunan, yuvarlaklik, doluluk, enBoy, alanOrani };
  if (kenarda) return { sekil: null, neden: 'kenarda', ...sonuc };
  // Parça gövdesini yeterince doldurmuyorsa (dağınık lekeler) karar verme.
  if (pikseller.length / alan < 0.7) return { sekil: null, neden: 'daginik', ...sonuc };

  if (yuvarlaklik >= 0.86 && doluluk >= 0.72 && doluluk <= 0.86 && enBoy >= 0.75) return { sekil: 'daire', ...sonuc };
  if (doluluk >= 0.87 && yuvarlaklik >= 0.68 && yuvarlaklik < 0.86) {
    // Uzun dikdörtgen kare sayılmaz (hafif eğik tutulan kare ~0,75'e iner).
    return enBoy >= 0.65 ? { sekil: 'kare', ...sonuc } : { sekil: null, neden: 'dikdortgen', ...sonuc };
  }
  if (doluluk <= 0.62 && yuvarlaklik < 0.76) return { sekil: 'ucgen', ...sonuc };
  return { sekil: null, neden: 'kararsiz', ...sonuc };
}
