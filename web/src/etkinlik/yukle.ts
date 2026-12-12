import { etkinlikDogrula, type Etkinlik } from './sema';

// Aşama 1: etkinlikler derlemeye gömülü. Aşama 2'de sunucudan manifestle gelecek.
const dosyalar = import.meta.glob('./veri/*.json', { eager: true, import: 'default' });

export const ETKINLIKLER: Etkinlik[] = Object.keys(dosyalar)
  .sort()
  .map((yol) => etkinlikDogrula(dosyalar[yol]));
