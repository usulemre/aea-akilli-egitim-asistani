// Kamera eli hareket yorumu: sentetik el noktalarıyla (kamera gerekmez). Çalıştırma: npm run test:el
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ElYorumlayici, VARSAYILAN_AYAR } from '../.test/yz/elYorum.js';

/** Sentetik el: bilek (0) → orta parmak kökü (9) arası 0,2 (avuç boyu); oran = başparmak-işaret ucu mesafesi / avuç. */
function el(cx, cy, oran) {
  const n = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  n[0] = { x: cx, y: cy + 0.15 };
  n[9] = { x: cx, y: cy - 0.05 };
  const yarim = (oran * 0.2) / 2;
  n[4] = { x: cx - yarim, y: cy - 0.1 }; // en/boy = 1 alınır (testte)
  n[8] = { x: cx + yarim, y: cy - 0.1 };
  return n;
}

function oynat(y, kareler) {
  const olaylar = [];
  let t = 0;
  for (const k of kareler) {
    t += 33;
    const c = y.besle(k, t, 1);
    if (c.olay) olaylar.push([t, c.olay]);
  }
  return olaylar;
}

test('açık el olay üretmez; çimdik bir kez "tut", açınca bir kez "bırak"', () => {
  const y = new ElYorumlayici();
  const ac = Array(10).fill(el(0.5, 0.5, 0.8));
  const kapa = Array(10).fill(el(0.5, 0.5, 0.15));
  const o = oynat(y, [...ac, ...kapa, ...ac]).map((x) => x[1]);
  assert.deepEqual(o, ['tut', 'birak']);
});

test('histerezis: çimdik sırasında 0,30–0,50 arası titreme bırakma sayılmaz', () => {
  const y = new ElYorumlayici();
  const kareler = [el(0.5, 0.5, 0.2)];
  for (let i = 0; i < 60; i++) kareler.push(el(0.5, 0.5, 0.33 + 0.15 * Math.abs(Math.sin(i))));
  assert.deepEqual(oynat(y, kareler).map((x) => x[1]), ['tut']);
});

test('el kaybolursa tutulan nesne ancak kayıp süresi dolunca bırakılır (kısa kayıplar tolere edilir)', () => {
  const y = new ElYorumlayici();
  const kisa = [el(0.5, 0.5, 0.2), null, null, null, el(0.5, 0.5, 0.2)]; // ~100 ms kayıp
  assert.deepEqual(oynat(y, kisa).map((x) => x[1]), ['tut']);
  const uzun = [...Array(20).fill(null)]; // ~660 ms
  const o = oynat(y, uzun);
  assert.equal(o.length, 1);
  assert.equal(o[0][1], 'birak');
});

test('ayna: el görüntünün soluna gidince imleç sağa gider; orta bölge ekranın tamamına yayılır', () => {
  const y = new ElYorumlayici();
  let c;
  for (let i = 0; i < 30; i++) c = y.besle(el(0.2, 0.5, 0.8), i * 33, 1);
  assert.ok(c.imlec.x > 0.9, `x=${c.imlec.x}`);
  const z = new ElYorumlayici();
  for (let i = 0; i < 30; i++) c = z.besle(el(0.5, 0.5, 0.8), i * 33, 1);
  // Dayanak: %35 uçların ortası (y = 0,40) + %65 parmak kökleri (y = 0,475).
  const beklenenY = (0.35 * 0.4 + 0.65 * 0.475 - 0.15) / 0.7;
  assert.ok(Math.abs(c.imlec.x - 0.5) < 0.01 && Math.abs(c.imlec.y - beklenenY) < 0.02, JSON.stringify(c.imlec));
});

test('titreşim süzgeci: duran eldeki ±0,6 px gürültü imleçte belirgin azalır', () => {
  const y = new ElYorumlayici();
  const xs = [];
  let ham = [];
  for (let i = 0; i < 120; i++) {
    const g = (Math.sin(i * 12.9898) * 43758.5453) % 1; // deterministik gürültü
    const k = el(0.5 + g * 0.004, 0.5, 0.8);
    ham.push((1 - 0.5 - g * 0.004 - (1 - VARSAYILAN_AYAR.alan) / 2) / VARSAYILAN_AYAR.alan);
    xs.push(y.besle(k, i * 33, 1).imlec.x);
  }
  const sapma = (a) => {
    const s = a.slice(30);
    const m = s.reduce((p, q) => p + q, 0) / s.length;
    return Math.sqrt(s.reduce((p, q) => p + (q - m) ** 2, 0) / s.length);
  };
  assert.ok(sapma(xs) < sapma(ham) * 0.5, `süzülmüş ${sapma(xs)} / ham ${sapma(ham)}`);
});

test('çimdik kapanırken imleç sıçramaz (tutma anında yanlış nesne seçilmez)', () => {
  const y = new ElYorumlayici();
  let once;
  for (let i = 0; i < 20; i++) once = y.besle(el(0.5, 0.5, 0.9), i * 33, 1).imlec;
  let sonra;
  for (let i = 20; i < 30; i++) sonra = y.besle(el(0.5, 0.5, 0.1 + (0.8 * (30 - i)) / 10), i * 33, 1).imlec;
  assert.ok(Math.hypot(once.x - sonra.x, once.y - sonra.y) < 0.01);
});

test('hızlı harekette gecikme yok: el ekranı 0,33 sn\'de geçince imleç 5 kare (~165 ms) içinde yetişir', () => {
  const y = new ElYorumlayici();
  let t = 0;
  let c;
  for (let i = 0; i < 20; i++) c = y.besle(el(0.65, 0.5, 0.8), (t += 33), 1);
  for (let i = 1; i <= 10; i++) c = y.besle(el(0.65 - 0.03 * i, 0.5, 0.8), (t += 33), 1);
  for (let i = 0; i < 5; i++) c = y.besle(el(0.35, 0.5, 0.8), (t += 33), 1);
  const hedef = (1 - 0.35 - 0.15) / 0.7;
  assert.ok(Math.abs(c.imlec.x - hedef) < 0.05, `x=${c.imlec.x.toFixed(3)} hedef=${hedef.toFixed(3)}`);
});
