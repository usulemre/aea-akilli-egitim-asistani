/**
 * Kodsuz etkinlik oluşturucu (Aşama 8): öğretmenin birkaç seçiminden geçerli bir etkinlik JSON'u kurar.
 * Nesne yerleşimi, çeldiriciler ve hâl ekli Türkçe yönerge/geri bildirim cümleleri otomatik üretilir;
 * öğretmen metinleri isterse değiştirir. Sonuç her zaman etkinlikDogrula()'dan geçer.
 */
import { belirtme, buyukBasla, cogulBelirtme, ifadeBelirtme, yonelme } from '../dil/turkce';
import {
  DELIK_SEKILLERI,
  NESNE_TURLERI,
  RENK_ADI,
  TUR_ADI,
  etkinlikDogrula,
  type DelikSekli,
  type Etkinlik,
  type Kap,
  type Konum,
  type Nesne,
  type NesneTuru,
  type Renk,
} from './sema';

export type TasimaKabi = 'sepet' | 'kutu' | 'raf';

export type Secimler =
  | { sablon: 'bul'; tur: NesneTuru; renk?: Renk; celdirici: number }
  | { sablon: 'tasi'; tur: NesneTuru; renk?: Renk; kap: TasimaKabi; celdirici: number }
  | { sablon: 'siniflandir'; renk: Renk; kap: 'sepet' | 'kutu'; hedefSayisi: number; celdirici: number }
  | { sablon: 'goster'; nesne: string; renk?: Renk }
  | { sablon: 'delik'; sekiller: DelikSekli[] }
  | { sablon: 'ust_uste'; kupSayisi: number; celdirici: number }
  /** neye: 'tur' = farklı nesneler (doğal renklerinde) · 'renk' = aynı nesnenin farklı renkleri. */
  | { sablon: 'eslestir'; neye: 'tur' | 'renk'; tur: NesneTuru; ciftSayisi: number };

export interface Metinler {
  baslik: string;
  yonerge: string;
  dogru: string;
  yanlis: string;
  ara_dogru?: string;
}

export const SABLON_BILGI: Record<Secimler['sablon'], { ad: string; simge: string; aciklama: string }> = {
  bul: { ad: 'Bul', simge: '🔍', aciklama: 'Çocuk istenen nesneyi bulup dokunur.' },
  tasi: { ad: 'Taşı ve bırak', simge: '🧺', aciklama: 'Bir nesneyi sepete, kutuya ya da rafa koyar.' },
  siniflandir: { ad: 'Sınıflandır', simge: '🗂️', aciklama: 'Bir renkteki bütün nesneleri kaba toplar.' },
  goster: { ad: 'Kameraya göster', simge: '📷', aciklama: 'Gerçek bir nesneyi kameraya gösterir.' },
  delik: { ad: 'Delikten geçir', simge: '🧩', aciklama: 'Şekilleri kendi deliklerine koyar.' },
  ust_uste: { ad: 'Üst üste koy', simge: '🧱', aciklama: 'Küpleri üst üste koyup kule yapar.' },
  eslestir: { ad: 'Eşleştir', simge: '🟰', aciklama: 'Her nesneyi aynısının tabağına koyar.' },
};

const TUR_SIMGE: Record<NesneTuru, string> = {
  elma: '🍎', muz: '🍌', top: '⚽', kalem: '✏️', kup: '🧊', ucgen: '🔺', kare: '🟦', daire: '🔵',
};
const RENK_SIMGE: Record<Renk, string> = { kirmizi: '🟥', mavi: '🟦', sari: '🟨', yesil: '🟩', mor: '🟪', turuncu: '🟧' };
const KAP_ADI: Record<TasimaKabi, string> = { sepet: 'sepet', kutu: 'kutu', raf: 'raf' };

/** Her nesne türünün doğal rengi (renk seçilmediğinde). */
const DOGAL_RENK: Record<NesneTuru, Renk> = {
  elma: 'kirmizi', muz: 'sari', top: 'mavi', kalem: 'mor', kup: 'turuncu', ucgen: 'kirmizi', kare: 'mavi', daire: 'yesil',
};

const ad = (tur: NesneTuru, renk?: Renk) => (renk ? `${RENK_ADI[renk]} ${TUR_ADI[tur]}` : TUR_ADI[tur]);

/** Seçimlere göre otomatik metinler (öğretmen değiştirebilir). */
export function metinUret(s: Secimler): Metinler {
  const B = buyukBasla;
  switch (s.sablon) {
    case 'bul': {
      const a = ifadeBelirtme(ad(s.tur, s.renk));
      return {
        baslik: `${B(a)} bul`,
        yonerge: `${B(a)} bul ve üstüne dokun.`,
        dogru: `Harika! ${B(a)} buldun.`,
        yanlis: `Bu ${ad(s.tur, s.renk)} değil. Bir kez daha deneyelim.`,
      };
    }
    case 'tasi': {
      const a = ifadeBelirtme(ad(s.tur, s.renk));
      const k = yonelme(KAP_ADI[s.kap]);
      return {
        baslik: `${B(a)} ${k} koy`,
        yonerge: `${B(a)} al ve ${k} koy.`,
        dogru: `Harika! ${B(a)} ${k} koydun.`,
        yanlis: `Bu ${ad(s.tur, s.renk)} değil. ${B(a)} bulalım.`,
      };
    }
    case 'siniflandir': {
      const c = cogulBelirtme(RENK_ADI[s.renk]);
      const k = yonelme(KAP_ADI[s.kap]);
      return {
        baslik: `${B(c)} ${k} koy`,
        yonerge: `Bütün ${c} ${k} koy.`,
        dogru: `Harika! Bütün ${c} ${k} koydun.`,
        yanlis: `Bu ${RENK_ADI[s.renk]} değil. ${B(c)} bulalım.`,
        ara_dogru: 'Evet! Bir tane daha.',
      };
    }
    case 'goster': {
      const temiz = s.nesne.trim().toLocaleLowerCase('tr');
      const a = ifadeBelirtme(s.renk ? `${RENK_ADI[s.renk]} ${temiz}` : temiz);
      return {
        baslik: `${B(a)} göster`,
        yonerge: `${B(a)} kameraya göster.`,
        dogru: `Harika! ${B(a)} gösterdin.`,
        yanlis: `Bu ${temiz} değil. ${B(a)} gösterelim.`,
      };
    }
    case 'delik':
      return {
        baslik: 'Şekilleri deliklere koy',
        yonerge: 'Her şekli kendi deliğine koy.',
        dogru: 'Harika! Bütün şekilleri deliklerine koydun.',
        yanlis: 'Bu şekil buradan geçmiyor. Başka deliği deneyelim.',
        ara_dogru: 'Evet, tam oldu!',
      };
    case 'eslestir':
      return s.neye === 'renk'
        ? {
            baslik: 'Renkleri eşleştir',
            yonerge: `Her ${belirtme(TUR_ADI[s.tur])} aynı renkteki tabağa koy.`,
            dogru: 'Harika! Bütün renkleri eşleştirdin.',
            yanlis: 'Bu renk aynı değil. Başka tabağı deneyelim.',
            ara_dogru: 'Evet, aynı renk!',
          }
        : {
            baslik: 'Aynılarını eşleştir',
            yonerge: 'Her nesneyi aynısının tabağına koy.',
            dogru: 'Harika! Hepsini eşleştirdin.',
            yanlis: 'Bunlar aynı değil. Başka tabağı deneyelim.',
            ara_dogru: 'Evet, aynısı!',
          };
    case 'ust_uste':
      return {
        baslik: 'Küpleri üst üste koy',
        yonerge: 'Küpleri üst üste koy, bir kule yap.',
        dogru: 'Harika! Kocaman bir kule yaptın.',
        yanlis: 'Bu küp değil. Bir küp alalım.',
        ara_dogru: 'Evet! Bir küp daha.',
      };
  }
}

/** Masanın sol/orta kısmına dağınık ama çakışmayan konumlar (kaplar sağda durur). */
function konumlar(n: number, genis: boolean): Konum[] {
  const xMin = genis ? -3.0 : -3.1;
  const xMax = genis ? 3.0 : 0.6;
  return Array.from({ length: n }, (_, i) => {
    const x = n === 1 ? (xMin + xMax) / 2 : xMin + ((xMax - xMin) * i) / (n - 1);
    const z = n === 1 ? 0 : i % 2 === 0 ? -0.8 : 0.9;
    return [Math.round(x * 10) / 10, z];
  });
}

/**
 * Hedefe uymayan çeldiriciler. Hedefle aynı türden olanlar (renk ayırt etme; en çok yarısı) başka renkte,
 * farklı türdekiler doğal renginde gelir (kırmızı muz gibi tuhaf nesneler çıkmasın).
 */
function celdiriciler(adet: number, uymaz: (tur: NesneTuru, renk: Renk) => boolean, tercih: NesneTuru[] = []): { tur: NesneTuru; renk: Renk }[] {
  const out: { tur: NesneTuru; renk: Renk }[] = [];
  const ekle = (t: NesneTuru, r: Renk, sinir = adet) => {
    if (out.length < sinir && uymaz(t, r) && !out.some((a) => a.tur === t && a.renk === r)) out.push({ tur: t, renk: r });
  };
  const renkSirasi: Renk[] = ['yesil', 'sari', 'kirmizi', 'mavi', 'turuncu', 'mor'];
  for (const t of tercih) for (const r of renkSirasi) ekle(t, r, Math.ceil(adet / 2));
  for (const t of NESNE_TURLERI) if (!tercih.includes(t)) ekle(t, DOGAL_RENK[t]);
  for (const t of NESNE_TURLERI) for (const r of renkSirasi) ekle(t, r);
  return out;
}

/** Karıştırma: hedefler hep aynı yerde durmasın (tohumlu, aynı seçim → aynı düzen). */
function karistir<T>(liste: T[], tohum: number): T[] {
  const l = [...liste];
  let s = tohum || 1;
  for (let i = l.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

function nesneler(liste: { tur: NesneTuru; renk: Renk }[], genis: boolean, tohum: number): Nesne[] {
  const k = konumlar(liste.length, genis);
  return karistir(liste, tohum).map((n, i) => ({ id: `${n.tur}-${n.renk}-${i + 1}`, tur: n.tur, renk: n.renk, konum: k[i] }));
}

const tohumAl = (s: Secimler) => [...JSON.stringify(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000003, 7);

/** Seçimler + (değiştirilmiş olabilecek) metinler → doğrulanmış etkinlik. */
export function etkinlikKur(s: Secimler, m: Metinler, z: { miknatis: boolean; ipucu_sn: number }, id: string): Etkinlik {
  const tohum = tohumAl(s);
  let simge = SABLON_BILGI[s.sablon].simge;
  let ns: Nesne[] = [];
  let kaplar: Kap[] = [];
  let hedef: Etkinlik['hedef'] = {};

  if (s.sablon === 'bul' || s.sablon === 'tasi') {
    const renk = s.renk ?? DOGAL_RENK[s.tur];
    const uyar = (t: NesneTuru, r: Renk) => t === s.tur && (s.renk === undefined || r === s.renk);
    const liste = [{ tur: s.tur, renk }, ...celdiriciler(s.celdirici, (t, r) => !uyar(t, r), s.renk ? [s.tur] : [])];
    ns = nesneler(liste, s.sablon === 'bul', tohum);
    const hedefNesne = ns.find((n) => n.tur === s.tur && n.renk === renk)!;
    simge = TUR_SIMGE[s.tur];
    if (s.sablon === 'bul') hedef = { nesne: hedefNesne.id };
    else {
      kaplar = [{ id: s.kap, tur: s.kap, konum: s.kap === 'raf' ? [1.6, -1.55] : [2.3, 0] }];
      hedef = { nesne: hedefNesne.id, kap: s.kap };
    }
  } else if (s.sablon === 'siniflandir') {
    const turler = ['top', 'kup', 'elma', 'daire'] as NesneTuru[];
    const hedefler = Array.from({ length: s.hedefSayisi }, (_, i) => ({ tur: turler[i % turler.length], renk: s.renk }));
    ns = nesneler([...hedefler, ...celdiriciler(s.celdirici, (_t, r) => r !== s.renk, turler)], false, tohum);
    kaplar = [{ id: s.kap, tur: s.kap, konum: [2.3, 0] }];
    hedef = { kural: { renk: s.renk }, kap: s.kap };
    simge = RENK_SIMGE[s.renk];
  } else if (s.sablon === 'goster') {
    hedef = { goster: { nesne: s.nesne.trim().toLocaleLowerCase('tr'), ...(s.renk ? { renk: s.renk } : {}) } };
  } else if (s.sablon === 'delik') {
    const sekiller = DELIK_SEKILLERI.filter((d) => s.sekiller.includes(d));
    ns = nesneler(sekiller.map((d, i) => ({ tur: d, renk: (['kirmizi', 'mavi', 'yesil'] as Renk[])[i % 3] })), false, tohum);
    // Delikler yan yana tek kutu gibi durur (1,2 aralık); şekiller karışık sırada.
    kaplar = karistir([...sekiller], tohum + 1).map((d, i) => ({ id: `delik-${d}`, tur: 'delik' as const, sekil: d, konum: [0.9 + i * 1.2, 0] as Konum }));
  } else if (s.sablon === 'eslestir') {
    const renkler: Renk[] = ['kirmizi', 'mavi', 'sari', 'yesil'];
    const turler: NesneTuru[] = ['elma', 'top', 'muz', 'kup', 'kalem'];
    const ciftler =
      s.neye === 'renk'
        ? renkler.slice(0, s.ciftSayisi).map((r) => ({ tur: s.tur, renk: r }))
        : turler.slice(0, s.ciftSayisi).map((t) => ({ tur: t, renk: DOGAL_RENK[t] }));
    // Tabaklar arkada (örnekleri arkalarındaki kürsüde), nesneler önde ve farklı sırada.
    const xler = (n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : Math.round((-2.4 + (4.8 * i) / (n - 1)) * 10) / 10));
    kaplar = karistir(ciftler, tohum + 1).map((c, i) => ({
      id: `tabak-${c.tur}-${c.renk}`,
      tur: 'eslesme' as const,
      ornek: c,
      konum: [xler(ciftler.length)[i], -0.5] as Konum,
    }));
    // Nesneler tabak sırasının bir kaydırılmışı: hiçbiri kendi tabağının tam önünde durmaz.
    const sira = kaplar.map((k) => k.ornek!);
    ns = [...sira.slice(1), sira[0]].map((c, i) => ({ id: `${c.tur}-${c.renk}-${i + 1}`, ...c, konum: [xler(ciftler.length)[i], 1.3] as Konum }));
    simge = s.neye === 'renk' ? '🎨' : '🟰';
  } else {
    const kupRenk = ['kirmizi', 'mavi', 'sari', 'yesil'] as Renk[];
    const kupler = Array.from({ length: s.kupSayisi }, (_, i) => ({ tur: 'kup' as NesneTuru, renk: kupRenk[i % 4] }));
    ns = nesneler([...kupler, ...celdiriciler(s.celdirici, (t) => t !== 'kup', ['top', 'elma'])], false, tohum);
    kaplar = [{ id: 'taban', tur: 'taban', konum: [2.2, 0] }];
    hedef = { kural: { tur: 'kup' }, kap: 'taban' };
  }

  const e: Etkinlik = {
    surum: 0,
    id,
    baslik: m.baslik.trim(),
    simge,
    sablon: s.sablon,
    yonerge: m.yonerge.trim(),
    nesneler: ns,
    kaplar,
    hedef,
    geri_bildirim: { dogru: m.dogru.trim(), yanlis: m.yanlis.trim(), ...(m.ara_dogru?.trim() ? { ara_dogru: m.ara_dogru.trim() } : {}) },
    zorluk: { miknatis: s.sablon === 'goster' ? false : z.miknatis, ipucu_sn: z.ipucu_sn },
  };
  return etkinlikDogrula(e);
}

/** Başlıktan okunur, çakışmayan kimlik: "kirmizi-elmayi-bul-k3x9". */
export function kimlikUret(baslik: string): string {
  const harf: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u' };
  const kok = baslik
    .toLocaleLowerCase('tr')
    .replace(/[çğıiöşü]/g, (h) => harf[h])
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${kok || 'etkinlik'}-${Date.now().toString(36).slice(-4)}`;
}
