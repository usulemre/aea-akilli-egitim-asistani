/**
 * Uygulamanın seslendirdiği tüm cümleler (öğretmenin "cümleyi kaydet" listesi).
 * Kayıt cümle cümle yapılır; uzun mesajlar kayıtlı cümlelerden kurulur (ses.ts konus()).
 */
import { nesneAdi, type Etkinlik } from '../etkinlik/sema';
import { cumlelereAyir } from './ses';

export interface CumleGrubu {
  baslik: string;
  simge: string;
  cumleler: string[];
}

/** Uygulamanın etkinlikten bağımsız konuştuğu cümleler. */
export const GENEL_CUMLELER = [
  'Merhaba! Bir oyun seç.',
  'Adını bul ve dokun.',
  'Şifre resimlerine sırayla dokun.',
  'Başla',
  'Tekrar oyna',
  'Etkinlikler',
  'Evet!',
];

const GOSTER_CUMLELERI = ['Çerçevenin içine tut.', 'Göremedim.', 'Nesneyi yakından, aydınlıkta çekelim.', 'Biraz uzaklaştır, hepsi görünsün.', 'Biraz yaklaştır.'];

export function etkinlikCumleleri(e: Etkinlik): string[] {
  const metinler = [
    e.baslik,
    e.yonerge,
    e.geri_bildirim.dogru,
    e.geri_bildirim.yanlis,
    e.geri_bildirim.ara_dogru ?? '',
    ...e.nesneler.map((n) => nesneAdi(n)),
    ...(e.sablon === 'goster' ? GOSTER_CUMLELERI : []),
  ];
  return tekil(metinler.flatMap((m) => (m ? cumlelereAyir(m) : [])));
}

export function cumleGruplari(etkinlikler: Etkinlik[]): CumleGrubu[] {
  return [
    { baslik: 'Genel', simge: '💬', cumleler: GENEL_CUMLELER },
    ...etkinlikler.map((e) => ({ baslik: e.baslik, simge: e.simge, cumleler: etkinlikCumleleri(e) })),
  ];
}

function tekil(liste: string[]): string[] {
  return [...new Set(liste)];
}
