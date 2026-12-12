/**
 * Etkinlik JSON şeması v0.
 * Öğretmenin kod yazmadan etkinlik tanımlayabilmesi için tek kaynak. Aynı tanım ileride
 * 2D, 3D ve VR oluşturucularında kullanılacak (bkz. docs/PLAN.md §14).
 */

export const RENKLER = ['kirmizi', 'mavi', 'sari', 'yesil', 'mor', 'turuncu'] as const;
export const NESNE_TURLERI = ['elma', 'muz', 'top', 'kalem', 'kup', 'ucgen', 'kare', 'daire'] as const;
export const KAP_TURLERI = ['sepet', 'kutu', 'raf', 'delik', 'taban', 'eslesme'] as const;
export const SABLONLAR = ['bul', 'tasi', 'siniflandir', 'goster', 'delik', 'ust_uste', 'eslestir'] as const;
/** Delikli şekil kutusundaki delik biçimleri (düz levha nesneler). */
export const DELIK_SEKILLERI = ['ucgen', 'kare', 'daire'] as const;
/** Yalnız kendi şablonunda kullanılan kaplar. */
const OZEL_KAPLAR: Partial<Record<Sablon, KapTuru>> = { delik: 'delik', ust_uste: 'taban', eslestir: 'eslesme' };

export type Renk = (typeof RENKLER)[number];
export type NesneTuru = (typeof NESNE_TURLERI)[number];
export type KapTuru = (typeof KAP_TURLERI)[number];
export type Sablon = (typeof SABLONLAR)[number];
export type DelikSekli = (typeof DELIK_SEKILLERI)[number];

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
  /**
   * sepet, kutu, raf: taşı/sınıflandır · delik: delikli şekil kutusunun bir deliği · taban: üst üste koyma yeri ·
   * eslesme: arkasında örnek nesne duran tabak (eşleştir).
   */
  tur: KapTuru;
  renk?: Renk;
  konum: Konum;
  /** Yalnız delik için: deliğin biçimi; yalnız aynı biçimdeki nesne geçer. */
  sekil?: DelikSekli;
  /** Yalnız eslesme için: tabağın arkasında duran örnek; yalnız aynı tür ve renkteki nesne bu tabağa konur. */
  ornek?: { tur: NesneTuru; renk: Renk };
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

/** Etkinlik renk ayırt etmeyi gerektiriyor mu? (renk kuralı, yönergede renk adı ya da aynı türün farklı renkleri) */
export function renkOnemli(e: Etkinlik): boolean {
  if (e.hedef.kural?.renk || e.hedef.goster?.renk) return true;
  const metin = `${e.yonerge} ${e.baslik}`.toLocaleLowerCase('tr');
  if (Object.values(RENK_ADI).some((r) => metin.includes(r))) return true;
  const renkler = new Map<string, Set<string>>();
  for (const n of e.nesneler) renkler.set(n.tur, (renkler.get(n.tur) ?? new Set()).add(n.renk));
  return [...renkler.values()].some((s) => s.size > 1);
}

export function kuralaUyar(n: Nesne, k: Kural): boolean {
  return (k.tur === undefined || n.tur === k.tur) && (k.renk === undefined || n.renk === k.renk);
}

/** Nesne bu kaba konabilir mi (doğru yer mi)? */
export function kabaUygun(e: Etkinlik, n: Nesne, k: Kap): boolean {
  if (k.tur === 'delik') return e.sablon === 'delik' && k.sekil === n.tur;
  if (k.tur === 'eslesme') return e.sablon === 'eslestir' && k.ornek?.tur === n.tur && k.ornek.renk === n.renk;
  return e.hedef.kap === k.id && hedefNesneMi(e, n);
}

/** Bir nesnenin bu etkinliğin hedefi olup olmadığı. */
export function hedefNesneMi(e: Etkinlik, n: Nesne): boolean {
  // Delikten geçir: biçimine uyan bir delik olan her nesne hedeftir.
  if (e.sablon === 'delik') return e.kaplar.some((k) => k.tur === 'delik' && k.sekil === n.tur);
  // Eşleştir: aynısının tabağı olan her nesne hedeftir.
  if (e.sablon === 'eslestir') return e.kaplar.some((k) => kabaUygun(e, n, k));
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
    if ((k.tur === 'delik') !== (k.sekil !== undefined)) hata(id, `"${k.id}": sekil yalnız delikte ve delikte zorunlu`);
    if (k.sekil !== undefined && !DELIK_SEKILLERI.includes(k.sekil)) hata(id, `bilinmeyen delik biçimi "${k.sekil}"`);
    if ((k.tur === 'eslesme') !== (k.ornek !== undefined)) hata(id, `"${k.id}": ornek yalnız eşleşme tabağında ve orada zorunlu`);
    if (k.ornek !== undefined && (!NESNE_TURLERI.includes(k.ornek.tur) || !RENKLER.includes(k.ornek.renk))) hata(id, `"${k.id}": geçersiz örnek`);
    const ozel = Object.entries(OZEL_KAPLAR).find(([, kt]) => kt === k.tur)?.[0];
    if (ozel && ozel !== e.sablon) hata(id, `"${k.tur}" kabı yalnız "${ozel}" şablonunda kullanılır`);
  }
  if (e.sablon === 'eslestir') {
    if (!e.kaplar.length) hata(id, 'eşleştir şablonunda en az bir tabak gerekli');
    for (const n of e.nesneler) if (!hedefNesneMi(e, n)) hata(id, `"${n.id}" için aynısının tabağı yok`);
    if (e.hedef && (e.hedef.nesne !== undefined || e.hedef.kural !== undefined || e.hedef.kap !== undefined)) hata(id, 'eşleştir şablonunda hedef boş olmalı');
    if (!e.geri_bildirim?.dogru || !e.geri_bildirim?.yanlis) hata(id, 'geri_bildirim.dogru ve .yanlis zorunlu');
    if (typeof e.zorluk?.miknatis !== 'boolean' || !(e.zorluk?.ipucu_sn > 0)) hata(id, 'zorluk.miknatis ve zorluk.ipucu_sn zorunlu');
    return e;
  }
  if (e.sablon === 'delik') {
    if (!e.kaplar.length) hata(id, 'delikten geçir şablonunda en az bir delik gerekli');
    for (const n of e.nesneler) if (!hedefNesneMi(e, n)) hata(id, `"${n.id}" için uygun delik yok`);
    if (e.hedef && (e.hedef.nesne !== undefined || e.hedef.kural !== undefined || e.hedef.kap !== undefined)) hata(id, 'delikten geçir şablonunda hedef boş olmalı');
    if (!e.geri_bildirim?.dogru || !e.geri_bildirim?.yanlis) hata(id, 'geri_bildirim.dogru ve .yanlis zorunlu');
    if (typeof e.zorluk?.miknatis !== 'boolean' || !(e.zorluk?.ipucu_sn > 0)) hata(id, 'zorluk.miknatis ve zorluk.ipucu_sn zorunlu');
    return e;
  }

  const h = e.hedef ?? {};
  if ((h.nesne === undefined) === (h.kural === undefined)) hata(id, 'hedefte "nesne" ya da "kural"dan tam olarak biri olmalı');
  if (h.nesne !== undefined && !e.nesneler.some((n) => n.id === h.nesne)) hata(id, `hedef nesne "${h.nesne}" yok`);
  if (e.sablon !== 'bul') {
    if (h.kap === undefined || !e.kaplar.some((k) => k.id === h.kap)) hata(id, 'taşıma şablonlarında geçerli bir hedef kap gerekli');
  }
  if (!e.nesneler.some((n) => hedefNesneMi(e, n))) hata(id, 'hedefe uyan hiçbir nesne yok');
  if (e.sablon === 'ust_uste') {
    if (e.kaplar.find((k) => k.id === h.kap)?.tur !== 'taban') hata(id, 'üst üste koy şablonunda hedef kap bir taban olmalı');
    if (e.nesneler.some((n) => hedefNesneMi(e, n) && n.tur !== 'kup')) hata(id, 'üst üste yalnız küpler konabilir');
  }
  if (!e.geri_bildirim?.dogru || !e.geri_bildirim?.yanlis) hata(id, 'geri_bildirim.dogru ve .yanlis zorunlu');
  if (typeof e.zorluk?.miknatis !== 'boolean' || !(e.zorluk?.ipucu_sn > 0)) hata(id, 'zorluk.miknatis ve zorluk.ipucu_sn zorunlu');
  return e;
}
