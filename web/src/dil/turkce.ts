/**
 * Türkçe hâl ekleri (yönergeleri otomatik kurmak için): "elma" → "elmayı" (belirtme), "elmaya" (yönelme).
 * api/aea/bilinen.py içindeki belirtme() ile aynı kurallar; değişiklik ikisinde birlikte yapılmalı.
 */

const INCE = new Set('eiöü');
const KALIN = new Set('aıou');
const YUMUSAMA: Record<string, string> = { p: 'b', ç: 'c', t: 'd', k: 'ğ' };
// Tek heceli kelimelerde yumuşama yok (top → topu); bazı alıntı kelimelerde de yok.
const YUMUSAMA_ISTISNA = new Set(['saat', 'hukuk', 'devlet', 'millet', 'ahlak', 'sepet', 'hayat']);
// Ünlü uyumuna uymayan alıntı kelimeler: [belirtme, yönelme].
const OZEL: Record<string, [string, string]> = {
  saat: ['saati', 'saate'],
  kalp: ['kalbi', 'kalbe'],
  harf: ['harfi', 'harfe'],
  rol: ['rolü', 'role'],
  gol: ['golü', 'gole'],
  alkol: ['alkolü', 'alkole'],
};

const unlu = (h: string) => INCE.has(h) || KALIN.has(h);

function ekle(kelime: string, ek: (son: string) => string): string {
  const unluler = [...kelime].filter(unlu);
  if (unluler.length === 0) return kelime;
  const son = unluler[unluler.length - 1];
  if (unlu(kelime[kelime.length - 1])) return kelime + 'y' + ek(son);
  let govde = kelime;
  const sonHarf = kelime[kelime.length - 1];
  if (unluler.length > 1 && YUMUSAMA[sonHarf] && !YUMUSAMA_ISTISNA.has(kelime)) govde = kelime.slice(0, -1) + YUMUSAMA[sonHarf];
  return govde + ek(son);
}

/** Belirtme hâli (-ı/-i/-u/-ü): "top" → "topu", "elma" → "elmayı", "kitap" → "kitabı". */
export function belirtme(kelime: string): string {
  const k = kelime.toLocaleLowerCase('tr');
  if (OZEL[k]) return OZEL[k][0];
  return ekle(k, (s) => ({ a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' })[s]!);
}

/** Yönelme hâli (-a/-e): "sepet" → "sepete", "kutu" → "kutuya", "delik" → "deliğe". */
export function yonelme(kelime: string): string {
  const k = kelime.toLocaleLowerCase('tr');
  if (OZEL[k]) return OZEL[k][1];
  return ekle(k, (s) => (KALIN.has(s) ? 'a' : 'e'));
}

/** Çokluk + belirtme: "kırmızı" → "kırmızıları", "yeşil" → "yeşilleri". */
export function cogulBelirtme(kelime: string): string {
  const k = kelime.toLocaleLowerCase('tr');
  const unluler = [...k].filter(unlu);
  const kalin = unluler.length > 0 && KALIN.has(unluler[unluler.length - 1]);
  return k + (kalin ? 'ları' : 'leri');
}

/** Çok kelimeli ifadede yalnız son kelime çekimlenir: "kırmızı elma" → "kırmızı elmayı". */
export function ifadeBelirtme(ifade: string): string {
  const k = ifade.trim().split(/\s+/);
  return [...k.slice(0, -1), belirtme(k[k.length - 1])].join(' ');
}

export function ifadeYonelme(ifade: string): string {
  const k = ifade.trim().split(/\s+/);
  return [...k.slice(0, -1), yonelme(k[k.length - 1])].join(' ');
}

/** Cümle başı büyük harf (Türkçe i/İ doğru). */
export function buyukBasla(s: string): string {
  return s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : s;
}
