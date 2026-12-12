/** Kamera eli tercihleri (cihazda saklanır). MediaPipe'ı yüklemez: etkinlik ekranı bunu doğrudan içe aktarabilir. */
import { VARSAYILAN_AYAR, type ElAyari } from '../yz/elYorum';

const AYAR_ANAHTARI = 'aea.elAyari';

export interface ElTercihi extends ElAyari {
  bekleyerek: boolean;
  onizleme: boolean;
}

export function elTercihiAl(): ElTercihi {
  try {
    return { ...VARSAYILAN_AYAR, bekleyerek: false, onizleme: true, ...JSON.parse(localStorage.getItem(AYAR_ANAHTARI) ?? '{}') };
  } catch {
    return { ...VARSAYILAN_AYAR, bekleyerek: false, onizleme: true };
  }
}

export function elTercihiKaydet(t: Partial<ElTercihi>) {
  localStorage.setItem(AYAR_ANAHTARI, JSON.stringify({ ...elTercihiAl(), ...t }));
}
