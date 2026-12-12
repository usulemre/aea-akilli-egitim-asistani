/**
 * Etkinlik denemeleri önce cihazda kuyruğa yazılır, bağlantı olunca sunucuya gönderilir.
 * Her denemenin istemci_id'si vardır; aynı deneme iki kez gönderilse de sunucuda bir kez kaydolur.
 * Kamera görüntüsü, ses veya video yoktur; yalnız sonuç, süre ve sayılar.
 */
import { api, ApiHatasi } from '../api/istemci';

export type Girdi = 'fare' | 'dokunma' | 'klavye' | 'tarama' | 'kamera' | 'kamera_el' | 'vr_el' | 'vr_kol';

export interface Deneme {
  istemci_id: string;
  etkinlik_id: string;
  sonuc: 'tamamlandi' | 'yarim';
  sure_ms: number;
  yanlis_sayisi: number;
  ipucu_sayisi: number;
  girdi: Girdi;
  cihaz: 'masaustu' | 'tablet' | 'telefon';
  zaman: string;
}

const ANAHTAR = 'aea.denemeler';
let ogrenciOturumu = false;

export function ogrenciOturumuAyarla(var_: boolean) {
  ogrenciOturumu = var_;
  if (var_) void gonder();
}

function kuyruk(): Deneme[] {
  try {
    return JSON.parse(localStorage.getItem(ANAHTAR) ?? '[]') as Deneme[];
  } catch {
    return [];
  }
}

function cihazTuru(): Deneme['cihaz'] {
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  if (!dokunmatik) return 'masaustu';
  return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'telefon';
}

export function denemeKaydet(d: Omit<Deneme, 'istemci_id' | 'cihaz' | 'zaman'>) {
  // Misafir (giriş yapılmamış) oyunlar kaydedilmez.
  if (!ogrenciOturumu) return;
  const yeni: Deneme = { ...d, istemci_id: crypto.randomUUID(), cihaz: cihazTuru(), zaman: new Date().toISOString() };
  localStorage.setItem(ANAHTAR, JSON.stringify([...kuyruk(), yeni].slice(-500)));
  void gonder();
}

let gonderiliyor = false;
export async function gonder() {
  if (gonderiliyor || !ogrenciOturumu) return;
  const k = kuyruk();
  if (!k.length) return;
  gonderiliyor = true;
  try {
    await api('/api/denemeler', { govde: { denemeler: k.slice(0, 200) } });
    const gidenler = new Set(k.slice(0, 200).map((d) => d.istemci_id));
    localStorage.setItem(ANAHTAR, JSON.stringify(kuyruk().filter((d) => !gidenler.has(d.istemci_id))));
  } catch (e) {
    // 4xx (ör. oturum bitti) → kuyrukta kalır; tekrar girişte gönderilir.
    if (!(e instanceof ApiHatasi)) throw e;
  } finally {
    gonderiliyor = false;
  }
}

if (typeof window !== 'undefined') window.addEventListener('online', () => void gonder());
