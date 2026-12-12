import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sekilBul } from '../.test/yz/sekil.js';

const W = 160, H = 120;
const RENK = { kirmizi: [220, 40, 40], mavi: [40, 90, 220], sari: [235, 200, 30], yesil: [50, 170, 60] };

/** Tohumlu rastgele (testler her seferinde aynı). */
function rastgele(t) {
  let s = t;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

function ciz({ sekil, renk, cx, cy, r, aci, egik, parmak, leke, gurultu, tohum }) {
  const R = rastgele(tohum);
  const data = new Uint8ClampedArray(W * H * 4);
  const [kr, kg, kb] = RENK[renk];
  const icinde = (x, y) => {
    // Döndür, sonra "eğik tutma" (perspektif yerine y'de basma).
    let dx = x - cx, dy = (y - cy) / egik;
    [dx, dy] = [dx * Math.cos(aci) + dy * Math.sin(aci), -dx * Math.sin(aci) + dy * Math.cos(aci)];
    if (sekil === 'daire') return dx * dx + dy * dy <= r * r;
    if (sekil === 'kare') return Math.abs(dx) <= r * 0.85 && Math.abs(dy) <= r * 0.85;
    // Eşkenar üçgen (ağırlık merkezi ortada).
    const k = [[0, -r], [r * 0.866, r / 2], [-r * 0.866, r / 2]];
    let isaret = 0;
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = k[i], [bx, by] = k[(i + 1) % 3];
      const c = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (c !== 0) { if (isaret && Math.sign(c) !== isaret) return false; isaret = Math.sign(c); }
    }
    return true;
  };
  const lekeler = leke ? [[R() * W, R() * H, 6 + R() * 6, ['mavi', 'yesil', 'sari', 'kirmizi'].filter((x) => x !== renk)[Math.floor(R() * 3)]]] : [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    let c = [180 + 20 * R(), 175 + 20 * R(), 170 + 20 * R()]; // gri, hafif dokulu arka plan
    for (const [lx, ly, lr, lrenk] of lekeler) if ((x - lx) ** 2 + (y - ly) ** 2 < lr * lr) c = RENK[lrenk];
    if (icinde(x, y)) c = [kr, kg, kb].map((v) => v * (0.85 + 0.15 * R())); // ışık farkı
    // Parmak: şeklin kenarından içeri giren ten rengi şerit.
    if (parmak && Math.abs(y - (cy + r * 0.2)) < 5 && x > cx + r * 0.45 && x < cx + r * 1.6) c = [205, 160, 135];
    for (let k = 0; k < 3; k++) data[i + k] = c[k] + (R() - 0.5) * gurultu;
    data[i + 3] = 255;
  }
  return { width: W, height: H, data };
}

function durumlar() {
  const out = [];
  let t = 1;
  for (const sekil of ['ucgen', 'kare', 'daire'])
    for (const renk of Object.keys(RENK))
      for (const r of [18, 30, 42])
        for (const aci of [0, 0.4, 1.1])
          for (const egik of [1, 0.85])
            for (const parmak of [false, true])
              out.push({ sekil, renk, r, aci, egik, parmak, cx: 80 + (t % 5) - 2, cy: 60 + (t % 3) - 1, leke: t % 2 === 0, gurultu: 30, tohum: t++ });
  return out;
}

test('sentetik şekiller: yanlış karar yok denecek kadar az, çoğunda karar var', () => {
  const d = durumlar();
  let dogru = 0, yanlis = 0, kararsiz = 0;
  const yanlislar = [];
  for (const s of d) {
    const r = sekilBul(ciz(s));
    if (r.sekil === s.sekil) dogru++;
    else if (r.sekil === null) kararsiz++;
    else { yanlis++; yanlislar.push({ ...s, bulunan: r.sekil, y: +r.yuvarlaklik.toFixed(2), d: +r.doluluk.toFixed(2) }); }
  }
  console.log(`# şekil: ${d.length} durum, doğru ${dogru}, kararsız ${kararsiz}, yanlış ${yanlis}`);
  assert.ok(yanlis / d.length <= 0.01, JSON.stringify(yanlislar.slice(0, 5)));
  assert.ok(dogru / d.length >= 0.9, `doğru oranı ${(dogru / d.length).toFixed(2)}`);
});

test('kenara taşan, çok küçük ve renksiz görüntüde karar verilmez', () => {
  const temel = { sekil: 'kare', renk: 'mavi', aci: 0, egik: 1, parmak: false, leke: false, gurultu: 20, tohum: 7 };
  assert.equal(sekilBul(ciz({ ...temel, cx: 10, cy: 60, r: 30 })).neden, 'kenarda');
  assert.equal(sekilBul(ciz({ ...temel, cx: 80, cy: 60, r: 3 })).neden, 'kucuk');
  const gri = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(150) };
  assert.equal(sekilBul(gri).sekil, null);
});

test('istenen renk verilirse yalnız o renkteki parçaya bakılır', () => {
  const g = ciz({ sekil: 'daire', renk: 'kirmizi', cx: 80, cy: 60, r: 30, aci: 0, egik: 1, parmak: false, leke: false, gurultu: 20, tohum: 3 });
  assert.equal(sekilBul(g, 'kirmizi').sekil, 'daire');
  assert.equal(sekilBul(g, 'mavi').sekil, null);
});
