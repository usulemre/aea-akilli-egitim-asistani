/**
 * Kamera elinin hareket yorumu (saf mantık, bağımlılık yok → Node'da test edilir: npm run test:el).
 * Girdi: 21 eklem noktası (MediaPipe Hand Landmarker). Çıktı: imleç + tut/bırak olayları.
 */

export interface Nokta {
  x: number;
  y: number;
  z?: number;
}

export type ElOlayTuru = 'tut' | 'birak';

export interface ElCikti {
  /** Ekran oranında (0–1) imleç; ayna çevrilmiş (çocuk elini sağa götürünce imleç sağa gider). El yoksa null. */
  imlec: { x: number; y: number } | null;
  /** Çimdik sürüyor mu? */
  cimdik: boolean;
  /** Çimdik oranı (küçük = parmaklar yakın); arayüzde dolum göstergesi için. */
  oran: number;
  /** Bu karede başlayan olay. */
  olay: ElOlayTuru | null;
}

export interface ElAyari {
  /** Çimdik başlama eşiği (parmak ucu mesafesi / avuç boyu). */
  tutEsik: number;
  /** Çimdik bitiş eşiği: başlamadan büyük (histerezis) → titremeyle istemeden bırakma olmaz. */
  birakEsik: number;
  /** El bu kadar süre görünmezse tutulan nesne bırakılır. */
  kayipMs: number;
  /** Kameranın ortadaki bu bölgesi ekranın tamamına yayılır (çocuk kolunu çok açmasın). */
  alan: number;
  /** Ekrana göre el seçimi: 'herhangi' ya da tek el. */
  el: 'herhangi' | 'sol' | 'sag';
}

/** İmleç dayanağında parmak uçlarının payı (gerisi parmak kökleri). */
const UC_PAYI = 0.35;
/** Ekran oranında ölü bölge (~1200 px ekranda ≈3 px). */
const OLU_BOLGE = 0.0025;

export const VARSAYILAN_AYAR: ElAyari = { tutEsik: 0.3, birakEsik: 0.5, kayipMs: 450, alan: 0.7, el: 'herhangi' };

/** One Euro süzgeci: yavaş harekette titremeyi siler, hızlı harekette gecikme eklemez. */
class BirEuro {
  private onceki: number | null = null;
  private turev = 0;
  private t = 0;
  constructor(
    // Durgun elde güçlü yumuşatma (0,7 Hz), hızlı harekette kesim frekansı hızla orantılı artar (gecikme olmaz).
    private minKesim = 0.7,
    private beta = 1.5,
    private turevKesim = 1,
  ) {}
  private static alfa(kesim: number, dt: number) {
    const r = 2 * Math.PI * kesim * dt;
    return r / (r + 1);
  }
  suz(x: number, t: number): number {
    if (this.onceki === null) {
      this.onceki = x;
      this.t = t;
      return x;
    }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const d = (x - this.onceki) / dt;
    this.turev += BirEuro.alfa(this.turevKesim, dt) * (d - this.turev);
    const kesim = this.minKesim + this.beta * Math.abs(this.turev);
    this.onceki += BirEuro.alfa(kesim, dt) * (x - this.onceki);
    return this.onceki;
  }
  sifirla() {
    this.onceki = null;
    this.turev = 0;
  }
}

const mesafe = (a: Nokta, b: Nokta, en: number) => Math.hypot((a.x - b.x) * en, a.y - b.y);

export class ElYorumlayici {
  private cimdik = false;
  private sonGorulme = -Infinity;
  private sx = new BirEuro();
  private sy = new BirEuro();
  private sonImlec: { x: number; y: number } | null = null;

  constructor(public ayar: ElAyari = VARSAYILAN_AYAR) {}

  /**
   * noktalar: 21 eklem (görüntü oranında, ayna çevrilmemiş) ya da el yoksa null.
   * en: görüntünün en/boy oranı (x mesafelerini düzeltmek için). t: ms.
   */
  besle(noktalar: Nokta[] | null, t: number, en = 16 / 9): ElCikti {
    if (!noktalar) {
      let olay: ElOlayTuru | null = null;
      if (this.cimdik && t - this.sonGorulme > this.ayar.kayipMs) {
        this.cimdik = false;
        olay = 'birak';
      }
      if (t - this.sonGorulme > this.ayar.kayipMs) {
        this.sonImlec = null;
        this.sx.sifirla();
        this.sy.sifirla();
      }
      return { imlec: this.sonImlec, cimdik: this.cimdik, oran: 1, olay };
    }
    this.sonGorulme = t;
    const avuc = mesafe(noktalar[0], noktalar[9], en) || 1e-3; // bilek → orta parmak kökü
    const oran = mesafe(noktalar[4], noktalar[8], en) / avuc;
    let olay: ElOlayTuru | null = null;
    if (!this.cimdik && oran < this.ayar.tutEsik) {
      this.cimdik = true;
      olay = 'tut';
    } else if (this.cimdik && oran > this.ayar.birakEsik) {
      this.cimdik = false;
      olay = 'birak';
    }
    // İmleç dayanağı: çoğunlukla parmak kökleri (5: işaret, 9: orta) — en kararlı eklemler; parmak uçları
    // (4, 8) MediaPipe'ta en çok titreyen noktalardır. Uçların küçük payı imlece "parmakla gösterme" hissi verir.
    // Çimdik kapanırken kökler yerinde kalır, uçların ortası da az oynar: tutma anında imleç sıçramaz.
    const hx = UC_PAYI * ((noktalar[4].x + noktalar[8].x) / 2) + (1 - UC_PAYI) * ((noktalar[5].x + noktalar[9].x) / 2);
    const hy = UC_PAYI * ((noktalar[4].y + noktalar[8].y) / 2) + (1 - UC_PAYI) * ((noktalar[5].y + noktalar[9].y) / 2);
    const a = this.ayar.alan;
    const kenar = (1 - a) / 2;
    const x = Math.min(1, Math.max(0, (1 - hx - kenar) / a)); // ayna
    const y = Math.min(1, Math.max(0, (hy - kenar) / a));
    const yeni = { x: this.sx.suz(x, t), y: this.sy.suz(y, t) };
    // Ölü bölge: süzgeçten sonra kalan birkaç piksellik kıpırtı imleci oynatmaz.
    if (!this.sonImlec || Math.hypot(yeni.x - this.sonImlec.x, yeni.y - this.sonImlec.y) > OLU_BOLGE) this.sonImlec = yeni;
    return { imlec: this.sonImlec, cimdik: this.cimdik, oran, olay };
  }
}
