import * as THREE from 'three';

/**
 * Kumandada tuşlarla parmak bükme (saf hesap; birim testi: tests/kavrama.test.mjs).
 * Eklem matrisleri WebXR el eklemleri gibidir: -Z parmak ucuna, +Y elin sırtına doğru. Nesneye sarma: tutus.ts.
 */
export interface Parmak {
  zincir: number[];
  /** Eklem başına bükülme payı. */
  pay: number[];
  /** Kumandada hangi tuş büker. */
  tus: 'kavrama' | 'tetik' | 'basparmak';
}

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
