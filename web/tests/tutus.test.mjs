// İnsan tutuşu: biçim uzaklıkları, avuca oturtma, parmağın boğum boğum nesneye sarılması (sentetik el ve nesneler).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { sdf, destek, avucaOturt, parmagiKapat, dunyaUzakligi } from '../.test/sahne/tutus.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const kure = (r) => ({ tur: 'kure', r });
const kutu = (x, y, z) => ({ tur: 'kutu', yari: V(x, y, z), ofset: V(0, 0, 0) });
const yakin = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test('biçim uzaklıkları: küre, kutu, silindir', () => {
  yakin(sdf(kure(1), V(2, 0, 0)), 1);
  yakin(sdf(kure(1), V(0, 0, 0)), -1);
  yakin(sdf(kutu(1, 2, 3), V(0, 5, 0)), 3);
  yakin(sdf(kutu(1, 1, 1), V(2, 2, 1)), Math.SQRT2);
  yakin(sdf({ tur: 'silindir', r: 1, h: 0.5 }, V(0, 1, 0)), 0.5);
  yakin(sdf({ tur: 'silindir', r: 1, h: 0.5 }, V(3, 0, 0)), 2);
});

test('destek: küpün köşegen yöndeki yarı kalınlığı', () => {
  const y = V(1, 1, 0).normalize();
  yakin(destek(kutu(1, 1, 1), y), Math.SQRT2);
});

test('avuca oturtma: nesnenin yüzeyi avuca değer', () => {
  const n = { bicim: kure(0.04), konum: V(1, 1, 1), donus: new THREE.Quaternion() };
  const m = avucaOturt(n, V(0, 0, 0), V(0, -1, 0));
  assert.deepEqual(m.toArray().map((v) => +v.toFixed(6)), [0, -0.04, 0]);
  // Döndürülmüş küp avuca yüzüyle değil köşesiyle yaslanırsa daha uzakta oturur.
  const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 4);
  const k = avucaOturt({ bicim: kutu(0.03, 0.03, 0.03), konum: V(), donus: q }, V(0, 0, 0), V(0, -1, 0));
  yakin(k.y, -0.03 * Math.SQRT2, 1e-6);
});

/** Avuç aşağı bakan düz parmak (+Z boyunca, kök = parmak kökü) ve avucun altındaki top (avuç z < 0). */
function sahne() {
  const parmak = [V(0, 0, 0), V(0, 0, 0.04), V(0, 0, 0.07), V(0, 0, 0.09)];
  const n = { bicim: kure(0.04), konum: V(0, -0.05, -0.01), donus: new THREE.Quaternion() };
  const eksen = new THREE.Vector3().crossVectors(V(0, 0, 1), V(0, -1, 0)).normalize();
  return { parmak, n, eksen };
}
const enYakin = (P, n) => {
  let en = Infinity;
  const p = V();
  for (let k = 0; k < P.length - 1; k++) for (let t = 0; t <= 1; t += 0.1) en = Math.min(en, dunyaUzakligi(n, p.lerpVectors(P[k], P[k + 1], t)));
  return en;
};

test('parmak topa sarılır: içine girmez, yüzeye değer, birden çok boğum bükülür', () => {
  const { parmak, n, eksen } = sahne();
  const kal = 0.008;
  const c = parmagiKapat(parmak, eksen, [1.55, 1.75, 1.2], n, kal);
  const en = enYakin(c.noktalar, n);
  assert.ok(en > kal - 0.0015, `içine girdi: ${en}`);
  assert.ok(en < kal + 0.002, `değmedi: ${en}`);
  const bukulen = c.donusler.filter((q) => 2 * Math.acos(Math.min(1, Math.abs(q.w))) > 0.15).length;
  assert.ok(bukulen >= 2, `bükülen boğum: ${bukulen}`);
  // Kemik boyları korunur.
  yakin(c.noktalar[1].distanceTo(c.noktalar[0]), 0.04, 1e-9);
  yakin(c.noktalar[3].distanceTo(c.noktalar[2]), 0.02, 1e-9);
});

test('nesneye erişemeyen parmak sınırına kadar kıvrılır (yumruk), kırılmaz', () => {
  const { parmak, eksen } = sahne();
  const uzak = { bicim: kure(0.04), konum: V(1, 0, 0), donus: new THREE.Quaternion() };
  const c = parmagiKapat(parmak, eksen, [1.55, 1.75, 1.2], uzak, 0.008);
  // Yumruk: uç köke yaklaşır (düzken 9 cm).
  assert.ok(c.noktalar[3].distanceTo(c.noktalar[0]) < 0.05, `uç-kök ${c.noktalar[3].distanceTo(c.noktalar[0])}`);
  for (const p of c.noktalar) assert.ok(Number.isFinite(p.x + p.y + p.z));
});

test('başparmak (eksensiz) nesneye doğru kapanır', () => {
  const parmak = [V(0.03, 0, -0.02), V(0.05, 0, 0.01), V(0.06, 0, 0.04), V(0.065, 0, 0.06)];
  const n = { bicim: kure(0.04), konum: V(0, -0.05, 0.045), donus: new THREE.Quaternion() };
  const once = parmak[3].distanceTo(n.konum);
  const c = parmagiKapat(parmak, null, [0.8, 0.9, 1.1], n, 0.008);
  assert.ok(c.noktalar[3].distanceTo(n.konum) < once - 0.005);
  assert.ok(enYakin(c.noktalar, n) > 0.008 - 0.0015);
});

test('açıkken nesneye yaslanan başparmak düz kalmaz, yüzeyi izleyerek kıvrılır', () => {
  // Topun yanına teğet uzanan düz başparmak (yüzeyden kalınlık kadar uzakta, değiyor).
  const r = 0.04;
  const kal = 0.008;
  const x = r + kal * 0.9;
  const parmak = [V(x, 0, -0.03), V(x, 0, 0.0), V(x, 0, 0.03), V(x, 0, 0.05)];
  const n = { bicim: kure(r), konum: V(0, 0, 0), donus: new THREE.Quaternion() };
  const c = parmagiKapat(parmak, null, [0.8, 0.9, 1.1], n, kal);
  const aci = c.donusler.map((q) => 2 * Math.acos(Math.min(1, Math.abs(q.w))));
  assert.ok(Math.max(...aci) > 0.5, `açılar: ${aci}`);
  assert.ok(enYakin(c.noktalar, n) > kal - 0.0015, 'içine girdi');
  assert.ok(c.noktalar[3].distanceTo(n.konum) < parmak[3].distanceTo(n.konum) - 0.005, 'uç yüzeye yaklaşmadı');
});

test('tutuş duruşu biçime göre seçilir', async () => {
  const { tutusDurusu } = await import('../.test/sahne/tutus.js');
  const k = (x, y, z) => ({ tur: 'kutu', yari: V(x, y, z), ofset: V(0, 0, 0) });
  assert.equal(tutusDurusu(kure(0.3)).ad, 'kure');
  assert.equal(tutusDurusu(k(0.48, 0.12, 0.12)).ad, 'uzun'); // muz
  assert.equal(tutusDurusu(k(0.25, 0.25, 0.25)).ad, 'kutu');
  assert.equal(tutusDurusu(k(0.33, 0.08, 0.33)).ad, 'yassi');
  assert.equal(tutusDurusu({ tur: 'silindir', r: 0.36, h: 0.08 }).ad, 'yassi');
});

test('ele hizalama: muz avuçtan enine geçer, levha avuca yatar, dönüş geçerli ve en küçük', async () => {
  const { eleHizala } = await import('../.test/sahne/tutus.js');
  const avucQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.7, 0.2));
  const P = [0, 1, 2].map((i) => V(0, 0, 0).setComponent(i, 1).applyQuaternion(avucQ));
  const muz = { tur: 'kutu', yari: V(0.48, 0.12, 0.12), ofset: V(0, 0, 0) };
  const nq = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.1, 0.4, -0.5));
  const h = eleHizala(muz, nq, avucQ);
  yakin(h.length(), 1, 1e-6);
  const uzun = V(1, 0, 0).applyQuaternion(h);
  yakin(Math.abs(uzun.dot(P[0])), 1, 1e-6);
  // Aynı hizada olan nesne yerinde kalır.
  const hiza = eleHizala(muz, h, avucQ);
  yakin(Math.abs(hiza.dot(h)), 1, 1e-6);
  const levha = { tur: 'kutu', yari: V(0.33, 0.08, 0.33), ofset: V(0, 0, 0) };
  const hl = eleHizala(levha, nq, avucQ);
  yakin(Math.abs(V(0, 1, 0).applyQuaternion(hl).dot(P[1])), 1, 1e-6);
  // Küre olduğu gibi kalır.
  const hk = eleHizala(kure(0.3), nq, avucQ);
  yakin(Math.abs(hk.dot(nq)), 1, 1e-9);
});

test('değen parmak "değdi" der, erişemeyen demez; içe girme denetimi', async () => {
  const { iceGiriyor } = await import('../.test/sahne/tutus.js');
  const { parmak, n, eksen } = sahne();
  assert.equal(parmagiKapat(parmak, eksen, [1.55, 1.75, 1.2], n, 0.008).degdi, true);
  const uzak = { bicim: kure(0.04), konum: V(1, 0, 0), donus: new THREE.Quaternion() };
  assert.equal(parmagiKapat(parmak, eksen, [1.55, 1.75, 1.2], uzak, 0.008).degdi, false);
  // Topun içinden geçen düz parmak içe girer, uzaktaki girmez.
  const icinden = [V(-0.06, -0.05, -0.01), V(-0.02, -0.05, -0.01), V(0.02, -0.05, -0.01), V(0.06, -0.05, -0.01)];
  assert.equal(iceGiriyor(icinden, n, 0.008), true);
  assert.equal(iceGiriyor(parmak, uzak, 0.008), false);
});
