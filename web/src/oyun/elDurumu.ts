/**
 * Kamera eli ile sahne arasındaki ortak durum. Her karede değiştiği için React durumu değil, düz nesne:
 * ElKontrol (kamera + imleç) yazar, sahnedeki ElSurucu (3D) okur. Böylece her karede yeniden çizim olmaz.
 */
import type { ElOlayTuru } from '../yz/el';

export interface ElDurumu {
  aktif: boolean;
  /** Pencere koordinatında imleç (px); el görünmüyorsa null. */
  imlec: { x: number; y: number } | null;
  cimdik: boolean;
  /** Sahneye iletilecek olaylar (DOM düğmelerine gidenler buraya girmez). */
  olaylar: ElOlayTuru[];
  /** İmlecin altındaki nesne (sahne yazar). */
  hover: string | null;
  /** Bekleyerek seçim ilerlemesi 0–1 (imleç halkası için). */
  bekleme: number;
  /** Bekleyerek seçim açık mı (çimdik yapamayan çocuklar için). */
  beklemeAcik: boolean;
}

export const elDurumu: ElDurumu = {
  aktif: false,
  imlec: null,
  cimdik: false,
  olaylar: [],
  hover: null,
  bekleme: 0,
  beklemeAcik: false,
};

/** Bekleyerek seçim süresi ve imlecin "durdu" sayılacağı hareket sınırı (px). */
export const BEKLEME_MS = 1300;
export const BEKLEME_PX = 28;
