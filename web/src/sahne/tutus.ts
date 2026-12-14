import * as THREE from 'three';

/**
 * İnsan tutuşu (saf hesap; birim testi: tests/tutus.test.mjs).
 * - Nesne gerçek biçimiyle (fizik gövdesiyle aynı) tanımlanır: küre, kutu, silindir. Uzaklık: işaretli uzaklık
 *   fonksiyonu (içeride eksi).
 * - Nesne avuca oturur: merkezi, avuç yüzeyinden nesnenin o yöndeki yarı kalınlığı kadar dışarıda.
 * - Parmak boğum boğum kapanır (gerçek elde olduğu gibi): önce kök boğum, parmağın herhangi bir yeri (kalınlığıyla)
 *   nesneye değene kadar; sonra orta, en son uç boğum. Böylece parmak nesnenin biçimine sarılır. Hiç değmeyen
 *   boğum sınırına kadar kapanır (boşta kalan parmaklar yumruk gibi kıvrılır).
 */
export type Bicim =
  | { tur: 'kure'; r: number }
  | { tur: 'kutu'; yari: THREE.Vector3; ofset: THREE.Vector3 }
  | { tur: 'silindir'; r: number; h: number };

/** Nesne yerel uzayında işaretli uzaklık. */
export function sdf(b: Bicim, p: THREE.Vector3): number {
  if (b.tur === 'kure') return p.length() - b.r;
  if (b.tur === 'kutu') {
    const qx = Math.abs(p.x - b.ofset.x) - b.yari.x;
    const qy = Math.abs(p.y - b.ofset.y) - b.yari.y;
    const qz = Math.abs(p.z - b.ofset.z) - b.yari.z;
    const dis = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    return dis + Math.min(Math.max(qx, qy, qz), 0);
  }
  const dx = Math.hypot(p.x, p.z) - b.r;
  const dy = Math.abs(p.y) - b.h;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}

/** Merkezden verilen (yerel, birim) yöndeki yüzeye uzaklık (destek fonksiyonu). */
export function destek(b: Bicim, yon: THREE.Vector3): number {
  if (b.tur === 'kure') return b.r;
  if (b.tur === 'kutu') {
    return Math.abs(yon.x) * b.yari.x + Math.abs(yon.y) * b.yari.y + Math.abs(yon.z) * b.yari.z + b.ofset.dot(yon);
  }
  return b.r * Math.hypot(yon.x, yon.z) + b.h * Math.abs(yon.y);
}

/** Dünyadaki nesne: biçim, konum ve dönüş. */
export interface Nesne3 {
  bicim: Bicim;
  konum: THREE.Vector3;
  donus: THREE.Quaternion;
}

const _ters = new THREE.Quaternion();
const _y = new THREE.Vector3();
export function dunyaUzakligi(n: Nesne3, p: THREE.Vector3): number {
  _ters.copy(n.donus).invert();
  return sdf(n.bicim, _y.copy(p).sub(n.konum).applyQuaternion(_ters));
}

/**
 * Avuca oturtma: nesnenin merkezi. avuc: avuç yüzeyindeki nokta, normal: avuçtan dışarı (birim).
 * Nesne mevcut dönüşüyle oturur; yalnız yeri değişir.
 */
export function avucaOturt(n: Nesne3, avuc: THREE.Vector3, normal: THREE.Vector3): THREE.Vector3 {
  const yerelYon = normal.clone().negate().applyQuaternion(n.donus.clone().invert());
  return avuc.clone().addScaledVector(normal, destek(n.bicim, yerelYon));
}

export interface ParmakCozumu {
  /** Her boğumun dönüşü (uygulama sırasıyla; dünya uzayında, boğum noktası çevresinde). */
  donusler: THREE.Quaternion[];
  /** Kapanmış parmağın noktaları (boğumlar ve uç). */
  noktalar: THREE.Vector3[];
  /** Parmak nesneye değdi mi (değmediyse duruş sınırında boşta kaldı). */
  degdi: boolean;
}

/** Parmak (boğum noktaları) nesnenin içine giriyor mu (kalınlığıyla, pay oranında). */
export function iceGiriyor(P: THREE.Vector3[], n: Nesne3, kalinlik: number): boolean {
  const p = new THREE.Vector3();
  for (let k = 0; k < P.length - 1; k++) {
    for (const t of [0.2, 0.5, 0.8, 1]) if (dunyaUzakligi(n, p.lerpVectors(P[k], P[k + 1], t)) < kalinlik * 0.7) return true;
  }
  return false;
}

const ORNEK = [0, 0.34, 0.67, 1];
/** Nesneden kurtulmak için boğumun en çok açılabileceği açı (rad, eksi = geri). */
const ACIK_EN = -0.4;
const ADIM = 48;

/**
 * Parmağı kapat (gerçek el gibi boğumlar birlikte). noktalar: açık parmağın boğumları ve ucu (dünya). eksen:
 * bükülme ekseni (verilmezse her boğumda açık duruşta nesneye doğru seçilir: başparmak). sinir: boğum başına en
 * büyük açı. kalinlik: parmak yarıçapı.
 * Bütün boğumlar sınırlarıyla orantılı adımlarla birlikte kapanır; bir parmak kemiği nesneye değince o kemiği
 * taşıyan boğumlar (kökten o kemiğe kadar) durur, uçtakiler kapanmaya devam eder. Böylece parmak sarılır.
 */
export function parmagiKapat(
  noktalar: THREE.Vector3[],
  eksen: THREE.Vector3 | null,
  sinir: number[],
  n: Nesne3,
  kalinlik: number,
): ParmakCozumu {
  const B = noktalar.length - 1; // boğum sayısı
  const eksenler = Array.from({ length: B }, (_, j) =>
    eksen
      ? eksen.clone()
      : new THREE.Vector3().crossVectors(noktalar[j + 1].clone().sub(noktalar[j]), n.konum.clone().sub(noktalar[j])).normalize(),
  );
  const acilar = new Array<number>(B).fill(0);
  const kilit = new Array<boolean>(B).fill(false);
  const p = new THREE.Vector3();
  /** Açılardan parmak: boğumlar sırayla, her biri kendinden sonrakileri döndürür (eksenler de birlikte döner). */
  const kur = (a: number[]) => {
    const P = noktalar.map((v) => v.clone());
    const E = eksenler.map((v) => v.clone());
    const donusler: THREE.Quaternion[] = [];
    for (let j = 0; j < B; j++) {
      const q = new THREE.Quaternion();
      if (E[j].lengthSq() > 0.5 && a[j] !== 0) q.setFromAxisAngle(E[j], a[j]);
      for (let i = j + 1; i <= B; i++) P[i].sub(P[j]).applyQuaternion(q).add(P[j]);
      for (let i = j + 1; i < B; i++) E[i].applyQuaternion(q);
      donusler.push(q);
    }
    return { P, donusler };
  };
  /** Kemik k (P[k] → P[k+1]) nesneye değiyor mu (kalınlığıyla)? */
  const degiyor = (P: THREE.Vector3[], k: number) => {
    for (const t of ORNEK) if (dunyaUzakligi(n, p.lerpVectors(P[k], P[k + 1], t)) < kalinlik) return true;
    return false;
  };
  /** En uçtaki değen kemik (yoksa -1). */
  const degen = (Q: THREE.Vector3[]) => {
    for (let k = B - 1; k >= 0; k--) if (degiyor(Q, k)) return k;
    return -1;
  };
  // Açık duruşta nesneye değiyorsa (çoğunlukla başparmak: nesne avuca otururken yanına yaslanır) parmak önce biraz
  // açılır, sonra boğumları yüzeyi izleyerek kapanır; açılamıyorsa değen boğumlar düz kalır.
  let { P } = kur(acilar);
  for (let s = 0; s < 12 && degen(P) >= 0; s++) {
    const d = degen(P);
    for (let j = 0; j <= d; j++) acilar[j] = Math.max(ACIK_EN, acilar[j] - 0.04);
    P = kur(acilar).P;
  }
  const kalan = degen(P);
  for (let j = 0; j <= kalan; j++) kilit[j] = true;
  let degdi = kalan >= 0;
  for (let s = 0; s < ADIM && kilit.some((x) => !x); s++) {
    const dene = acilar.map((a, j) => (kilit[j] ? a : Math.min(sinir[j], a + sinir[j] / ADIM)));
    const yeni = kur(dene).P;
    let deger = -1;
    for (let k = B - 1; k >= 0; k--) if (degiyor(yeni, k)) { deger = k; break; }
    if (deger >= 0) {
      // Bu adım değdirdi: geri al, değen en uçtaki kemiğe kadar kilitle, kalanlar kapanmaya devam etsin.
      for (let j = 0; j <= deger; j++) kilit[j] = true;
      degdi = true;
      continue;
    }
    for (let j = 0; j < B; j++) {
      acilar[j] = dene[j];
      if (acilar[j] >= sinir[j]) kilit[j] = true;
    }
    P = yeni;
  }
  const son = kur(acilar);
  return { donusler: son.donusler, noktalar: son.P, degdi };
}

/**
 * Tutuş duruşu (oyunlardaki "grab pose"): nesnenin biçimine göre elin önceden ayarlanmış duruşu. Parmaklar bu
 * duruşa kadar kapanır; nesneye daha önce değerse orada durur (yüzeye oturur). Böylece nesneye erişemeyen parmak
 * da yumruk değil, o tutuşa yakışan doğal bir kıvrımda kalır.
 */
export interface TutusDurusu {
  ad: 'kure' | 'uzun' | 'kutu' | 'yassi';
  /** Parmak boğumlarının (kök, orta, uç) en çok bükülmesi (rad). */
  parmak: [number, number, number];
  /** Başparmak boğumlarının en çok bükülmesi (rad). */
  basparmak: [number, number, number];
  /** Parmakların yana açılması (rad): işaret başparmağa doğru, yüzük ve serçe öbür yana. */
  acilma: number;
}

const DURUSLAR: Record<TutusDurusu['ad'], TutusDurusu> = {
  // Top, elma: parmaklar aralı, kubbe gibi sarar.
  kure: { ad: 'kure', parmak: [1.05, 1.15, 0.85], basparmak: [0.7, 0.7, 0.8], acilma: 0.13 },
  // Muz, kalem: avucun içinden geçer, parmaklar bitişik ve tam kapanır.
  uzun: { ad: 'uzun', parmak: [1.5, 1.65, 1.1], basparmak: [0.8, 0.9, 1.0], acilma: 0.0 },
  // Küp: parmaklar yüze yaslanır, uçlar kenarı kavrar.
  kutu: { ad: 'kutu', parmak: [1.25, 1.4, 0.95], basparmak: [0.7, 0.8, 0.9], acilma: 0.05 },
  // Levha (kare, üçgen, daire): avuç yüzde, parmaklar kenardan aşağı kıvrılır.
  yassi: { ad: 'yassi', parmak: [1.1, 1.55, 1.05], basparmak: [0.55, 0.7, 0.9], acilma: 0.07 },
};

/** Biçimin yarı boyları (yerel x, y, z). */
function yariBoylar(b: Bicim): [number, number, number] {
  if (b.tur === 'kure') return [b.r, b.r, b.r];
  if (b.tur === 'kutu') return [b.yari.x, b.yari.y, b.yari.z];
  return [b.r, b.h, b.r];
}

/** Biçime uyan tutuş duruşu. */
export function tutusDurusu(b: Bicim): TutusDurusu {
  if (b.tur === 'kure') return DURUSLAR.kure;
  const y = [...yariBoylar(b)].sort((a, c) => a - c);
  if (y[2] > 1.6 * y[1]) return DURUSLAR.uzun;
  if (y[0] < 0.6 * y[1]) return DURUSLAR.yassi;
  return DURUSLAR.kutu;
}

/**
 * Nesneyi ele doğal hizaya döndür (oyunlarda "snap"): uzun nesne avucun içinden enine geçer, levha yüzüyle
 * avuca yatar, küp bir yüzüyle avuca oturur. Küre döndürülmez. Nesne o anki duruşuna en yakın hizaya döner (en
 * küçük dönüş). avucQ: avuç çerçevesi (x enine, y avuçtan dışarı, z parmaklara).
 */
export function eleHizala(b: Bicim, nesneQ: THREE.Quaternion, avucQ: THREE.Quaternion): THREE.Quaternion {
  if (b.tur === 'kure') return nesneQ.clone();
  const P = [0, 1, 2].map((i) => new THREE.Vector3().setComponent(i, 1).applyQuaternion(avucQ));
  const W = [0, 1, 2].map((i) => new THREE.Vector3().setComponent(i, 1).applyQuaternion(nesneQ));
  const y = yariBoylar(b);
  const sira = [0, 1, 2].sort((a, c) => y[a] - y[c]); // kısa → uzun
  const durus = tutusDurusu(b).ad;
  // Birinci eşleme: hangi yerel eksen hangi avuç eksenine.
  let a: number;
  let pa: number;
  if (durus === 'uzun') [a, pa] = [sira[2], 0];
  else if (durus === 'yassi') [a, pa] = [sira[0], 1];
  else {
    a = [0, 1, 2].reduce((en, i) => (Math.abs(W[i].dot(P[1])) > Math.abs(W[en].dot(P[1])) ? i : en), 0);
    pa = 1;
  }
  const hedefA = P[pa].clone().multiplyScalar(Math.sign(W[a].dot(P[pa])) || 1);
  // İkinci eşleme: kalan eksenlerden ikinci avuç eksenine en yakın olanı.
  const pb = pa === 0 ? 2 : pa === 1 ? 2 : 0;
  const kalan = [0, 1, 2].filter((i) => i !== a);
  const bEks = kalan.reduce((en, i) => (Math.abs(W[i].dot(P[pb])) > Math.abs(W[en].dot(P[pb])) ? i : en), kalan[0]);
  const hedefB = P[pb].clone().multiplyScalar(Math.sign(W[bEks].dot(P[pb])) || 1);
  const c = 3 - a - bEks;
  // Sağ el kuralı: (a, b, c) döngüsel sıradaysa c = a × b, değilse b × a.
  const dongusel = (bEks - a + 3) % 3 === 1;
  const hedefC = dongusel ? new THREE.Vector3().crossVectors(hedefA, hedefB) : new THREE.Vector3().crossVectors(hedefB, hedefA);
  const sut: THREE.Vector3[] = [];
  sut[a] = hedefA;
  sut[bEks] = hedefB;
  sut[c] = hedefC;
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(sut[0], sut[1], sut[2]));
}
