import { useSyncExternalStore } from 'react';
import { hedefNesneMi, kabaUygun, nesneAdi, type Etkinlik, type Kap, type Nesne } from '../etkinlik/sema';
import { efekt, konus } from '../ses/ses';
import * as fizik from './fizik';
import type { Girdi } from '../ilerleme/kayit';

/**
 * Etkinlik motoru: girdi olaylarını (işaret / tut / bırak / seç) kurallara göre değerlendirir.
 * Girdi türünden bağımsızdır; fare, dokunma, klavye ve ileride el takibi aynı metotları çağırır.
 */

/** Küpün yarı boyu (sahne/modeller.tsx: 0,5 birimlik küp). */
const KUP = 0.25;

export type MesajTuru = 'dogru' | 'ara_dogru' | 'yanlis' | 'ipucu';

export interface Durum {
  /** Klavye/tek tuş ile seçili (vurgulu) nesne. */
  odak: string | null;
  /** Şu an tutulan nesne. */
  tutulan: string | null;
  /** Nesne tutulurken klavyeyle seçili hedef kap. */
  kapOdak: string | null;
  /** Doğru yere yerleşmiş nesneler: nesneId → kapId. */
  yerlesen: Record<string, string>;
  /** İpucu olarak parlayan nesne. */
  ipucuNesne: string | null;
  bitti: boolean;
  mesaj: { tur: MesajTuru; metin: string; no: number } | null;
  /** Son etkileşim zamanı (ipucu zamanlayıcısı için). */
  sonEtkilesim: number;
  /** Bu etkinlikteki yanlış deneme sayısı (ilerleme kaydına gider). */
  yanlisSayisi: number;
  /** Verilen ipucu sayısı (ilerleme kaydına gider). */
  ipucuSayisi: number;
}

export class Oyun {
  readonly etkinlik: Etkinlik;
  private durum: Durum;
  private dinleyiciler = new Set<() => void>();
  private mesajNo = 0;
  private zamanlayicilar: number[] = [];
  readonly baslangicZamani = Date.now();
  bitisZamani: number | null = null;
  /** En son kullanılan girdi yöntemi (ilerleme raporunda gösterilir). */
  girdi: Girdi = 'fare';

  girdiBildir(g: Girdi) {
    this.girdi = g;
  }

  constructor(etkinlik: Etkinlik) {
    this.etkinlik = etkinlik;
    this.durum = {
      odak: null,
      tutulan: null,
      kapOdak: null,
      yerlesen: {},
      ipucuNesne: null,
      bitti: false,
      mesaj: null,
      sonEtkilesim: Date.now(),
      yanlisSayisi: 0,
      ipucuSayisi: 0,
    };
  }

  // --- depo (React useSyncExternalStore) ---
  abone = (f: () => void) => {
    this.dinleyiciler.add(f);
    return () => {
      this.dinleyiciler.delete(f);
    };
  };
  al = () => this.durum;

  private guncelle(p: Partial<Durum>, etkilesim = true) {
    this.durum = { ...this.durum, ...p, ...(etkilesim ? { sonEtkilesim: Date.now() } : {}) };
    for (const f of this.dinleyiciler) f();
  }

  private sonra(ms: number, f: () => void) {
    this.zamanlayicilar.push(window.setTimeout(f, ms));
  }

  kapat() {
    for (const z of this.zamanlayicilar) window.clearTimeout(z);
    this.dinleyiciler.clear();
  }

  // --- yardımcılar ---
  nesne(id: string): Nesne | undefined {
    return this.etkinlik.nesneler.find((n) => n.id === id);
  }

  /** Klavyeyle gezilebilecek nesneler (yerine oturanlar hariç). */
  private gezilebilirNesneler(): string[] {
    return this.etkinlik.nesneler.filter((n) => !(n.id in this.durum.yerlesen)).map((n) => n.id);
  }

  private kalanHedefler(): Nesne[] {
    return this.etkinlik.nesneler.filter((n) => hedefNesneMi(this.etkinlik, n) && !(n.id in this.durum.yerlesen));
  }

  private bildir(tur: MesajTuru, metin: string) {
    this.guncelle({ mesaj: { tur, metin, no: ++this.mesajNo } });
    konus(metin);
    if (tur === 'dogru') efekt('tamam');
    else if (tur === 'ara_dogru') efekt('dogru');
  }

  private bitir() {
    this.bitisZamani = Date.now();
    this.guncelle({ bitti: true, tutulan: null, kapOdak: null, ipucuNesne: null });
    this.bildir('dogru', this.etkinlik.geri_bildirim.dogru);
  }

  // --- yönerge ve ipucu ---
  yonergeyiOku() {
    konus(this.etkinlik.yonerge);
    this.guncelle({});
  }

  /** Uzun süre etkileşim yoksa: yönergeyi tekrarla, bir hedef nesneyi parlat. */
  ipucuVer() {
    if (this.durum.bitti || this.durum.tutulan) return;
    const hedef = this.kalanHedefler()[0];
    this.guncelle({ ipucuSayisi: this.durum.ipucuSayisi + 1, ipucuNesne: hedef?.id ?? null, mesaj: { tur: 'ipucu', metin: this.etkinlik.yonerge, no: ++this.mesajNo } });
    konus(this.etkinlik.yonerge);
    this.sonra(4500, () => {
      if (this.durum.ipucuNesne === hedef?.id) this.guncelle({ ipucuNesne: null }, false);
    });
  }

  // --- girdi olayları ---

  /** İşaret: imleç/parmak/klavye odağı bir nesnenin üstünde. */
  isaret(id: string | null, sesli = false) {
    if (this.durum.odak === id) return;
    this.guncelle({ odak: id });
    if (sesli && id) {
      const n = this.nesne(id);
      if (n) konus(nesneAdi(n));
      efekt('tik');
    }
  }

  /** "Bul" şablonu: nesneyi seç. */
  sec(id: string) {
    if (this.durum.bitti || this.etkinlik.sablon !== 'bul') return;
    const n = this.nesne(id);
    if (!n) return;
    if (hedefNesneMi(this.etkinlik, n)) {
      fizik.zipla(id, 4.5);
      this.guncelle({ yerlesen: { ...this.durum.yerlesen, [id]: '' } });
      if (this.kalanHedefler().length === 0) this.bitir();
      else this.bildir('ara_dogru', this.etkinlik.geri_bildirim.ara_dogru ?? 'Evet!');
    } else {
      fizik.zipla(id, 2);
      this.guncelle({ yanlisSayisi: this.durum.yanlisSayisi + 1 });
      this.bildir('yanlis', this.etkinlik.geri_bildirim.yanlis);
    }
  }

  /** Tut: nesneyi kaldır. elde: VR'da elle tutuluyor (duruşu korunur; zaten tutuluyorsa öbür ele geçer). */
  tut(id: string, elde = false) {
    if (this.durum.bitti || this.etkinlik.sablon === 'bul' || id in this.durum.yerlesen) return;
    if (elde && this.durum.tutulan === id) return;
    if (this.durum.tutulan && this.durum.tutulan !== id) fizik.birak(this.durum.tutulan, null);
    fizik.kaldir(id, !elde);
    efekt('al', fizik.konumAl(id));
    const ilkKap = this.etkinlik.hedef.kap ?? fizik.kapIdleri()[0] ?? null;
    this.guncelle({ tutulan: id, odak: id, kapOdak: ilkKap, ipucuNesne: null });
  }

  /** Bırak: kapId verilirse nesne kaba yerleşir; yoksa olduğu yere düşer. */
  birak(kapId: string | null, hiz?: { x: number; y: number; z: number }) {
    const id = this.durum.tutulan;
    if (!id) return;
    const kap = kapId ? this.kap(kapId) : undefined;
    const n = this.nesne(id)!;
    this.guncelle({ tutulan: null, kapOdak: null });
    efekt('birak', fizik.konumAl(id));
    // Delik: yanlış biçim delikten geçmez → nesne yerine döner (içine düşüp kaybolmasın).
    if (kap?.tur === 'delik' && !kabaUygun(this.etkinlik, n, kap)) {
      // Nesne bir an deliğin/tabanın üstünde durur ("olmadı"), sonra yerine döner.
      this.yanlis();
      this.sonra(700, () => this.durum.tutulan !== id && fizik.geriGonder(id));
      return;
    }
    // Taban: doğru küp yığının tepesine oturur ve orada sabit kalır (kule devrilmez); yanlışsa geri döner.
    if (kap?.tur === 'taban') {
      if (!kabaUygun(this.etkinlik, n, kap)) {
        this.yanlis();
        this.sonra(700, () => this.durum.tutulan !== id && fizik.geriGonder(id));
        return;
      }
      const kat = Object.values(this.durum.yerlesen).filter((k) => k === kap.id).length;
      fizik.yigaKoy(id, kap.konum[0], kap.konum[1], fizik.TABAN_Y + KUP + kat * KUP * 2);
      this.yerlestir(id, kap.id);
      return;
    }
    fizik.birak(id, kapId, hiz);
  }

  kap(id: string): Kap | undefined {
    return this.etkinlik.kaplar.find((k) => k.id === id);
  }

  private yanlis() {
    this.guncelle({ yanlisSayisi: this.durum.yanlisSayisi + 1 });
    this.bildir('yanlis', this.etkinlik.geri_bildirim.yanlis);
  }

  private yerlestir(nesneId: string, kapId: string) {
    this.guncelle({ yerlesen: { ...this.durum.yerlesen, [nesneId]: kapId }, odak: null });
    if (this.kalanHedefler().length === 0) this.bitir();
    else this.bildir('ara_dogru', this.etkinlik.geri_bildirim.ara_dogru ?? 'Evet!');
  }

  /** El/imleç: tutulan nesnenin altındaki kabı vurgula (bırakınca nereye düşeceği görünsün). */
  kapIsaret(id: string | null) {
    if (this.durum.kapOdak !== id) this.guncelle({ kapOdak: id });
  }

  /** Klavye: tutulurken hedef kaplar arasında gez. */
  kapGez(yon: 1 | -1) {
    const kaplar = fizik.kapIdleri();
    if (kaplar.length === 0) return;
    const i = this.durum.kapOdak ? kaplar.indexOf(this.durum.kapOdak) : -1;
    this.guncelle({ kapOdak: kaplar[(i + yon + kaplar.length) % kaplar.length] });
    efekt('tik');
  }

  /** Klavye: nesneler arasında gez (sesli ad okur). */
  nesneGez(yon: 1 | -1) {
    const liste = this.gezilebilirNesneler();
    if (liste.length === 0) return;
    const i = this.durum.odak ? liste.indexOf(this.durum.odak) : -1;
    this.isaret(liste[(i + yon + liste.length) % liste.length], true);
  }

  /** Fizik sensörü: bir nesne kabın içine girdi. */
  kabaGirdi(nesneId: string, kapId: string) {
    if (this.durum.bitti || this.durum.tutulan === nesneId || nesneId in this.durum.yerlesen) return;
    const n = this.nesne(nesneId);
    const kap = this.kap(kapId);
    if (!n || !kap) return;
    if (kabaUygun(this.etkinlik, n, kap)) {
      this.yerlestir(nesneId, kapId);
    } else {
      this.yanlis();
      this.sonra(900, () => fizik.geriGonder(nesneId));
    }
  }

  /** Fizik sensörü: doğru yerleşmiş bir nesne kaptan çıkarıldı. */
  kaptanCikti(nesneId: string, kapId: string) {
    if (this.durum.bitti || this.durum.yerlesen[nesneId] !== kapId) return;
    const yerlesen = { ...this.durum.yerlesen };
    delete yerlesen[nesneId];
    this.guncelle({ yerlesen });
  }
}

export function useDurum<T>(oyun: Oyun, sec: (d: Durum) => T): T {
  return useSyncExternalStore(oyun.abone, () => sec(oyun.al()));
}
