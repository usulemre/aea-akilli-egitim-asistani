import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etkinlikKur, metinUret, kimlikUret } from '../.test/etkinlik/olusturucu.js';
import { hedefNesneMi } from '../.test/etkinlik/sema.js';

const Z = { miknatis: true, ipucu_sn: 20 };
const kur = (s) => etkinlikKur(s, metinUret(s), Z, 'deneme');

test('otomatik Türkçe metinler', () => {
  assert.equal(metinUret({ sablon: 'bul', tur: 'elma', renk: 'kirmizi', celdirici: 2 }).baslik, 'Kırmızı elmayı bul');
  assert.equal(metinUret({ sablon: 'tasi', tur: 'top', kap: 'sepet', celdirici: 1 }).yonerge, 'Topu al ve sepete koy.');
  assert.equal(metinUret({ sablon: 'tasi', tur: 'kup', renk: 'mavi', kap: 'raf', celdirici: 1 }).baslik, 'Mavi küpü rafa koy');
  assert.equal(metinUret({ sablon: 'siniflandir', renk: 'yesil', kap: 'kutu', hedefSayisi: 3, celdirici: 2 }).baslik, 'Yeşilleri kutuya koy');
  assert.equal(metinUret({ sablon: 'goster', nesne: 'Kalem', renk: 'mor' }).yonerge, 'Mor kalemi kameraya göster.');
  assert.equal(metinUret({ sablon: 'eslestir', neye: 'renk', tur: 'elma', ciftSayisi: 3 }).yonerge, 'Her elmayı aynı renkteki tabağa koy.');
});

test('her şablon ve seçim geçerli etkinlik üretir', () => {
  const turler = ['elma', 'muz', 'top', 'kalem', 'kup', 'ucgen', 'kare', 'daire'];
  const renkler = [undefined, 'kirmizi', 'mavi', 'sari', 'yesil', 'mor', 'turuncu'];
  let n = 0;
  for (const tur of turler) for (const renk of renkler) for (const celdirici of [0, 2, 4]) {
    for (const s of [{ sablon: 'bul', tur, renk, celdirici }, { sablon: 'tasi', tur, renk, kap: 'kutu', celdirici }]) {
      const e = kur(s);
      assert.equal(e.nesneler.filter((x) => hedefNesneMi(e, x)).length, 1, JSON.stringify(s));
      assert.equal(e.nesneler.length, celdirici + 1);
      n++;
    }
  }
  for (const renk of renkler.slice(1)) for (const h of [2, 3, 4]) for (const c of [1, 4]) {
    const e = kur({ sablon: 'siniflandir', renk, kap: 'sepet', hedefSayisi: h, celdirici: c });
    assert.equal(e.nesneler.filter((x) => hedefNesneMi(e, x)).length, h);
    n++;
  }
  for (const sk of [['ucgen'], ['kare', 'daire'], ['ucgen', 'kare', 'daire']]) assert.equal(kur({ sablon: 'delik', sekiller: sk }).kaplar.length, sk.length);
  for (const k of [2, 3, 4]) assert.equal(kur({ sablon: 'ust_uste', kupSayisi: k, celdirici: 1 }).nesneler.length, k + 1);
  assert.equal(kur({ sablon: 'goster', nesne: 'silgi' }).hedef.goster.nesne, 'silgi');
  for (const neye of ['tur', 'renk']) for (const tur of turler) for (const c of [2, 3, 4]) {
    const e = kur({ sablon: 'eslestir', neye, tur, ciftSayisi: c });
    assert.equal(e.kaplar.length, c);
    assert.equal(e.nesneler.length, c);
    assert.ok(e.nesneler.every((x) => hedefNesneMi(e, x)));
    // Hiçbir nesne kendi tabağının tam önünde değil.
    for (const x of e.nesneler) assert.notEqual(e.kaplar.find((k) => k.ornek.tur === x.tur && k.ornek.renk === x.renk).konum[0], x.konum[0]);
    n++;
  }
  assert.ok(n > 300);
});

test('nesneler masada ve üst üste binmiyor', () => {
  const e = kur({ sablon: 'bul', tur: 'top', celdirici: 4 });
  for (const a of e.nesneler) {
    assert.ok(Math.abs(a.konum[0]) <= 3.6 && Math.abs(a.konum[1]) <= 2.1);
    for (const b of e.nesneler) if (a !== b) assert.ok(Math.hypot(a.konum[0] - b.konum[0], a.konum[1] - b.konum[1]) > 0.9);
  }
});

test('kimlik Türkçe harfleri sadeleştirir', () => {
  assert.match(kimlikUret('Kırmızı elmayı bul'), /^kirmizi-elmayi-bul-[a-z0-9]{4}$/);
});
