/**
 * Sunucudan gelen içerik: manifest (yayındaki etkinlikler + onaylı 3D modeller).
 * Son manifest cihazda saklanır; çevrimdışı açılışta o kullanılır. GLB dosyaları Service Worker
 * tarafından önbelleğe alınır (dosya adı içerik özeti taşıdığı için sonsuza kadar geçerli).
 */
import { etkinlikDogrula, TUR_ADI, type Etkinlik, type Nesne } from '../etkinlik/sema';
import { api } from './istemci';
import { b64Coz, dogrula, f16Coz, guvenilenAnahtar, sha256 } from '../yz/imza';

export interface KatalogNesnesi {
  id: number;
  ad: string;
  kategori: string;
  ozellikler: { renk?: string } | null;
  url: string;
  sha256: string;
  boyut: number;
}

/** Yayındaki K2 sürümü: imzalı tanımlayıcı (kanonik JSON metni) + Ed25519 imzası. */
export interface TanimaKaydi {
  metin: string;
  imza: string;
  acik_anahtar: string;
}

interface Tanimlayici {
  tur: 'k2_prototip';
  surum: number;
  model: string;
  url: string;
  sha256: string;
  boyut: number;
  siniflar: string[];
}

interface Prototipler {
  ad: string;
  gommeler: Float32Array[];
}

export interface Manifest {
  surum: string;
  nesneler: KatalogNesnesi[];
  etkinlikler: unknown[];
  tanima?: TanimaKaydi | null;
  /** Öğrencinin öğretmeninin ses kayıtları: { cümle: { url, sha256 } }. */
  sesler?: Record<string, { url: string; sha256: string }>;
}

const ANAHTAR = 'aea.manifest';
let modeller: KatalogNesnesi[] = [];
let tanima: { model: string; surum: number; prototipler: Prototipler[] } | null = null;
let tanimaSozu: Promise<void> = Promise.resolve();

/**
 * Yayındaki K2 sürümünü yükler. Sıra: imza (güvenilen anahtarla) → tanımlayıcı → dosya SHA-256 ve boyut →
 * içerik. Herhangi biri tutmazsa K2 kapalı kalır (K0 + K1 çalışmaya devam eder); çocuğa yanlış "doğru" denmez.
 * Etkinlik ortasında model değişmez: Tanici, oluşturulduğu andaki prototipleri kullanır.
 */
export function tanimaAyarla(t: TanimaKaydi | null | undefined): Promise<void> {
  tanimaSozu = (async () => {
    if (!t) {
      tanima = null;
      return;
    }
    if (tanima && t.metin === tanimaMetni) return;
    try {
      const anahtar = guvenilenAnahtar(t.acik_anahtar);
      if (!anahtar || !(await dogrula(anahtar, t.metin, t.imza))) throw new Error('imza doğrulanamadı');
      const d = JSON.parse(t.metin) as Tanimlayici;
      if (d.tur !== 'k2_prototip') throw new Error('beklenmeyen tür');
      const b = await (await fetch(d.url)).arrayBuffer();
      if (b.byteLength !== d.boyut || (await sha256(b)) !== d.sha256) throw new Error('dosya özeti uyuşmuyor');
      const icerik = JSON.parse(new TextDecoder().decode(b)) as { model: string; siniflar: { ad: string; n: number; f16: string }[] };
      if (icerik.model !== d.model) throw new Error('model uyuşmuyor');
      tanima = {
        model: d.model,
        surum: d.surum,
        prototipler: icerik.siniflar.map((s) => {
          const v = f16Coz(b64Coz(s.f16));
          return { ad: s.ad, gommeler: Array.from({ length: s.n }, (_, i) => v.subarray(i * 768, (i + 1) * 768)) };
        }),
      };
      tanimaMetni = t.metin;
    } catch (e) {
      console.error('[AEA] Tanıma modeli reddedildi:', e);
      tanima = null;
    }
  })();
  return tanimaSozu;
}
let tanimaMetni = '';

/** Yayındaki K2 sürümünün numarası (yüklü değilse null). */
export const tanimaSurumu = () => tanima?.surum ?? null;

/** K2 prototipleri (yalnız verilen gömme modeliyle üretilmişse; model değişirse eski gömmeler kullanılmaz). */
export function tanimaPrototipleri(model: string): Prototipler[] {
  return tanima && tanima.model === model ? tanima.prototipler : [];
}

export const tanimaHazir = () => tanimaSozu;

/** Girişsiz cihaz: herkese açık onaylı modeller (çevrimdışıysa son indirilen liste). */
export async function varsayilanModeller(): Promise<KatalogNesnesi[]> {
  try {
    const m = await api<KatalogNesnesi[]>('/api/katalog/onayli');
    localStorage.setItem('aea.varsayilanModeller', JSON.stringify(m));
    return m;
  } catch {
    try {
      return JSON.parse(localStorage.getItem('aea.varsayilanModeller') ?? '[]') as KatalogNesnesi[];
    } catch {
      return [];
    }
  }
}

export function modelleriAyarla(m: KatalogNesnesi[]) {
  modeller = m;
}

/** Etkinlikteki nesne için onaylı bir katalog modeli varsa onun adresi (ad ve renk uyumlu olmalı). */
/**
 * Nesnenin onaylı gerçekçi modeli. Renk öğretilen etkinlikte yalnız rengi eşleşen model kullanılır
 * (renksiz model, ör. beyaz beyzbol topu, "kırmızı top"un yerine geçip rengi gizlemesin).
 */
export function katalogModeli(n: Nesne, renkOnemli = true): KatalogNesnesi | undefined {
  const ad = TUR_ADI[n.tur];
  const uygun = (m: KatalogNesnesi) => (m.ozellikler?.renk ? m.ozellikler.renk === n.renk : !renkOnemli);
  // Önce rengi eşleşen, yoksa (renk önemsizse) renksiz model.
  const adaylar = modeller.filter((m) => m.ad.toLocaleLowerCase('tr') === ad && uygun(m));
  return adaylar.find((m) => m.ozellikler?.renk) ?? adaylar[0];
}

/** Kap görünüşü için onaylı model (ör. "sepet", "kutu"); renk özelliği olmayanlar. */
export function katalogKabi(ad: string): KatalogNesnesi | undefined {
  return modeller.find((m) => m.ad.toLocaleLowerCase('tr') === ad && !m.ozellikler?.renk);
}

export async function manifestAl(): Promise<{ manifest: Manifest; cevrimdisi: boolean } | null> {
  try {
    const m = await api<Manifest>('/api/manifest');
    localStorage.setItem(ANAHTAR, JSON.stringify(m));
    return { manifest: m, cevrimdisi: false };
  } catch {
    const s = localStorage.getItem(ANAHTAR);
    return s ? { manifest: JSON.parse(s) as Manifest, cevrimdisi: true } : null;
  }
}

export function manifestEtkinlikleri(m: Manifest): Etkinlik[] {
  const sonuc: Etkinlik[] = [];
  for (const e of m.etkinlikler) {
    try {
      sonuc.push(etkinlikDogrula(e));
    } catch (h) {
      console.warn('Geçersiz etkinlik atlandı', h);
    }
  }
  return sonuc;
}

/** Gerekli modelleri önceden indirir (Service Worker önbelleğe alır); ilerleme 0–1. */
export async function modelleriHazirla(m: KatalogNesnesi[], ilerleme: (oran: number) => void): Promise<void> {
  const toplam = m.reduce((t, x) => t + x.boyut, 0) || 1;
  let inen = 0;
  ilerleme(0);
  await Promise.all(
    m.map(async (x) => {
      try {
        const y = await fetch(x.url);
        await y.arrayBuffer();
      } catch {
        /* çevrimdışı ve önbellekte yoksa yordamsal model kullanılır */
      }
      inen += x.boyut;
      ilerleme(inen / toplam);
    }),
  );
}

export function manifestiUnut() {
  localStorage.removeItem(ANAHTAR);
  modeller = [];
  tanima = null;
  tanimaMetni = '';
}
