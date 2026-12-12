/**
 * Etkinlik JSON şeması v0.
 * Öğretmenin kod yazmadan etkinlik tanımlayabilmesi için tek kaynak. Aynı tanım ileride
 * 2D, 3D ve VR oluşturucularında kullanılacak (bkz. docs/PLAN.md §14).
 */

export const RENKLER = ['kirmizi', 'mavi', 'sari', 'yesil', 'mor', 'turuncu'] as const;
export const NESNE_TURLERI = ['elma', 'muz', 'top', 'kalem', 'kup', 'ucgen', 'kare', 'daire'] as const;
export const KAP_TURLERI = ['sepet', 'kutu'] as const;
export const SABLONLAR = ['bul', 'tasi', 'siniflandir', 'goster'] as const;

export type Renk = (typeof RENKLER)[number];
export type NesneTuru = (typeof NESNE_TURLERI)[number];
export type KapTuru = (typeof KAP_TURLERI)[number];
export type Sablon = (typeof SABLONLAR)[number];

/** Masa üzerindeki konum: [x, z]. Masa x ∈ [-3.6, 3.6], z ∈ [-2.1, 2.1]. */
export type Konum = [number, number];

export interface Nesne {
  id: string;
  tur: NesneTuru;
  renk: Renk;
  konum: Konum;
}

export interface Kap {
  id: string;
  tur: KapTuru;
  renk?: Renk;
  konum: Konum;
}

/** Bir nesnenin hedefe uyup uymadığını belirleyen kural. Verilen her alan eşleşmelidir. */
export interface Kural {
  tur?: NesneTuru;
  renk?: Renk;
}

export interface Hedef {
  /** Belirli bir nesne (ör. "top-1"). */
  nesne?: string;
  /** Ya da bir kurala uyan bütün nesneler (ör. bütün kırmızılar). */
  kural?: Kural;
  /** Taşı / sınıflandır şablonlarında nesnenin bırakılacağı kap. */
  kap?: string;
  /** Göster şablonu: çocuğun kameraya göstereceği gerçek nesne (Türkçe ad) ve isteğe bağlı renk. */
  goster?: { nesne: string; renk?: Renk };
}

export interface Etkinlik {
  surum: 0;
  id: string;
  baslik: string;
  /** Menüde gösterilen büyük simge (emoji). */
  simge: string;
  sablon: Sablon;
  /** Çocuğa okunan yönerge. */
  yonerge: string;
  nesneler: Nesne[];
  kaplar: Kap[];
  hedef: Hedef;
  geri_bildirim: {
    dogru: string;
    yanlis: string;
    /** Sınıflandırmada her doğru nesneden sonra söylenen kısa övgü. */
    ara_dogru?: string;
  };
  zorluk: {
    /** Hedefe yakın bırakılan nesne kendiliğinden yerine otursun mu? */
    miknatis: boolean;
    /** Bu kadar saniye etkileşim olmazsa yönerge tekrarlanır ve hedef vurgulanır. */
    ipucu_sn: number;
  };
}

export const RENK_ADI: Record<Renk, string> = {
  kirmizi: 'kırmızı', mavi: 'mavi', sari: 'sarı', yesil: 'yeşil', mor: 'mor', turuncu: 'turuncu',
};

export const TUR_ADI: Record<NesneTuru, string> = {
  elma: 'elma', muz: 'muz', top: 'top', kalem: 'kalem', kup: 'küp', ucgen: 'üçgen', kare: 'kare', daire: 'daire',
};

export const RENK_KODU: Record<Renk, string> = {
  kirmizi: '#e0413a', mavi: '#2f7de1', sari: '#f5c518', yesil: '#45b34a', mor: '#8e4ec6', turuncu: '#f2862e',
};

export function nesneAdi(n: Pick<Nesne, 'tur' | 'renk'>): string {
  return `${RENK_ADI[n.renk]} ${TUR_ADI[n.tur]}`;
}

export function kuralaUyar(n: Nesne, k: Kural): boolean {
  return (k.tur === undefined || n.tur === k.tur) && (k.renk === undefined || n.renk === k.renk);
}

/** Bir nesnenin bu etkinliğin hedefi olup olmadığı. */
export function hedefNesneMi(e: Etkinlik, n: Nesne): boolean {
  if (e.hedef.nesne !== undefined) return n.id === e.hedef.nesne;
  if (e.hedef.kural !== undefined) return kuralaUyar(n, e.hedef.kural);
  return false;
}

// ---------------------------------------------------------------------------
// Çalışma zamanı doğrulaması: öğretmen panelinden gelecek JSON'a güvenmeden önce kontrol.

export class EtkinlikHatasi extends Error {}

function hata(id: string, mesaj: string): never {
  throw new EtkinlikHatasi(`Etkinlik "${id}": ${mesaj}`);
}

function konumMu(x: unknown): x is Konum {
  return Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'number' && Number.isFinite(v));
}

export function etkinlikDogrula(veri: unknown): Etkinlik {
  if (typeof veri !== 'object' || veri === null) throw new EtkinlikHatasi('Etkinlik bir nesne olmalı');
  const e = veri as Etkinlik;
  const id = typeof e.id === 'string' ? e.id : '?';
  if (e.surum !== 0) hata(id, 'desteklenmeyen sürüm');
  if (!e.id || !e.baslik || !e.yonerge) hata(id, 'id, baslik ve yonerge zorunlu');
  if (!SABLONLAR.includes(e.sablon)) hata(id, `bilinmeyen şablon "${e.sablon}"`);
  if (!Array.isArray(e.nesneler) || !Array.isArray(e.kaplar)) hata(id, 'nesneler ve kaplar dizi olmalı');
  if (e.sablon === 'goster') {
    const g = e.hedef?.goster;
    if (!g || typeof g.nesne !== 'string' || !g.nesne.trim()) hata(id, 'göster şablonunda hedef.goster.nesne zorunlu');
    if (g.renk !== undefined && !RENKLER.includes(g.renk)) hata(id, `bilinmeyen renk "${g.renk}"`);
    if (!e.geri_bildirim?.dogru || !e.geri_bildirim?.yanlis) hata(id, 'geri_bildirim.dogru ve .yanlis zorunlu');
    if (!(e.zorluk?.ipucu_sn > 0)) hata(id, 'zorluk.ipucu_sn zorunlu');
    return e;
  }
  if (e.nesneler.length === 0) hata(id, 'en az bir nesne gerekli');

  const idler = new Set<string>();
  for (const n of e.nesneler) {
    if (idler.has(n.id)) hata(id, `tekrar eden id "${n.id}"`);
    idler.add(n.id);
    if (!NESNE_TURLERI.includes(n.tur)) hata(id, `bilinmeyen nesne türü "${n.tur}"`);
    if (!RENKLER.includes(n.renk)) hata(id, `bilinmeyen renk "${n.renk}"`);
    if (!konumMu(n.konum)) hata(id, `"${n.id}" için geçersiz konum`);
  }
  for (const k of e.kaplar) {
    if (idler.has(k.id)) hata(id, `tekrar eden id "${k.id}"`);
    idler.add(k.id);
    if (!KAP_TURLERI.includes(k.tur)) hata(id, `bilinmeyen kap türü "${k.tur}"`);
    if (k.renk !== undefined && !RENKLER.includes(k.renk)) hata(id, `bilinmeyen renk "${k.renk}"`);
    if (!konumMu(k.konum)) hata(id, `"${k.id}" için geçersiz konum`);
  }

  const h = e.hedef ?? {};
  if ((h.nesne === undefined) === (h.kural === undefined)) hata(id, 'hedefte "nesne" ya da "kural"dan tam olarak biri olmalı');
  if (h.nesne !== undefined && !e.nesneler.some((n) => n.id === h.nesne)) hata(id, `hedef nesne "${h.nesne}" yok`);
  if (e.sablon !== 'bul') {
    if (h.kap === undefined || !e.kaplar.some((k) => k.id === h.kap)) hata(id, 'taşıma şablonlarında geçerli bir hedef kap gerekli');
  }
  if (!e.nesneler.some((n) => hedefNesneMi(e, n))) hata(id, 'hedefe uyan hiçbir nesne yok');
  if (!e.geri_bildirim?.dogru || !e.geri_bildirim?.yanlis) hata(id, 'geri_bildirim.dogru ve .yanlis zorunlu');
  if (typeof e.zorluk?.miknatis !== 'boolean' || !(e.zorluk?.ipucu_sn > 0)) hata(id, 'zorluk.miknatis ve zorluk.ipucu_sn zorunlu');
  return e;
}
