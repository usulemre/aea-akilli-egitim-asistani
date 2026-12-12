import { test } from 'node:test';
import assert from 'node:assert/strict';
import { belirtme, yonelme, cogulBelirtme, ifadeBelirtme, ifadeYonelme, buyukBasla } from '../.test/dil/turkce.js';

test('belirtme hâli: ünlü uyumu, kaynaştırma, yumuşama', () => {
  const b = { elma: 'elmayı', top: 'topu', küp: 'küpü', kalem: 'kalemi', üçgen: 'üçgeni', kare: 'kareyi', daire: 'daireyi',
    muz: 'muzu', kitap: 'kitabı', ağaç: 'ağacı', sepet: 'sepeti', saat: 'saati', kalp: 'kalbi', köpek: 'köpeği', bardak: 'bardağı' };
  for (const [k, v] of Object.entries(b)) assert.equal(belirtme(k), v, k);
});

test('yönelme hâli: kaplar', () => {
  const y = { sepet: 'sepete', kutu: 'kutuya', raf: 'rafa', delik: 'deliğe', taban: 'tabana', kitap: 'kitaba', saat: 'saate', kalp: 'kalbe' };
  for (const [k, v] of Object.entries(y)) assert.equal(yonelme(k), v, k);
});

test('çokluk + belirtme: renkler', () => {
  const c = { kırmızı: 'kırmızıları', mavi: 'mavileri', sarı: 'sarıları', yeşil: 'yeşilleri', mor: 'morları', turuncu: 'turuncuları' };
  for (const [k, v] of Object.entries(c)) assert.equal(cogulBelirtme(k), v, k);
});

test('ifadeler ve büyük harf', () => {
  assert.equal(ifadeBelirtme('kırmızı elma'), 'kırmızı elmayı');
  assert.equal(ifadeYonelme('mavi kutu'), 'mavi kutuya');
  assert.equal(buyukBasla('ışığı aç'), 'Işığı aç');
  assert.equal(buyukBasla('ipi bul'), 'İpi bul');
});
