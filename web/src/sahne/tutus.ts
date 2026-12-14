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
  for (let s = 0; s < ADIM && kilit.some((x) => !x); s++) {
    const dene = acilar.map((a, j) => (kilit[j] ? a : Math.min(sinir[j], a + sinir[j] / ADIM)));
    const yeni = kur(dene).P;
    let deger = -1;
    for (let k = B - 1; k >= 0; k--) if (degiyor(yeni, k)) { deger = k; break; }
    if (deger >= 0) {
      // Bu adım değdirdi: geri al, değen en uçtaki kemiğe kadar kilitle, kalanlar kapanmaya devam etsin.
      for (let j = 0; j <= deger; j++) kilit[j] = true;
      continue;
    }
    for (let j = 0; j < B; j++) {
      acilar[j] = dene[j];
      if (acilar[j] >= sinir[j]) kilit[j] = true;
    }
    P = yeni;
  }
  const son = kur(acilar);
  return { donusler: son.donusler, noktalar: son.P };
}
