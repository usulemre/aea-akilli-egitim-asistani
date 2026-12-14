import * as THREE from 'three';

/**
 * Parmakların tutulan nesneye sarılması (saf hesap; birim testi: tests/kavrama.test.mjs).
 * Eklem matrisleri WebXR el eklemleri gibidir: -Z parmak ucuna, +Y elin sırtına doğru. Nesne küre sayılır.
 */
export interface Parmak {
  zincir: number[];
  /** Eklem başına bükülme payı. */
  pay: number[];
  /** Kumandada hangi tuş büker. */
  tus: 'kavrama' | 'tetik' | 'basparmak';
}
export const ACIK_EN = -0.35;
export const KAPALI_EN = 1.6;

const _p = new THREE.Vector3();
const _x = new THREE.Vector3();
const _t = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _g = new THREE.Matrix4();

/** Zinciri c kadar avuca doğru bük (matrisler yerinde değişir). */
export function buk(ms: THREE.Matrix4[], zin: number[], pay: number[], c: number) {
  for (let j = 0; j < zin.length - 1; j++) {
    const m = ms[zin[j]];
    _p.setFromMatrixPosition(m);
    _x.setFromMatrixColumn(m, 0).normalize();
    // Avuca bükmek = eklemin +X ekseni çevresinde eksi dönüş (-Z ucu -Y'ye, avuca doğru gider).
    _r.makeRotationAxis(_x, -c * pay[j]);
    _t.makeTranslation(_p.x, _p.y, _p.z).multiply(_r).multiply(_g.makeTranslation(-_p.x, -_p.y, -_p.z));
    for (let i = j; i < zin.length; i++) ms[zin[i]].premultiply(_t);
  }
}

const _yedek = Array.from({ length: 32 }, () => new THREE.Matrix4());
/** Parmak ucu kürenin (merkez, r) yüzeyine değecek bükülmeyi bul; değemiyorsa null. */
export function temasBukumu(ms: THREE.Matrix4[], p: Parmak, merkez: THREE.Vector3, r: number): number | null {
  const uc = p.zincir[p.zincir.length - 1];
  const f = (c: number) => {
    for (const i of p.zincir) _yedek[i].copy(ms[i]);
    buk(_yedek, p.zincir, p.pay, c);
    return _p.setFromMatrixPosition(_yedek[uc]).distanceTo(merkez) - r;
  };
  if (f(0) < 0) {
    // Parmak nesnenin içinde: yüzeye kadar aç.
    let a = ACIK_EN;
    let b = 0;
    if (f(a) < 0) return a;
    for (let k = 0; k < 10; k++) {
      const o = (a + b) / 2;
      if (f(o) < 0) b = o;
      else a = o;
    }
    return a;
  }
  // Dışında: yüzeye değene kadar kapat (en yakın temas).
  const ADIM = 12;
  let onceki = 0;
  for (let s = 1; s <= ADIM; s++) {
    const c = (KAPALI_EN * s) / ADIM;
    if (f(c) < 0) {
      let a = onceki;
      let b = c;
      for (let k = 0; k < 8; k++) {
        const o = (a + b) / 2;
        if (f(o) < 0) b = o;
        else a = o;
      }
      return b;
    }
    onceki = c;
  }
  return null;
}
