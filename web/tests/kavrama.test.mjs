// VR'da parmakların tutulan nesneye sarılması: sentetik düz parmak ve küre nesneyle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buk, temasBukumu, ACIK_EN } from '../.test/sahne/kavrama.js';

/** Düz parmak: kök (0,0,0) → uç (0,0,-0,09); eklemler WebXR gibi -Z boyunca, döndürmesiz. */
function parmak() {
  const ms = [0, -0.04, -0.07, -0.09].map((z) => new THREE.Matrix4().makeTranslation(0, 0, z));
  return { ms, p: { zincir: [0, 1, 2, 3], pay: [1, 1.1, 0.8], tus: 'kavrama' } };
}
const uc = (ms) => new THREE.Vector3().setFromMatrixPosition(ms[3]);

test('bükmek ucu avuca (-Y) götürür, kökü yerinde bırakır', () => {
  const { ms, p } = parmak();
  buk(ms, p.zincir, p.pay, 0.8);
  assert.ok(uc(ms).y < -0.03, `uç y=${uc(ms).y}`);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(ms[0]).toArray(), [0, 0, 0]);
  // Kemik boyları korunur.
  const a = new THREE.Vector3().setFromMatrixPosition(ms[1]);
  assert.ok(Math.abs(a.length() - 0.04) < 1e-6);
});

test('dıştaki nesne: parmak yüzeye değene kadar kapanır', () => {
  const { ms, p } = parmak();
  const merkez = new THREE.Vector3(0, -0.05, -0.05);
  const r = 0.03;
  const c = temasBukumu(ms, p, merkez, r);
  assert.ok(c !== null && c > 0);
  buk(ms, p.zincir, p.pay, c);
  assert.ok(Math.abs(uc(ms).distanceTo(merkez) - r) < 0.004, `uzaklık ${uc(ms).distanceTo(merkez)}`);
});

test('parmak nesnenin içindeyse yüzeye kadar açılır', () => {
  const { ms, p } = parmak();
  const merkez = new THREE.Vector3(0, -0.015, -0.085);
  const r = 0.03;
  const c = temasBukumu(ms, p, merkez, r);
  assert.ok(c !== null && c < 0 && c >= ACIK_EN);
  buk(ms, p.zincir, p.pay, c);
  assert.ok(uc(ms).distanceTo(merkez) >= r - 1e-3);
});

test('erişilemeyen nesne: bükülme yok', () => {
  const { ms, p } = parmak();
  assert.equal(temasBukumu(ms, p, new THREE.Vector3(0.5, 0, 0), 0.03), null);
});
