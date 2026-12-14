import * as THREE from 'three';
import { buk, type Parmak } from './kavrama';
import { iceGiriyor, parmagiKapat, type Nesne3, type TutusDurusu } from './tutus';
import { KUMANDA_ELI, kumandaBilekOfseti } from './vrEller';

/**
 * Çocuğun gerçek parmakları avatarın kendi elinde (ayrı el modeli yok: kol, bilek ve el tek parça).
 * 1. Eklemler: el takibinde gözlüğün 25 eklemi; kumandada avatarın kendi el düzeninden kurulan eklemler, kavrama/tetik/
 *    başparmakla bükülür.
 * 2. Aktarma: avatarın el kemiği bilekten parmak köklerine bakan yöne ve elin enine çevrilir; her parmak kemiği bir
 *    sonraki ekleme bakar. Uzunluklar avatarın kalır (çocuğun eli ile avatar eli birkaç mm farklı olabilir).
 * 3. Nesne tutulurken parmaklar avatarın elinde, nesnenin gerçek biçimine boğum boğum sarılır (tutus.ts); nesne
 *    avuca oturur (avucCercevesi).
 * Eklemler sahne (dünya) biriminde tutulur.
 */
export const JOINTS = [
  'wrist',
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-metacarpal',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-metacarpal',
  'middle-finger-phalanx-proximal',
  'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal',
  'middle-finger-tip',
  'ring-finger-metacarpal',
  'ring-finger-phalanx-proximal',
  'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal',
  'ring-finger-tip',
  'pinky-finger-metacarpal',
  'pinky-finger-phalanx-proximal',
  'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal',
  'pinky-finger-tip',
] as const;

/** Avatar parmağı → eklem sırası (kök, orta, uç, parmak ucu). Başparmakta kök = metacarpal. */
const PARMAK_EKLEM: Record<string, number[]> = {
  thumb: [1, 2, 3, 4],
  index: [6, 7, 8, 9],
  middle: [11, 12, 13, 14],
  ring: [16, 17, 18, 19],
  pinky: [21, 22, 23, 24],
};
const BILEK = 0;
const ORTA_KOK = 11;
const ISARET_KOK = 6;
const SERCE_KOK = 21;

const PARMAKLAR: Parmak[] = [
  { zincir: [6, 7, 8, 9], pay: [1, 1.1, 0.8], tus: 'tetik' },
  { zincir: [11, 12, 13, 14], pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: [16, 17, 18, 19], pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: [21, 22, 23, 24], pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: [2, 3, 4], pay: [0.7, 0.9], tus: 'basparmak' },
];

export type Taraf = 'l' | 'r';
export type Tuslar = Record<Parmak['tus'], number>;

/** Bilekten parmak köküne (z) ve elin enine (işaret − serçe) göre çerçeve. */
function cerceve(d: THREE.Vector3, en: THREE.Vector3, out: THREE.Quaternion) {
  const z = d.clone().normalize();
  const x = en.clone().addScaledVector(z, -en.dot(z)).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export interface ElBaglama {
  /** Dünya el dönüşü = cerceve(eklemler) · duzelt. */
  duzelt: THREE.Quaternion;
  /** Kumandada eklemler: bilek çerçevesine göre (m, çocuk ölçeğinde). */
  kumanda: THREE.Matrix4[];
}

/**
 * Avatarın bağlama duruşundan (model uzayı) el bilgisi. olcek: model metresinden çocuğun metresine.
 * Bilek çerçevesi WebXR gibidir: -Z parmaklara, +Y elin sırtına.
 */
export function elBaglamasi(k: Record<string, THREE.Bone>, t: Taraf, olcek: number): ElBaglama {
  const dk = (ad: string) => k[`${ad}_${t}`].matrixWorld;
  const p = (ad: string) => new THREE.Vector3().setFromMatrixPosition(dk(ad));
  const el = p('hand');
  const d = p('middle_01').sub(el);
  const en = p('index_01').sub(p('pinky_01'));
  const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(dk('hand')));
  const duzelt = cerceve(d, en, new THREE.Quaternion()).invert().multiply(handQ);

  // Bilek çerçevesi: sol el avuç aşağıyken işaret sağda (en × ileri = yukarı); sağ elde tersi.
  const z = d.clone().normalize().negate();
  const sirt = (t === 'l' ? new THREE.Vector3().crossVectors(en, d) : new THREE.Vector3().crossVectors(d, en)).normalize();
  const x = new THREE.Vector3().crossVectors(sirt, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  const bilek = new THREE.Matrix4().makeBasis(x, y, z).setPosition(el);
  const bilekTers = bilek.clone().invert();
  const kumanda = JOINTS.map(() => bilek.clone());
  for (const [ad, ekl] of Object.entries(PARMAK_EKLEM)) {
    const adlar = [`${ad}_01`, `${ad}_02`, `${ad}_03`, `${ad}_04_leaf`];
    for (let i = 0; i < 4; i++) {
      const bu = p(adlar[i]);
      const sonraki = i < 3 ? p(adlar[i + 1]) : bu.clone().add(bu.clone().sub(p(adlar[i - 1])));
      const zi = bu.clone().sub(sonraki).normalize(); // -Z parmak ucuna
      const xi = new THREE.Vector3().crossVectors(y, zi).normalize();
      const yi = new THREE.Vector3().crossVectors(zi, xi);
      kumanda[ekl[i]] = new THREE.Matrix4().makeBasis(xi, yi, zi).setPosition(bu);
    }
  }
  for (const m of kumanda) {
    m.premultiply(bilekTers);
    m.elements[12] *= olcek;
    m.elements[13] *= olcek;
    m.elements[14] *= olcek;
  }
  return { duzelt, kumanda };
}

const _tampon = new Float32Array(JOINTS.length * 16);
const _w = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

/**
 * Bir elin eklemlerini (sahne biriminde) doldurur; okunamazsa false. koken: başlangıç noktasının dünya matrisi.
 * Kumandada tuşlar (yumuşatılmış, 0–1) parmakları büker.
 */
export function eklemleriOku(
  kaynak: XRInputSource,
  kare: XRFrame,
  uzay: XRReferenceSpace,
  koken: THREE.Matrix4,
  baglama: ElBaglama,
  tuslar: Tuslar,
  dt: number,
  out: THREE.Matrix4[],
): boolean {
  if (kaynak.hand) {
    if (!kare.fillPoses) return false;
    const uzaylar = JOINTS.map((j) => kaynak.hand!.get(j)!);
    if (!kare.fillPoses(uzaylar, uzay, _tampon)) return false;
    for (let i = 0; i < out.length; i++) out[i].fromArray(_tampon, i * 16).premultiply(koken);
    return true;
  }
  if (!kaynak.gripSpace) return false;
  const tutma = kare.getPose(kaynak.gripSpace, uzay);
  const isin = kare.getPose(kaynak.targetRaySpace, uzay);
  if (!tutma || !isin) return false;
  // Bilek: ışın çerçevesinde parmaklar ileri-aşağı, elin sırtı dışa (vrEller ile aynı yer).
  const taraf = kaynak.handedness === 'left' ? 'left' : 'right';
  const o = isin.transform.orientation;
  _q.set(o.x, o.y, o.z, o.w);
  const z = KUMANDA_ELI.arka.clone().applyQuaternion(_q);
  const y = new THREE.Vector3(taraf === 'right' ? 1 : -1, 0, 0).applyQuaternion(_q);
  const x = new THREE.Vector3().crossVectors(y, z);
  const tp = tutma.transform.position;
  const yer = kumandaBilekOfseti(taraf, _v).applyQuaternion(_q).add(new THREE.Vector3(tp.x, tp.y, tp.z));
  _w.makeBasis(x, y, z).setPosition(yer).premultiply(koken);
  for (let i = 0; i < out.length; i++) out[i].multiplyMatrices(_w, baglama.kumanda[i]);
  const b = kaynak.gamepad?.buttons ?? [];
  const hedef = {
    tetik: b[0]?.value ?? 0,
    kavrama: b[1]?.value ?? 0,
    basparmak: b[3]?.touched || b[4]?.touched || b[5]?.touched ? 1 : 0,
  };
  const k = Math.min(1, dt * 18);
  tuslar.tetik += (hedef.tetik - tuslar.tetik) * k;
  tuslar.kavrama += (hedef.kavrama - tuslar.kavrama) * k;
  tuslar.basparmak += (hedef.basparmak - tuslar.basparmak) * k;
  return true;
}

/** Kumandada tuşlara göre parmakları bük (eklem uzayında, aktarmadan önce). */
export function tuslariUygula(ms: THREE.Matrix4[], tuslar: Tuslar) {
  for (const p of PARMAKLAR) {
    const c = tuslar[p.tus] * (p.tus === 'basparmak' ? 0.6 : 1.3);
    if (c !== 0) buk(ms, p.zincir, p.pay, c);
  }
}

/** Kemiğin +Y ekseni dünyada verilen yöne baksın (en kısa dönüşle; dönme açısı ebeveynden gelir). */
function yoneBak(kemik: THREE.Object3D, yon: THREE.Vector3) {
  if (yon.lengthSq() < 1e-10) return;
  kemik.updateWorldMatrix(true, false);
  const simdi = new THREE.Vector3(0, 1, 0).transformDirection(kemik.matrixWorld);
  const ek = new THREE.Quaternion().setFromUnitVectors(simdi, yon.clone().normalize());
  const dq = kemik.getWorldQuaternion(new THREE.Quaternion());
  const ebeveyn = kemik.parent!.getWorldQuaternion(new THREE.Quaternion());
  kemik.quaternion.copy(ebeveyn.invert().multiply(ek.multiply(dq)));
  kemik.updateWorldMatrix(false, false);
}

const _p = Array.from({ length: JOINTS.length }, () => new THREE.Vector3());

/** Eklemleri avatarın eline aktar. */
export function avatarEline(k: Record<string, THREE.Bone>, t: Taraf, ms: THREE.Matrix4[], baglama: ElBaglama) {
  for (let i = 0; i < ms.length; i++) _p[i].setFromMatrixPosition(ms[i]);
  const el = k[`hand_${t}`];
  const d = _p[ORTA_KOK].clone().sub(_p[BILEK]);
  const en = _p[ISARET_KOK].clone().sub(_p[SERCE_KOK]);
  const dunya = cerceve(d, en, new THREE.Quaternion()).multiply(baglama.duzelt);
  el.updateWorldMatrix(true, false);
  const ebeveyn = el.parent!.getWorldQuaternion(new THREE.Quaternion());
  el.quaternion.copy(ebeveyn.invert().multiply(dunya));
  el.updateWorldMatrix(false, false);
  for (const [ad, e] of Object.entries(PARMAK_EKLEM)) {
    for (let i = 0; i < 3; i++) yoneBak(k[`${ad}_0${i + 1}_${t}`], _p[e[i + 1]].clone().sub(_p[e[i]]));
  }
}

/** Avuç: yüzeyindeki nokta, avuçtan dışarı normal ve çerçeve (y = normal, z = bilekten parmaklara). */
export interface AvucCercevesi {
  nokta: THREE.Vector3;
  normal: THREE.Vector3;
  q: THREE.Quaternion;
}
/** Avucun kemik çizgisinden yüzeyine kalınlık (model metresi). */
const AVUC_KALINLIK = 0.02;

const _dp = (k: Record<string, THREE.Bone>, ad: string, v: THREE.Vector3) => v.setFromMatrixPosition(k[ad].matrixWorld);

/** Avatar elinin avucu (dünya). s: model metresinden sahne birimine. */
export function avucCercevesi(k: Record<string, THREE.Bone>, t: Taraf, s: number, out: AvucCercevesi) {
  const el = _dp(k, `hand_${t}`, new THREE.Vector3());
  const d = _dp(k, `middle_01_${t}`, new THREE.Vector3()).sub(el);
  const en = _dp(k, `index_01_${t}`, new THREE.Vector3()).sub(_dp(k, `pinky_01_${t}`, new THREE.Vector3()));
  // Elin sırtı (sol elde en × d, sağda d × en); avuç tersi.
  const sirt = t === 'l' ? new THREE.Vector3().crossVectors(en, d) : new THREE.Vector3().crossVectors(d, en);
  out.normal.copy(sirt).normalize().negate();
  out.nokta.copy(el).addScaledVector(d, 0.6).addScaledVector(out.normal, AVUC_KALINLIK * s);
  const z = d.clone().addScaledVector(out.normal, -d.dot(out.normal)).normalize();
  const x = new THREE.Vector3().crossVectors(out.normal, z);
  out.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, out.normal, z));
  return out;
}

/** Parmak yarıçapı (model metresi). */
const PARMAK_KALINLIK = 0.009;
/** Yana açılma çarpanı: işaret başparmağa doğru, orta düz, yüzük ve serçe öbür yana. */
const ACILMA: Record<string, number> = { index: 1, middle: 0, ring: -0.8, pinky: -1.6 };

/** Bir elin parmak kemikleri (her parmakta kök, orta, uç): geçiş için yerel dönüşleri saklanır. */
export function parmakKemikleri(k: Record<string, THREE.Bone>, t: Taraf): THREE.Bone[] {
  return Object.keys(PARMAK_EKLEM).flatMap((ad) => [1, 2, 3].map((i) => k[`${ad}_0${i}_${t}`]));
}

/**
 * Tutulan nesneye sar (oyunlardaki tutuş duruşu + yüzeye oturtma, parmak başına serbestlik):
 * - Parmak düz duruştan başlar, duruşun açılmasıyla yana yayılır, boğum boğum duruşun açılarına kadar kapanır;
 *   nesneye daha önce değen kemikte durur. Avucun normali bükülme yönünü verir; başparmak nesneye doğru kapanır.
 * - Nesneye değen parmak KİLİTLİ: tutuş duruşunda kalır, nesneyi sarar.
 * - Değmeyen parmak SERBEST: gerçek parmağı (izlenen dönüşleri) izler; gerçek parmak nesnenin içine girecek
 *   kadar kapanırsa SINIRLI: açık duruştan gerçek duruşa doğru, nesneye değmeden gidebildiği yere kadar gider.
 * temel: bağlama dönüşleri, izlenen: kemiklerin gerçek elden gelen yerel dönüşleri (parmakKemikleri sırasıyla).
 * Döndürdüğü: parmak başına serbest mi (parmakKemikleri sırasıyla, her parmak üç kemik).
 */
export function parmaklariSar(
  k: Record<string, THREE.Bone>,
  t: Taraf,
  temel: Map<THREE.Bone, THREE.Quaternion>,
  n: Nesne3,
  avuc: AvucCercevesi,
  s: number,
  durus: TutusDurusu,
  izlenen: THREE.Quaternion[],
): boolean[] {
  const serbest: boolean[] = [];
  const yan = _dp(k, `index_01_${t}`, new THREE.Vector3()).sub(_dp(k, `pinky_01_${t}`, new THREE.Vector3())).normalize();
  Object.keys(PARMAK_EKLEM).forEach((ad, pi) => {
    const kemik = [1, 2, 3].map((i) => k[`${ad}_0${i}_${t}`]);
    for (const b of kemik) b.quaternion.copy(temel.get(b)!);
    kemik[0].updateWorldMatrix(false, true);
    const basparmak = ad === 'thumb';
    const nokta = () => [...kemik, k[`${ad}_04_leaf_${t}`]].map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
    // Yana açılma: kök kemik avuç düzleminde döner (ucu yan yönüne doğru).
    const f = ACILMA[ad] ?? 0;
    if (!basparmak && f !== 0 && durus.acilma > 0) {
      const P0 = nokta();
      const d = P0[1].clone().sub(P0[0]);
      const eks = new THREE.Vector3().crossVectors(d, yan).normalize().multiplyScalar(Math.sign(f));
      const dq = new THREE.Quaternion().setFromAxisAngle(eks, Math.abs(f) * durus.acilma);
      const dunya = kemik[0].getWorldQuaternion(new THREE.Quaternion()).premultiply(dq);
      kemik[0].quaternion.copy(kemik[0].parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(dunya));
      kemik[0].updateWorldMatrix(false, true);
    }
    const noktalar = nokta();
    const eksen = basparmak
      ? null
      : new THREE.Vector3().crossVectors(noktalar[1].clone().sub(noktalar[0]), avuc.normal).normalize();
    const kalinlik = PARMAK_KALINLIK * s;
    const c = parmagiKapat(noktalar, eksen, basparmak ? durus.basparmak : durus.parmak, n, kalinlik);
    if (!c.degdi) {
      // Serbest ya da sınırlı: gerçek parmak; nesneye girerse açık duruştan ona doğru, değmeden gidebildiği yere.
      const gercek = izlenen.slice(pi * 3, pi * 3 + 3);
      const kur = (oran: number) => {
        kemik.forEach((b, j) => b.quaternion.copy(temel.get(b)!).slerp(gercek[j], oran));
        kemik[0].updateWorldMatrix(false, true);
        return nokta();
      };
      if (iceGiriyor(kur(1), n, kalinlik)) {
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 8; i++) {
          const o = (lo + hi) / 2;
          if (iceGiriyor(kur(o), n, kalinlik)) hi = o;
          else lo = o;
        }
        kur(lo);
      }
      serbest.push(true);
      return;
    }
    serbest.push(false);
    // Dünyada: kemik j'nin yeni dönüşü = (q_j · … · q_0) · eski dönüşü. Yerele ebeveynin yeni dönüşüyle çevrilir.
    const birikim = new THREE.Quaternion();
    let ebeveyn = kemik[0].parent!.getWorldQuaternion(new THREE.Quaternion());
    const eski = kemik.map((b) => b.getWorldQuaternion(new THREE.Quaternion()));
    for (let j = 0; j < 3; j++) {
      birikim.premultiply(c.donusler[j]);
      const yeni = birikim.clone().multiply(eski[j]);
      kemik[j].quaternion.copy(ebeveyn.clone().invert().multiply(yeni));
      ebeveyn = yeni;
    }
    kemik[0].updateWorldMatrix(false, true);
  });
  return serbest;
}
