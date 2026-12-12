/**
 * Sunucudan gelen içerik: manifest (yayındaki etkinlikler + onaylı 3D modeller).
 * Son manifest cihazda saklanır; çevrimdışı açılışta o kullanılır. GLB dosyaları Service Worker
 * tarafından önbelleğe alınır (dosya adı içerik özeti taşıdığı için sonsuza kadar geçerli).
 */
import { etkinlikDogrula, TUR_ADI, type Etkinlik, type Nesne } from '../etkinlik/sema';
import { api } from './istemci';

export interface KatalogNesnesi {
  id: number;
  ad: string;
  kategori: string;
  ozellikler: { renk?: string } | null;
  url: string;
  sha256: string;
  boyut: number;
}

export interface TanimaKaydi {
  ad: string;
  model: string;
  gommeler: number[][];
}

export interface Manifest {
  surum: string;
  nesneler: KatalogNesnesi[];
  etkinlikler: unknown[];
  tanima?: TanimaKaydi[];
}

const ANAHTAR = 'aea.manifest';
let modeller: KatalogNesnesi[] = [];
let tanima: TanimaKaydi[] = [];

export function tanimaAyarla(t: TanimaKaydi[] | undefined) {
  tanima = t ?? [];
}

/** K2 prototipleri (yalnız verilen modelle üretilmiş olanlar; model değişirse eski gömmeler kullanılmaz). */
export function tanimaPrototipleri(model: string): { ad: string; gommeler: Float32Array[] }[] {
  return tanima.filter((t) => t.model === model).map((t) => ({ ad: t.ad, gommeler: t.gommeler.map((g) => Float32Array.from(g)) }));
}

export function modelleriAyarla(m: KatalogNesnesi[]) {
  modeller = m;
}

/** Etkinlikteki nesne için onaylı bir katalog modeli varsa onun adresi (ad ve renk uyumlu olmalı). */
export function katalogModeli(n: Nesne): KatalogNesnesi | undefined {
  const ad = TUR_ADI[n.tur];
  return modeller.find((m) => m.ad.toLocaleLowerCase('tr') === ad && (!m.ozellikler?.renk || m.ozellikler.renk === n.renk));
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
  tanima = [];
}
