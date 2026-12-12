/**
 * "Kameraya göster" için karar katmanı: hedef nesneyi en ucuz yeterli yöntemle tanır.
 *  - Nesne COCO'da varsa K0 (hazır algılayıcı),
 *  - öğretmen örnek fotoğraf eklediyse K2 (prototip) — ikisi birden varsa biri yeterli,
 *  - renk istendiyse K1 (bulunan kutuda ya da çerçevede baskın renk).
 * Tek karede karar verilmez: art arda birkaç kare aynı sonucu vermeli (titreşime ve yanlış "doğru"ya karşı).
 */
import { RENK_ADI, type Renk } from '../etkinlik/sema';
import { algila, k0Hazirla } from './k0';
import { gomme, k2Hazirla, K2_MODEL, ortaKare, siniflandir, type Prototip } from './k2';
import { cocoSinifi, COCO_TR } from './coco';
import { baskinRenk } from './renk';
import { sekilBul } from './sekil';
import type { DelikSekli } from '../etkinlik/sema';

/** Şekil hedefleri: K1 şekil analiziyle, öğretmeden tanınır (bkz. api/aea/bilinen.py SEKIL_ADLARI). */
const SEKIL_ADLARI: Record<string, DelikSekli> = { üçgen: 'ucgen', kare: 'kare', daire: 'daire', yuvarlak: 'daire' };
const SEKIL_TR: Record<DelikSekli, string> = { ucgen: 'üçgen', kare: 'kare', daire: 'daire' };

export interface Hedef {
  nesne: string;
  renk?: Renk;
}

export type KareSonucu =
  | { tur: 'dogru'; yontem: string }
  | { tur: 'yanlis_nesne'; gorulen: string }
  | { tur: 'yanlis_renk'; renk: Renk }
  /** Parça görünüyor ama karar için konumu uygun değil (kenara taşıyor ya da çok küçük). Yanlış sayılmaz. */
  | { tur: 'konum'; ipucu: 'uzaklastir' | 'yaklastir' }
  | { tur: 'yok' };

export type Kaynak = HTMLVideoElement | ImageBitmap | HTMLCanvasElement;

const genislik = (k: Kaynak) => (k instanceof HTMLVideoElement ? k.videoWidth : k.width);
const yukseklik = (k: Kaynak) => (k instanceof HTMLVideoElement ? k.videoHeight : k.height);

export class Tanici {
  readonly coco: string | undefined;
  readonly sekil: DelikSekli | undefined;
  private readonly prototipler: Prototip[];
  private readonly hedefPrototip: boolean;
  private tuval = document.createElement('canvas');

  constructor(
    readonly hedef: Hedef,
    tumPrototipler: Prototip[],
  ) {
    this.coco = cocoSinifi(hedef.nesne);
    this.sekil = SEKIL_ADLARI[hedef.nesne.trim().toLocaleLowerCase('tr')];
    this.prototipler = tumPrototipler;
    this.hedefPrototip = tumPrototipler.some((p) => p.ad === hedef.nesne.toLocaleLowerCase('tr'));
  }

  /** Bu hedef bu cihazda tanınabilir mi? (COCO'da var ya da öğretmen örnek eklemiş) */
  get taninabilir() {
    return !!this.sekil || !!this.coco || this.hedefPrototip;
  }

  async hazirla() {
    await Promise.all([this.coco ? k0Hazirla() : null, this.prototipler.length ? k2Hazirla() : null]);
  }

  private renkBak(k: Kaynak, kutu: { x: number; y: number; g: number; h: number }) {
    const olcek = Math.min(1, 320 / Math.max(kutu.g, kutu.h));
    const g = Math.max(8, Math.round(kutu.g * olcek)), h = Math.max(8, Math.round(kutu.h * olcek));
    this.tuval.width = g;
    this.tuval.height = h;
    const ctx = this.tuval.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(k, kutu.x, kutu.y, kutu.g, kutu.h, 0, 0, g, h);
    return baskinRenk(ctx.getImageData(0, 0, g, h));
  }

  /** Şekil hedefi: çerçevenin ortası (~%80) 160 px'e küçültülür, renkli parçanın şekline bakılır. */
  private sekilKaresi(k: Kaynak): KareSonucu {
    const G = genislik(k), Y = yukseklik(k);
    const bolge = { x: G * 0.1, y: Y * 0.1, g: G * 0.8, h: Y * 0.8 };
    const olcek = 160 / Math.max(bolge.g, bolge.h);
    const g = Math.round(bolge.g * olcek), h = Math.round(bolge.h * olcek);
    this.tuval.width = g;
    this.tuval.height = h;
    const ctx = this.tuval.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(k, bolge.x, bolge.y, bolge.g, bolge.h, 0, 0, g, h);
    const veri = ctx.getImageData(0, 0, g, h);
    const r = sekilBul(veri, this.hedef.renk);
    if (r.sekil === this.sekil) return { tur: 'dogru', yontem: `K1 şekil y${r.yuvarlaklik.toFixed(2)} d${r.doluluk.toFixed(2)}` };
    if (r.sekil) return { tur: 'yanlis_nesne', gorulen: SEKIL_TR[r.sekil] };
    // İstenen renkte parça yoksa: doğru şekil başka renkte mi gösteriliyor?
    if (this.hedef.renk && (r.neden === 'renk_yok' || r.neden === 'kucuk')) {
      const s = sekilBul(veri);
      if (s.sekil === this.sekil && s.renk) return { tur: 'yanlis_renk', renk: s.renk };
    }
    if (r.neden === 'kenarda') return { tur: 'konum', ipucu: 'uzaklastir' };
    if (r.neden === 'kucuk' && r.alanOrani > 0.004) return { tur: 'konum', ipucu: 'yaklastir' };
    return { tur: 'yok' };
  }

  /** Tek kare analizi. */
  async kare(k: Kaynak): Promise<KareSonucu> {
    if (!genislik(k) || !yukseklik(k)) return { tur: 'yok' };
    if (this.sekil) return this.sekilKaresi(k);
    const hedefAd = this.hedef.nesne.toLocaleLowerCase('tr');
    let kutu: { x: number; y: number; g: number; h: number } | null = null;
    let yontem = '';
    let baska: string | null = null;

    if (this.coco) {
      const as = await algila(k);
      const bulunan = as.filter((a) => a.sinif === this.coco && a.skor >= 0.45).sort((a, b) => b.skor - a.skor)[0];
      if (bulunan) {
        kutu = bulunan.kutu;
        yontem = `K0 ${bulunan.skor.toFixed(2)}`;
      } else {
        // Ekranın büyük kısmını kaplayan, güvenle bulunmuş başka bir sınıftaki nesne → "bu X değil".
        const diger = as.find((a) => a.skor >= 0.6 && COCO_TR[a.sinif] && a.kutu.g * a.kutu.h > 0.08 * genislik(k) * yukseklik(k));
        if (diger) baska = diger.ad;
      }
    }
    if (!kutu && this.prototipler.length) {
      const bolge = ortaKare(k);
      const s = siniflandir(await gomme(k, bolge), this.prototipler);
      if (s.ad === hedefAd) {
        kutu = bolge;
        yontem = `K2 ${s.benzerlik.toFixed(2)}`;
      } else if (s.ad && !baska) baska = s.ad;
    }

    if (kutu) {
      if (this.hedef.renk) {
        const r = this.renkBak(k, kutu);
        if (r.renk === null) return { tur: 'yok' }; // renk belirsiz (ışık): karar verme
        if (r.renk !== this.hedef.renk) return { tur: 'yanlis_renk', renk: r.renk };
      }
      return { tur: 'dogru', yontem };
    }
    return baska ? { tur: 'yanlis_nesne', gorulen: baska } : { tur: 'yok' };
  }
}

/** Art arda aynı sonucu bekleyen karar verici. */
export class Kararlilik {
  private son: string | null = null;
  private sayi = 0;
  constructor(
    private readonly dogruIcin = 3,
    private readonly yanlisIcin = 4,
  ) {}
  ekle(s: KareSonucu): KareSonucu | null {
    const anahtar =
      s.tur === 'yanlis_nesne' ? `n:${s.gorulen}` : s.tur === 'yanlis_renk' ? `r:${s.renk}` : s.tur === 'konum' ? `k:${s.ipucu}` : s.tur;
    if (anahtar === this.son) this.sayi++;
    else [this.son, this.sayi] = [anahtar, 1];
    if (s.tur === 'yok') return null;
    const gereken = s.tur === 'dogru' ? this.dogruIcin : this.yanlisIcin;
    if (this.sayi === gereken) return s;
    return null;
  }
}

export function yanlisMetni(s: KareSonucu, hedef: Hedef, varsayilan: string): string {
  if (s.tur === 'yanlis_renk') return `Bu ${hedef.nesne} ${RENK_ADI[s.renk]}. ${varsayilan.split('. ').slice(1).join('. ') || varsayilan}`;
  if (s.tur === 'yanlis_nesne') return `Bu bir ${s.gorulen}. ${varsayilan.split('. ').slice(1).join('. ') || varsayilan}`;
  return varsayilan;
}

export { K2_MODEL };
