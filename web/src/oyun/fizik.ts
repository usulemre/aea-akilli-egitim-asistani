import type { RapierRigidBody } from '@react-three/rapier';

/**
 * Sahnedeki tutulabilir nesnelerin fizik gövdeleri ve kapların konumları.
 * Girdi kaynakları (fare, dokunma, klavye; ileride webcam eli ve VR eli) nesneleri
 * yalnız bu modül üzerinden hareket ettirir.
 */

// Rapier gövde türleri (RigidBodyType enum değerleri)
const DINAMIK = 0;
const KINEMATIK = 2;

/** Tutulan nesnenin masadan yüksekliği. Kapların sensörlerinin üstünde kalır. */
export const TUTMA_Y = 1.15;
/** Üst üste koyma tabanının üst yüzü. */
export const TABAN_Y = 0.06;
const MASA_X = 3.6;
const MASA_Z = 2.1;

interface Govde {
  rb: RapierRigidBody;
  baslangic: { x: number; y: number; z: number };
  /** Kinematik hareketin hedefi (tutulurken veya kaba yerleştirilirken). */
  hedef: { x: number; y: number; z: number } | null;
  /** Hedefe varınca serbest bırakılsın mı (kaba yerleştirme). */
  varincaBirak: boolean;
  /** Hedefe varınca gidilecek ikinci hedef (yığına koyarken: önce üstüne, sonra aşağı). */
  sonraki: { x: number; y: number; z: number } | null;
  /** VR'da elde: nesne eli gecikmesiz izler ve elin dönüşünü de alır. */
  elde: { x: number; y: number; z: number; w: number } | null;
}

const govdeler = new Map<string, Govde>();
const kaplar = new Map<string, { x: number; z: number }>();

export function govdeKaydet(id: string, rb: RapierRigidBody, baslangic: { x: number; y: number; z: number }) {
  govdeler.set(id, { rb, baslangic, hedef: null, varincaBirak: false, sonraki: null, elde: null });
}
export function govdeSil(id: string) {
  govdeler.delete(id);
}
export function kapKaydet(id: string, x: number, z: number) {
  kaplar.set(id, { x, z });
}
export function kapSil(id: string) {
  kaplar.delete(id);
}

export function konumAl(id: string): { x: number; y: number; z: number } | null {
  const g = govdeler.get(id);
  return g ? g.rb.translation() : null;
}

export function donusAl(id: string): { x: number; y: number; z: number; w: number } | null {
  const g = govdeler.get(id);
  return g ? g.rb.rotation() : null;
}

const sinirla = (v: number, s: number) => Math.min(s, Math.max(-s, v));

/**
 * Nesneyi kaldırır: kinematik olur, tutma yüksekliğine süzülür. duzelt: düz duruşa getir (fare/dokunma/klavye);
 * VR'da elle tutarken nesne tutulduğu duruşla kalır.
 */
export function kaldir(id: string, duzelt = true) {
  const g = govdeler.get(id);
  if (!g) return;
  const p = g.rb.translation();
  g.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  g.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  g.rb.setBodyType(KINEMATIK, true);
  // Düz duruşa getir: devrilmiş levha deliğe takılmasın, küp yığına düz otursun.
  if (duzelt) g.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  g.hedef = { x: p.x, y: TUTMA_Y, z: p.z };
  g.varincaBirak = false;
  g.sonraki = null;
  g.elde = null;
}

/** Yığına koy: nesne önce yığının üstüne süzülür, sonra yerine iner ve orada sabit kalır (kinematik). */
export function yigaKoy(id: string, x: number, z: number, y: number) {
  const g = govdeler.get(id);
  if (!g) return;
  g.hedef = { x, y: Math.max(TUTMA_Y, y + 0.6), z };
  g.sonraki = { x, y, z };
  g.elde = null;
  g.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  g.varincaBirak = false;
}

/**
 * Tutulan nesnenin hedef konumunu günceller (imleç/parmak/el hareketi). y yalnız VR'da elle tutarken verilir:
 * nesne elin yüksekliğini de izler (masaya değmeyecek kadar yukarıda, en çok ~40 cm üstünde).
 */
export function tasi(id: string, x: number, z: number, y?: number) {
  const g = govdeler.get(id);
  if (!g || !g.hedef) return;
  const yy = y === undefined ? TUTMA_Y : Math.min(2.8, Math.max(0.35, y));
  g.hedef = { x: sinirla(x, MASA_X), y: yy, z: sinirla(z, MASA_Z) };
}

/**
 * VR'da elle tutarken: nesne elin içinde, elin konumu ve dönüşüyle (6 serbestlik). Masa sınırı yok: çocuk nesneyi
 * yüzüne getirip evirip çevirebilir. Yalnız masanın içine giremez ve sınıfın dışına çıkamaz.
 */
export function eldeTasi(id: string, p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number; w: number }) {
  const g = govdeler.get(id);
  if (!g || !g.hedef) return;
  g.hedef = { x: sinirla(p.x, ODA), y: Math.min(ODA, Math.max(0.3, p.y)), z: sinirla(p.z, ODA) };
  g.elde = { x: q.x, y: q.y, z: q.z, w: q.w };
}

/** Elde taşımada sınır (birim): sınıfın içi. */
const ODA = 12;

/** Elden çıkarken hız sınırı (birim/sn): çocuk nesneyi fırlatabilir ama sınıfın öbür ucuna uçuramaz. */
const ATIS_EN = 9;

/**
 * Nesneyi bırakır. Kap verilirse önce kabın üstüne süzülür, sonra içine düşer. hiz verilirse (VR'da elin bırakma
 * anındaki hızı) nesne o hızla elden çıkar: atılır, yuvarlanır.
 */
export function birak(id: string, kapId: string | null, hiz?: { x: number; y: number; z: number }) {
  const g = govdeler.get(id);
  if (!g) return;
  const kap = kapId ? kaplar.get(kapId) : undefined;
  if (kap) {
    g.hedef = { x: kap.x, y: TUTMA_Y, z: kap.z };
    g.varincaBirak = true;
    g.elde = null;
    g.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    return;
  }
  serbestBirak(g, hiz);
}

function serbestBirak(g: Govde, hiz?: { x: number; y: number; z: number }) {
  g.hedef = null;
  g.varincaBirak = false;
  g.elde = null;
  g.rb.setBodyType(DINAMIK, true);
  let v = hiz ?? { x: 0, y: 0, z: 0 };
  const b = Math.hypot(v.x, v.y, v.z);
  if (b > ATIS_EN) v = { x: (v.x * ATIS_EN) / b, y: (v.y * ATIS_EN) / b, z: (v.z * ATIS_EN) / b };
  g.rb.setLinvel(v, true);
  g.rb.wakeUp();
}

/** Nesneyi başlangıç yerine geri koyar (yanlış kap veya masadan düşme). */
export function geriGonder(id: string) {
  const g = govdeler.get(id);
  if (!g) return;
  g.hedef = null;
  g.varincaBirak = false;
  g.sonraki = null;
  g.elde = null;
  g.rb.setBodyType(DINAMIK, true);
  g.rb.setTranslation({ x: g.baslangic.x, y: g.baslangic.y + 0.4, z: g.baslangic.z }, true);
  g.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  g.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  g.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/** Küçük bir sıçrama (doğru/yanlış seçimde görsel geri bildirim). */
/** İşletim sisteminde "hareketi azalt" açık mı? (Vestibüler hassasiyeti olan çocuklar için.) */
export const azHareket = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function zipla(id: string, hiz = 3.2) {
  const g = govdeler.get(id);
  if (!g || g.hedef) return;
  const m = g.rb.mass();
  // Hareketi azalt: küçük, dönmesiz bir sıçrama (geri bildirim yine görünür).
  const az = azHareket();
  g.rb.applyImpulse({ x: 0, y: m * hiz * (az ? 0.35 : 1), z: 0 }, true);
  if (!az) g.rb.applyTorqueImpulse({ x: 0, y: m * 0.15, z: 0 }, true);
}

/** Nesneye yatay mesafesi `yaricap` içinde olan en yakın kap. */
export function enYakinKap(id: string, yaricap: number): string | null {
  const g = govdeler.get(id);
  if (!g) return null;
  const p = g.hedef ?? g.rb.translation();
  let enIyi: string | null = null;
  let enIyiMesafe = yaricap;
  for (const [kapId, k] of kaplar) {
    const d = Math.hypot(p.x - k.x, p.z - k.z);
    if (d <= enIyiMesafe) {
      enIyi = kapId;
      enIyiMesafe = d;
    }
  }
  return enIyi;
}

export function kapIdleri(): string[] {
  return [...kaplar.keys()];
}

/** Her karede çağrılır: kinematik nesneleri hedefe yumuşakça taşır, düşenleri geri getirir. */
export function adim(dt: number) {
  const k = 1 - Math.exp(-dt * 14);
  for (const g of govdeler.values()) {
    const p = g.rb.translation();
    if (g.hedef && g.elde) {
      // Elde: eli neredeyse gecikmesiz izler (gerçek tutma hissi).
      const ke = 1 - Math.exp(-dt * 45);
      g.rb.setNextKinematicTranslation({
        x: p.x + (g.hedef.x - p.x) * ke,
        y: p.y + (g.hedef.y - p.y) * ke,
        z: p.z + (g.hedef.z - p.z) * ke,
      });
      g.rb.setNextKinematicRotation(g.elde);
    } else if (g.hedef) {
      // Kaldırılan nesne önce dikey yükselir, sonra yatay gider: alçaktan geçip
      // masadaki diğer nesnelere çarparak onları itmesin.
      const yukseliyor = g.hedef.y >= TUTMA_Y - 0.01 && p.y < TUTMA_Y - 0.3;
      const kxz = yukseliyor ? 0 : k;
      const yeni = {
        x: p.x + (g.hedef.x - p.x) * kxz,
        y: p.y + (g.hedef.y - p.y) * k,
        z: p.z + (g.hedef.z - p.z) * kxz,
      };
      g.rb.setNextKinematicTranslation(yeni);
      if (g.sonraki && Math.hypot(g.hedef.x - p.x, g.hedef.y - p.y, g.hedef.z - p.z) < 0.05) {
        g.hedef = g.sonraki;
        g.sonraki = null;
      }
      if (g.varincaBirak && Math.hypot(g.hedef.x - p.x, g.hedef.y - p.y, g.hedef.z - p.z) < 0.05) {
        serbestBirak(g);
      }
    } else if (p.y < -2 || (p.y < -0.25 && (Math.abs(p.x) > MASA_X + 0.6 || Math.abs(p.z) > MASA_Z + 0.6))) {
      // Masadan düştü (elle itilip yere ya da masanın dışına): başlangıç yerine döner.
      geriGonderGovde(g);
    }
  }
}

function geriGonderGovde(g: Govde) {
  for (const [id, x] of govdeler) if (x === g) geriGonder(id);
}

if (import.meta.env.DEV) (globalThis as unknown as { __fizik: unknown }).__fizik = { konumAl, donusAl };
